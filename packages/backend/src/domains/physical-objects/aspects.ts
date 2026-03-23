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

import {
  EntityData,
  ScalarKinds,
  QuintessentialTypes,
  IS_CLASSIFIED_AS,
  MethodInvokeResult,
} from '@corpus-relica/sdk-protocol';
import { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/** Relation UID for "has as aspect" */
const HAS_AS_ASPECT = 1727;

/** Relation UID for "has on scale as value" */
const HAS_ON_SCALE_AS_VALUE = 5025;

/** Relation UID for "is qualified as" */
const IS_QUALIFIED_AS = 5020;

/**
 * Structured representation of an aspect for display and narration
 *
 * Provides a typed, flat format that distinguishes qualified (categorical)
 * from quantified (numeric) aspects without requiring callers to understand
 * the underlying graph structure.
 */
export interface StructuredAspect {
  /** Aspect instance UID */
  uid: number;
  /** Aspect kind UID (most specific ASPECT subtype in taxonomy) */
  kindUid: number;
  /** Aspect kind name (e.g. "height", "color") */
  kindName: string;
  /** true = qualified (categorical), false = quantified (numeric) */
  isQualified: boolean;
  /** Numeric value (quantified aspects only) */
  value?: number | string;
  /** Unit of measure name (quantified aspects only, e.g. "cm") */
  unitName?: string;
  /** Unit of measure UID (quantified aspects only) */
  unitUid?: number;
  /** Qualification name (qualified aspects only, e.g. "blue") */
  qualificationName?: string;
  /** Qualification UID (qualified aspects only) */
  qualificationUid?: number;
}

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
  const authContext = ctx.sdk._resolveAuthContext();
  const token = authContext.token;
  const collectionUid = authContext.collectionContext?.defaultCollectionId;
  const isQualified = data.qualification != null;

  let result: MethodInvokeResult;

  if (isQualified) {
    // Qualified aspect (e.g., colour=green) → addQualifiedAspect
    const params: Record<string, unknown> = {
      aspectKindUid,
      qualificationUid: data.qualification!,
    };
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await ctx.portal.invokeMethod(token, objectUid, 'addQualifiedAspect', params);
    result = response.data!;
  } else {
    // Quantitative aspect (e.g., width=120cm) → addQuantitativeAspect
    const scalarKind = data.scalarKind ?? ScalarKinds.RATIONAL_NUMBER;
    const valueStr = data.value != null ? String(data.value) : '0';

    const params: Record<string, unknown> = {
      aspectKindUid,
      valueStr,
      scalarKind,
    };
    if (data.unit != null) params.unit = data.unit;
    if (data.unitName != null) params.unitName = data.unitName;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await ctx.portal.invokeMethod(token, objectUid, 'addQuantitativeAspect', params);
    result = response.data!;
  }

  // Invalidate cache for the parent object since its aspects changed
  await ctx.sdk.invalidateCache(objectUid);

  return {
    aspectUid: result.entityUid!,
    factUid: result.createdFacts?.[0] ?? 0,
  };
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

/**
 * Well-known top-level UIDs to exclude when extracting aspect kind UID from taxonomy
 */
const TOP_LEVEL_UIDS = new Set([
  730000,  // ANYTHING
  790229,  // ASPECT
]);

/**
 * Extract the most specific aspect kind UID from taxonomy
 *
 * Filters out well-known top-level UIDs (ANYTHING, ASPECT) and returns the
 * last remaining entry, which is typically the most specific kind.
 */
function extractKindUid(taxonomy: number[]): number {
  const specific = taxonomy.filter((uid) => !TOP_LEVEL_UIDS.has(uid));
  return specific.length > 0
    ? specific[specific.length - 1]
    : QuintessentialTypes.ASPECT;
}

/**
 * Get aspects of a physical object in a structured format
 *
 * Returns typed StructuredAspect objects that distinguish qualified (categorical)
 * from quantified (numeric) aspects with resolved values and names.
 *
 * Uses a single pull spec that captures both the quantified value path
 * (HAS_ON_SCALE_AS_VALUE 5025) and qualified path (IS_QUALIFIED_AS 5020)
 * to avoid N+1 queries.
 *
 * @param ctx - Operation context with SDK and Portal
 * @param objectUid - UID of the physical object
 * @returns Array of structured aspect objects
 *
 * @example
 * const aspects = await getAspectsStructured(ctx, tableUid);
 * for (const a of aspects) {
 *   if (a.isQualified) {
 *     console.log(`${a.kindName}: ${a.qualificationName}`); // "color: blue"
 *   } else {
 *     console.log(`${a.kindName}: ${a.value} ${a.unitName}`); // "width: 120 cm"
 *   }
 * }
 */
export async function getAspectsStructured(
  ctx: AspectOperationsContext,
  objectUid: number
): Promise<StructuredAspect[]> {
  const spec = {
    aspects: {
      _via: HAS_AS_ASPECT,
      _array: true,
      name: { _field: 'rh_object_name' },
      kind: {
        _via: IS_CLASSIFIED_AS as number,
        name: { _field: 'rh_object_name' },
      },
      value: {
        _via: HAS_ON_SCALE_AS_VALUE,
        name: { _field: 'rh_object_name' },
        uom_uid: { _field: 'uom_uid' },
        uom_name: { _field: 'uom_name' },
      },
      qualification: {
        _via: IS_QUALIFIED_AS,
        name: { _field: 'rh_object_name' },
      },
    },
  };

  const entity = await ctx.sdk.get(objectUid, spec);
  const aspects = (entity.aspects || []) as EntityData[];

  return aspects.map((aspect) => {
    // Kind info from IS_CLASSIFIED_AS traversal
    const kindData = aspect.kind as EntityData | undefined;
    const kindUid = kindData?._uid as number ?? extractKindUid((aspect._taxonomy || []) as number[]);
    const kindName = extractFieldValue(kindData?.name) || extractFieldValue(aspect.name) || '';

    const qualification = aspect.qualification as EntityData | undefined;
    const valueData = aspect.value as EntityData | undefined;

    const hasQualification = qualification != null && qualification._uid != null;

    if (hasQualification) {
      return {
        uid: aspect._uid,
        kindUid,
        kindName,
        isQualified: true,
        qualificationName: extractFieldValue(qualification!.name) || '',
        qualificationUid: qualification!._uid,
      } as StructuredAspect;
    }

    // Quantified (or empty aspect with no value yet)
    const result: StructuredAspect = {
      uid: aspect._uid,
      kindUid,
      kindName,
      isQualified: false,
    };

    if (valueData != null && valueData._uid != null) {
      result.value = extractFieldValue(valueData.name) || undefined;
      result.unitName = extractFieldValue(valueData.uom_name) || undefined;

      const rawUomUid = typeof valueData.uom_uid === 'object' && valueData.uom_uid !== null
        ? (valueData.uom_uid as any).value
        : valueData.uom_uid;
      result.unitUid = typeof rawUomUid === 'number' ? rawUomUid : undefined;
    }

    return result;
  });
}

/**
 * Extract a scalar value from a Portal Pull API V2 field.
 *
 * Fields come back as either:
 *   - `{ _factUid: number, value: string }` (standard Pull V2 wrapper)
 *   - A plain string (in some contexts)
 *   - null/undefined
 */
function extractFieldValue(field: unknown): string | undefined {
  if (field == null) return undefined;
  if (typeof field === 'string') return field;
  if (typeof field === 'object' && 'value' in (field as any)) {
    return String((field as any).value);
  }
  return String(field);
}
