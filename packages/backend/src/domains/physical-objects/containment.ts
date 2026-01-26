/**
 * Physical Object Containment Operations
 *
 * Handles spatial enclosure relationships between physical objects using relation UID 4692.
 * All relations are directional in expression (lh_object → rh_object).
 * IS_CONTAINED_BY expresses that an item is spatially inside a container.
 * Containment (4692) is temporary spatial enclosure, unlike Composition (1190)
 * which represents permanent structural part-whole relationships.
 */

import { EntityData, EntitySpec } from '@corpus-relica/sdk-protocol';
import { RelicaBackendSDK } from '../../core/backend-sdk';
import { PortalAPIClient } from '../../core/backend-sdk';

/** Relation UID for "is contained by" */
const IS_CONTAINED_BY = 4692;

/**
 * Containment operations context
 * Provides the SDK and Portal client needed for operations
 */
export interface ContainmentOperationsContext {
  sdk: RelicaBackendSDK;
  portal: PortalAPIClient;
  userToken: string;
}

/**
 * Put an item into a container (item → container)
 *
 * Creates a directional IS_CONTAINED_BY relationship where the item
 * is spatially enclosed within the container.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param containerUid - UID of the container entity
 * @param itemUid - UID of the item entity to place inside
 * @returns Object containing the created fact UID
 *
 * @example
 * // Put tool into drawer
 * const result = await putIn(ctx, drawerUid, toolUid);
 * console.log(result.factUid); // UID of the created fact
 */
export async function putIn(
  ctx: ContainmentOperationsContext,
  containerUid: number,
  itemUid: number
): Promise<{ factUid: number }> {
  const factUid = await ctx.sdk.relateEntities(itemUid, IS_CONTAINED_BY, containerUid);
  return { factUid };
}

/**
 * Put an item into a container (convenience wrapper for putIn)
 *
 * Creates the same IS_CONTAINED_BY relationship as putIn but with
 * reversed argument order for a more intuitive API when working
 * from the item's perspective.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param itemUid - UID of the item entity
 * @param containerUid - UID of the container entity
 * @returns Object containing the created fact UID
 *
 * @example
 * // Put tool into drawer (same effect as putIn(ctx, drawerUid, toolUid))
 * const result = await putInto(ctx, toolUid, drawerUid);
 */
export async function putInto(
  ctx: ContainmentOperationsContext,
  itemUid: number,
  containerUid: number
): Promise<{ factUid: number }> {
  return putIn(ctx, containerUid, itemUid);
}

/**
 * Take an item out of a container
 *
 * Removes the IS_CONTAINED_BY relationship between item and container.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param containerUid - UID of the container entity
 * @param itemUid - UID of the item entity to remove
 * @returns Promise that resolves when relationship is removed
 *
 * @example
 * await takeOut(ctx, drawerUid, toolUid);
 */
export async function takeOut(
  ctx: ContainmentOperationsContext,
  containerUid: number,
  itemUid: number
): Promise<void> {
  // Use SDK's unrelateEntities which invalidates cache
  await ctx.sdk.unrelateEntities(itemUid, IS_CONTAINED_BY, containerUid);
}

/**
 * Check if a container contains a specific item
 *
 * Verifies whether a direct IS_CONTAINED_BY relationship exists.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param containerUid - UID of the potential container entity
 * @param itemUid - UID of the potential contained item
 * @returns Object with contains boolean
 *
 * @example
 * const result = await contains(ctx, drawerUid, toolUid);
 * if (result.contains) {
 *   console.log('Drawer contains tool');
 * }
 */
export async function contains(
  ctx: ContainmentOperationsContext,
  containerUid: number,
  itemUid: number
): Promise<{ contains: boolean }> {
  const entity = await ctx.sdk.get(containerUid, {
    contents: { _via: IS_CONTAINED_BY, _reverse: true, _array: true },
  });

  const contents = (entity.contents || []) as Array<{ _uid: number }>;
  const result = contents.some((c) => c._uid === itemUid);

  return { contains: result };
}

/**
 * Build recursive spec for contents depth traversal (reverse direction)
 */
function buildContentsSpec(depth: number): any {
  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec instead
  const contentsSpec: any = {
    _via: IS_CONTAINED_BY,
    _reverse: true, // Get entities where this entity is the rh_object (container)
    _array: true,
  };

  if (depth > 1) {
    contentsSpec.contents = buildContentsSpec(depth - 1);
  }

  return contentsSpec;
}

/**
 * Flatten nested contents and remove duplicates (circular detection)
 */
function flattenContents(
  contentsList: EntityData[],
  depth: number,
  currentDepth: number,
  visited: Set<number>
): EntityData[] {
  const result: EntityData[] = [];
  for (const content of contentsList) {
    const contentUid = content._uid as number;
    if (!visited.has(contentUid)) {
      visited.add(contentUid);
      result.push(content);

      if (content.contents && currentDepth < depth) {
        result.push(
          ...flattenContents(
            content.contents as EntityData[],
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
 * Get all contents of a container entity
 *
 * Retrieves entities that are contained within the specified container using reverse
 * relation traversal. Supports depth traversal and kind filtering.
 * Default depth is 1 (direct contents only). Automatically detects and
 * prevents circular containment loops when depth > 1.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param containerUid - UID of the container entity
 * @param options - Optional configuration
 * @param options.depth - Traversal depth (default: 1, direct contents only)
 * @param options.kindUid - Filter results by kind UID
 * @returns Array of contained entities
 *
 * @example
 * // Get direct contents
 * const contents = await getContents(ctx, drawerUid);
 *
 * // Get all contents 2 levels deep
 * const allContents = await getContents(ctx, cabinetUid, { depth: 2 });
 *
 * // Filter by kind
 * const tools = await getContents(ctx, drawerUid, { kindUid: TOOL_KIND_UID });
 */
export async function getContents(
  ctx: ContainmentOperationsContext,
  containerUid: number,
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
    contents: buildContentsSpec(depth),
  };

  const entity = await ctx.sdk.get(containerUid, spec);
  let contents = (entity.contents || []) as EntityData[];

  // Filter by kind if specified
  if (kindUid) {
    contents = contents.filter((item) =>
      (item._taxonomy as number[])?.includes(kindUid)
    );
  }

  // Flatten nested contents and remove duplicates (circular detection)
  const visited = new Set<number>([containerUid]);
  return flattenContents(contents, depth, 1, visited);
}

/**
 * Build recursive spec for containers depth traversal (forward direction)
 */
function buildContainersSpec(depth: number): any {
  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec instead
  const containersSpec: any = {
    _via: IS_CONTAINED_BY,
    _array: true,
  };

  if (depth > 1) {
    containersSpec.containers = buildContainersSpec(depth - 1);
  }

  return containersSpec;
}

/**
 * Flatten nested containers and remove duplicates (circular detection)
 */
function flattenContainers(
  containersList: EntityData[],
  depth: number,
  currentDepth: number,
  visited: Set<number>
): EntityData[] {
  const result: EntityData[] = [];
  for (const container of containersList) {
    const containerUid = container._uid as number;
    if (!visited.has(containerUid)) {
      visited.add(containerUid);
      result.push(container);

      if (container.containers && currentDepth < depth) {
        result.push(
          ...flattenContainers(
            container.containers as EntityData[],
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
 * Get all containers that contain an item
 *
 * Retrieves entities that the specified item is contained within using forward
 * relation traversal. Supports depth traversal for getting the full
 * containment chain. Default depth is 1 (direct containers only).
 * Automatically detects and prevents circular loops when depth > 1.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param itemUid - UID of the item entity
 * @param options - Optional configuration
 * @param options.depth - Traversal depth (default: 1, direct containers only)
 * @returns Array of container entities
 *
 * @example
 * // Get direct containers
 * const containers = await getContainers(ctx, toolUid);
 *
 * // Get full containment chain
 * const allContainers = await getContainers(ctx, toolUid, { depth: 3 });
 */
export async function getContainers(
  ctx: ContainmentOperationsContext,
  itemUid: number,
  options?: {
    depth?: number;
  }
): Promise<EntityData[]> {
  const depth = options?.depth ?? 1;

  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec - intrinsic fields are auto-included
  const spec: EntitySpec = {
    containers: buildContainersSpec(depth),
  };

  const entity = await ctx.sdk.get(itemUid, spec);
  const containers = (entity.containers || []) as EntityData[];

  // Flatten nested containers and remove duplicates (circular detection)
  const visited = new Set<number>([itemUid]);
  return flattenContainers(containers, depth, 1, visited);
}
