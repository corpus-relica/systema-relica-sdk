/**
 * Physical Object Composition Operations
 *
 * Handles part-whole relationships between physical objects using relation UID 1190.
 * All relations are directional in expression (lh_object → rh_object).
 * IS_PART_OF has clear semantic directionality: part is part of whole.
 */

import { EntityData, EntitySpec } from '@corpus-relica/sdk-protocol';
import { RelicaBackendSDK } from '../../core/backend-sdk';
import { PortalAPIClient } from '../../core/backend-sdk';

/** Relation UID for "is part of" */
const IS_PART_OF = 1190;

/**
 * Composition operations context
 * Provides the SDK and Portal client needed for operations
 */
export interface CompositionOperationsContext {
  sdk: RelicaBackendSDK;
  portal: PortalAPIClient;
  userToken: string;
}

/**
 * Make one entity a part of another (part → whole)
 *
 * Creates a directional IS_PART_OF relationship where the first entity
 * becomes a component/part of the second entity (the whole).
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param partUid - UID of the part entity
 * @param wholeUid - UID of the whole/container entity
 * @returns Object containing the created fact UID
 *
 * @example
 * // Make screw part of wheel
 * const result = await makePartOf(ctx, screwUid, wheelUid);
 * console.log(result.factUid); // UID of the created fact
 */
export async function makePartOf(
  ctx: CompositionOperationsContext,
  partUid: number,
  wholeUid: number
): Promise<{ factUid: number }> {
  const factUid = await ctx.sdk.relateEntities(partUid, IS_PART_OF, wholeUid);
  return { factUid };
}

/**
 * Add a part to a whole (convenience wrapper for makePartOf)
 *
 * Creates the same IS_PART_OF relationship as makePartOf but with
 * reversed argument order for a more intuitive API when working
 * from the whole's perspective.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param wholeUid - UID of the whole/container entity
 * @param partUid - UID of the part entity to add
 * @returns Object containing the created fact UID
 *
 * @example
 * // Add screw to wheel (same effect as makePartOf(ctx, screwUid, wheelUid))
 * const result = await addPart(ctx, wheelUid, screwUid);
 */
export async function addPart(
  ctx: CompositionOperationsContext,
  wholeUid: number,
  partUid: number
): Promise<{ factUid: number }> {
  return makePartOf(ctx, partUid, wholeUid);
}

/**
 * Remove a part from a whole
 *
 * Removes the IS_PART_OF relationship between part and whole.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param wholeUid - UID of the whole/container entity
 * @param partUid - UID of the part entity to remove
 * @returns Promise that resolves when relationship is removed
 *
 * @example
 * await removePart(ctx, wheelUid, screwUid);
 */
export async function removePart(
  ctx: CompositionOperationsContext,
  wholeUid: number,
  partUid: number
): Promise<void> {
  // Use SDK's unrelateEntities which invalidates cache
  await ctx.sdk.unrelateEntities(partUid, IS_PART_OF, wholeUid);
}

/**
 * Check if one entity is a part of another
 *
 * Verifies whether a direct IS_PART_OF relationship exists.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param partUid - UID of the potential part entity
 * @param wholeUid - UID of the potential whole entity
 * @returns Object with isPartOf boolean
 *
 * @example
 * const result = await isPartOf(ctx, screwUid, wheelUid);
 * if (result.isPartOf) {
 *   console.log('Screw is part of wheel');
 * }
 */
export async function isPartOf(
  ctx: CompositionOperationsContext,
  partUid: number,
  wholeUid: number
): Promise<{ isPartOf: boolean }> {
  const entity = await ctx.sdk.get(partUid, {
    wholes: { _via: IS_PART_OF, _array: true },
  });

  const wholes = (entity.wholes || []) as Array<{ _uid: number }>;
  const result = wholes.some((w) => w._uid === wholeUid);

  return { isPartOf: result };
}

/**
 * Build recursive spec for parts depth traversal (reverse direction)
 */
function buildPartsSpec(depth: number): any {
  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec instead
  const partsSpec: any = {
    _via: IS_PART_OF,
    _reverse: true, // Get entities where this entity is the rh_object (whole)
    _array: true,
  };

  if (depth > 1) {
    partsSpec.parts = buildPartsSpec(depth - 1);
  }

  return partsSpec;
}

/**
 * Flatten nested parts and remove duplicates (circular detection)
 */
function flattenParts(
  partsList: EntityData[],
  depth: number,
  currentDepth: number,
  visited: Set<number>
): EntityData[] {
  const result: EntityData[] = [];
  for (const part of partsList) {
    const partUid = part._uid as number;
    if (!visited.has(partUid)) {
      visited.add(partUid);
      result.push(part);

      if (part.parts && currentDepth < depth) {
        result.push(
          ...flattenParts(
            part.parts as EntityData[],
            depth,
            currentDepth + 1,
            visited
          )
        );
      }
    }
  }
  return result;
}

/**
 * Get all parts of a whole entity
 *
 * Retrieves entities that are parts of the specified whole using reverse
 * relation traversal. Supports depth traversal and kind filtering.
 * Default depth is 1 (direct parts only). Automatically detects and
 * prevents circular composition loops when depth > 1.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param wholeUid - UID of the whole/container entity
 * @param options - Optional configuration
 * @param options.depth - Traversal depth (default: 1, direct parts only)
 * @param options.kindUid - Filter results by kind UID
 * @returns Array of part entities
 *
 * @example
 * // Get direct parts
 * const parts = await getParts(ctx, wheelUid);
 *
 * // Get all parts 2 levels deep
 * const allParts = await getParts(ctx, carUid, { depth: 2 });
 *
 * // Filter by kind
 * const screws = await getParts(ctx, wheelUid, { kindUid: SCREW_KIND_UID });
 */
export async function getParts(
  ctx: CompositionOperationsContext,
  wholeUid: number,
  options?: {
    depth?: number;
    kindUid?: number;
  }
): Promise<EntityData[]> {
  const depth = options?.depth ?? 1;
  const kindUid = options?.kindUid;

  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec - intrinsic fields are auto-included
  const spec: EntitySpec = {
    parts: buildPartsSpec(depth),
  };

  const entity = await ctx.sdk.get(wholeUid, spec);
  let parts = (entity.parts || []) as EntityData[];

  // Filter by kind if specified
  if (kindUid) {
    parts = parts.filter((part) =>
      (part._taxonomy as number[])?.includes(kindUid)
    );
  }

  // Flatten nested parts and remove duplicates (circular detection)
  const visited = new Set<number>([wholeUid]);
  return flattenParts(parts, depth, 1, visited);
}

/**
 * Build recursive spec for wholes depth traversal (forward direction)
 */
function buildWholesSpec(depth: number): any {
  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec instead
  const wholesSpec: any = {
    _via: IS_PART_OF,
    _array: true,
  };

  if (depth > 1) {
    wholesSpec.wholes = buildWholesSpec(depth - 1);
  }

  return wholesSpec;
}

/**
 * Flatten nested wholes and remove duplicates (circular detection)
 */
function flattenWholes(
  wholesList: EntityData[],
  depth: number,
  currentDepth: number,
  visited: Set<number>
): EntityData[] {
  const result: EntityData[] = [];
  for (const whole of wholesList) {
    const wholeUid = whole._uid as number;
    if (!visited.has(wholeUid)) {
      visited.add(wholeUid);
      result.push(whole);

      if (whole.wholes && currentDepth < depth) {
        result.push(
          ...flattenWholes(
            whole.wholes as EntityData[],
            depth,
            currentDepth + 1,
            visited
          )
        );
      }
    }
  }
  return result;
}

/**
 * Get all wholes (containers) that contain a part
 *
 * Retrieves entities that the specified part belongs to using forward
 * relation traversal. Supports depth traversal for getting the full
 * containment chain. Default depth is 1 (direct containers only).
 * Automatically detects and prevents circular loops when depth > 1.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param partUid - UID of the part entity
 * @param options - Optional configuration
 * @param options.depth - Traversal depth (default: 1, direct wholes only)
 * @returns Array of whole/container entities
 *
 * @example
 * // Get direct containers
 * const wholes = await getWholes(ctx, screwUid);
 *
 * // Get full containment chain
 * const allWholes = await getWholes(ctx, screwUid, { depth: 3 });
 */
export async function getWholes(
  ctx: CompositionOperationsContext,
  partUid: number,
  options?: {
    depth?: number;
  }
): Promise<EntityData[]> {
  const depth = options?.depth ?? 1;

  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec - intrinsic fields are auto-included
  const spec: EntitySpec = {
    wholes: buildWholesSpec(depth),
  };

  const entity = await ctx.sdk.get(partUid, spec);
  const wholes = (entity.wholes || []) as EntityData[];

  // Flatten nested wholes and remove duplicates (circular detection)
  const visited = new Set<number>([partUid]);
  return flattenWholes(wholes, depth, 1, visited);
}
