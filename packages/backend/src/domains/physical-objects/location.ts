/**
 * Physical Object Location Operations
 *
 * Handles spatial location relationships between physical objects using relation UID 5138.
 * All relations are directional in expression (lh_object → rh_object).
 * IS_LOCATED_IN expresses that an object is located in a locator.
 */

import { EntityData, EntitySpec } from '@corpus-relica/sdk-protocol';
import { RelicaBackendSDK } from '../../core/backend-sdk';
import { PortalAPIClient } from '../../core/backend-sdk';

/** Relation UID for "is located in" */
const IS_LOCATED_IN = 5138;

/**
 * Location operations context
 * Provides the SDK and Portal client needed for operations
 */
export interface LocationOperationsContext {
  sdk: RelicaBackendSDK;
  portal: PortalAPIClient;
  userToken: string;
}

/**
 * Relate an object to a locator (object → locator)
 *
 * Creates a directional IS_LOCATED_IN relationship where the object
 * is located within the locator. This does not remove existing locations.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the object entity
 * @param locatorUid - UID of the locator entity
 * @returns Object containing the created fact UID
 */
export async function locate(
  ctx: LocationOperationsContext,
  objectUid: number,
  locatorUid: number
): Promise<{ factUid: number }> {
  const factUid = await ctx.sdk.relateEntities(objectUid, IS_LOCATED_IN, locatorUid);
  return { factUid };
}

/**
 * Remove all location relations for an object
 *
 * Removes every IS_LOCATED_IN relationship for the given object.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the object entity
 */
export async function unlocate(
  ctx: LocationOperationsContext,
  objectUid: number
): Promise<void> {
  const spec: EntitySpec = {
    locations: { _via: IS_LOCATED_IN, _array: true },
  };

  const entity = await ctx.sdk.get(objectUid, spec);
  const locations = (entity.locations || []) as Array<{ _uid: number }>;

  for (const location of locations) {
    // Use SDK's unrelateEntities which invalidates cache
    await ctx.sdk.unrelateEntities(objectUid, IS_LOCATED_IN, location._uid);
  }
}

/**
 * Check if an object is located in a specific locator
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the object entity
 * @param locatorUid - UID of the locator entity
 * @returns Object with located boolean and optional factUids
 */
export async function isLocatedIn(
  ctx: LocationOperationsContext,
  objectUid: number,
  locatorUid: number
): Promise<{ located: boolean; factUids?: number[] }> {
  const spec: EntitySpec = {
    locations: { _via: IS_LOCATED_IN, _array: true },
  };

  const entity = await ctx.sdk.get(objectUid, spec);
  const locations = (entity.locations || []) as Array<{ _uid: number; _factUid?: number }>;
  const matches = locations.filter((loc) => loc._uid === locatorUid);

  if (matches.length === 0) {
    return { located: false };
  }

  const factUids = matches
    .map((loc) => loc._factUid)
    .filter((uid): uid is number => typeof uid === 'number');

  return factUids.length > 0 ? { located: true, factUids } : { located: true };
}

/**
 * Get the first location for an object
 *
 * Returns the first located-in entity or null when none exist.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the object entity
 * @returns Location entity or null
 */
export async function getLocation(
  ctx: LocationOperationsContext,
  objectUid: number
): Promise<EntityData | null> {
  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec - intrinsic fields are auto-included
  const spec: EntitySpec = {
    locations: {
      _via: IS_LOCATED_IN,
      _array: true,
    },
  };

  const entity = await ctx.sdk.get(objectUid, spec);
  const locations = (entity.locations || []) as EntityData[];

  return locations[0] || null;
}

/**
 * Get entities located in a locator
 *
 * Retrieves entities that have IS_LOCATED_IN pointing to the locator.
 * Supports optional kind filtering.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param locatorUid - UID of the locator entity
 * @param options - Optional configuration
 * @param options.kindUid - Filter results by kind UID
 * @returns Array of located entities
 */
export async function getLocatedIn(
  ctx: LocationOperationsContext,
  locatorUid: number,
  options?: {
    kindUid?: number;
  }
): Promise<EntityData[]> {
  const kindUid = options?.kindUid;

  // Portal Pull API doesn't support _field notation for intrinsic fields
  // Use simple relation traversal spec - intrinsic fields are auto-included
  const spec: EntitySpec = {
    locatedIn: {
      _via: IS_LOCATED_IN,
      _reverse: true,
      _array: true,
    },
  };

  const entity = await ctx.sdk.get(locatorUid, spec);
  let located = (entity.locatedIn || []) as EntityData[];

  if (kindUid) {
    located = located.filter((loc) =>
      (loc._taxonomy as number[])?.includes(kindUid)
    );
  }

  return located;
}
