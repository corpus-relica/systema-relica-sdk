/**
 * Physical Object Aspect Operations
 *
 * Handles aspect lifecycle for physical objects using relation UID 1727 (HAS_AS_ASPECT).
 * Aspects represent properties, qualities, and characteristics of physical objects.
 *
 * Unlike parts/connections which relate existing entities, aspects must be:
 * - CREATED then related (addAspect)
 * - UNRELATED then DELETED when removed (removeAspect) - aspects have no independent existence
 */

import { EntityData, ScalarKinds } from '@corpus-relica/sdk-protocol';
import { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/** Relation UID for "has as aspect" */
const HAS_AS_ASPECT = 1727;

/** Relation UID for "has on scale as value" */
const HAS_ON_SCALE_AS_VALUE = 5025;

/**
 * Aspect operations context
 * Provides the SDK and Portal client needed for operations
 */
export interface AspectOperationsContext {
  sdk: IBackendSDK;
  portal: PortalAPIClient;
}

/**
 * Add an aspect to a physical object
 *
 * Creates a new aspect entity (quantified or qualified) and relates it
 * to the physical object via HAS_AS_ASPECT (1727).
 *
 * This differs from addPart/connect which relate EXISTING entities.
 * Here we CREATE a new aspect entity, then relate it.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the physical object
 * @param aspectKindUid - UID of the aspect kind (e.g., 550464 for width)
 * @param data - Aspect data
 * @param data.value - Value for quantified aspects
 * @param data.scalarKind - Scalar kind UID (rational number, integer, etc.)
 * @param data.unit - Unit of measure UID
 * @param data.qualification - Qualification UID for qualified aspects
 * @param data.name - Optional aspect name
 * @returns Created aspect UID and relation fact UID
 *
 * @example
 * // Add width aspect with value and unit
 * const result = await addAspect(ctx, tableUid, 550464, {
 *   value: 120,
 *   scalarKind: 928234,
 *   unit: 920245, // cm
 *   name: 'width'
 * });
 * console.log(result.aspectUid, result.factUid);
 */
export async function addAspect(
  ctx: AspectOperationsContext,
  objectUid: number,
  aspectKindUid: number,
  data: {
    value?: any;
    scalarKind?: number;
    unit?: number;
    unitName?: string;
    qualification?: number;
    name?: string;
  }
): Promise<{ aspectUid: number; factUid: number }> {
  // Default scalarKind to RATIONAL_NUMBER for quantified aspects
  const resolvedData = {
    ...data,
    scalarKind: data.scalarKind ?? ScalarKinds.RATIONAL_NUMBER,
  };

  // 1. Create the aspect entity using SDK primitive (scaffold + persist)
  const aspectUid = await ctx.sdk.createAspect(aspectKindUid, resolvedData);

  // 2. Relate aspect to physical object via HAS_AS_ASPECT
  const factUid = await ctx.sdk.relateEntities(objectUid, HAS_AS_ASPECT, aspectUid);

  return { aspectUid, factUid };
}

/**
 * Remove an aspect from a physical object with cascade delete
 *
 * Performs cascade delete because aspects have no independent existence:
 * 1. Query aspect to get its value UID (via HAS_ON_SCALE_AS_VALUE)
 * 2. Unrelate aspect from physical object
 * 3. Delete both the aspect entity AND its value entity
 *
 * This differs from removePart/disconnect which only remove relationships.
 * Here we DELETE the aspect entity entirely.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the physical object
 * @param aspectUid - UID of the aspect to remove
 *
 * @example
 * await removeAspect(ctx, tableUid, widthAspectUid);
 * // Both the aspect and its value entity are now deleted
 */
export async function removeAspect(
  ctx: AspectOperationsContext,
  objectUid: number,
  aspectUid: number
): Promise<void> {
  // 1. Query aspect to get value UID
  const valueSpec = {
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
    },
  };

  const aspectData = await ctx.sdk.get(aspectUid, valueSpec);
  const valueUid = (aspectData?.value as EntityData)?._uid as number | undefined;

  // 2. Unrelate aspect from physical object
  await ctx.sdk.unrelateEntities(objectUid, HAS_AS_ASPECT, aspectUid);

  // 3. Cascade delete: aspect and its value (if exists)
  const uidsToDelete: number[] = [aspectUid];
  if (valueUid && typeof valueUid === 'number') {
    uidsToDelete.push(valueUid);
  }

  await ctx.sdk.delete(uidsToDelete);
}

/**
 * Get aspects of a physical object
 *
 * Retrieves all aspects attached to a physical object via HAS_AS_ASPECT.
 * Each aspect includes its value if available.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the physical object
 * @param options - Optional configuration
 * @param options.kindUid - Filter by aspect kind UID
 * @returns Array of aspect entities with values
 *
 * @example
 * const aspects = await getAspects(ctx, tableUid);
 * const widthAspects = await getAspects(ctx, tableUid, { kindUid: 550464 });
 */
export async function getAspects(
  ctx: AspectOperationsContext,
  objectUid: number,
  options?: { kindUid?: number }
): Promise<EntityData[]> {
  const spec = {
    aspects: {
      _via: HAS_AS_ASPECT,
      _array: true,
      name: { _field: 'rh_object_name' },
      value: {
        _via: HAS_ON_SCALE_AS_VALUE,
        name: { _field: 'rh_object_name' },
        uom_uid: { _field: 'uom_uid' },
        uom_name: { _field: 'uom_name' },
      },
    },
  };

  const entity = await ctx.sdk.get(objectUid, spec);
  let aspects = (entity.aspects || []) as EntityData[];

  // Filter by kind if specified
  if (options?.kindUid) {
    aspects = aspects.filter((aspect) =>
      (aspect._taxonomy as number[])?.includes(options.kindUid!)
    );
  }

  return aspects;
}

/**
 * Check if a physical object has a specific aspect
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the physical object
 * @param aspectUid - UID of the aspect to check
 * @returns Object with hasAspect boolean
 *
 * @example
 * const result = await hasAspect(ctx, tableUid, widthUid);
 * if (result.hasAspect) {
 *   console.log('Table has width aspect');
 * }
 */
export async function hasAspect(
  ctx: AspectOperationsContext,
  objectUid: number,
  aspectUid: number
): Promise<{ hasAspect: boolean }> {
  const aspects = await getAspects(ctx, objectUid);
  const found = aspects.some((a) => a._uid === aspectUid);
  return { hasAspect: found };
}
