/**
 * Physical Object Location Operations
 *
 * Remaining standalone functions that haven't been migrated to method runtime.
 * Read operations (getLocation, getLocatedIn, isLocatedIn) moved to
 * physical-object-operations.ts via invokeMethod().
 * Write operations (locate) moved to physical-object-operations.ts via invokeMethod().
 */

import { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/**
 * Location operations context
 */
export interface LocationOperationsContext {
  sdk: IBackendSDK;
  portal: PortalAPIClient;
}

/**
 * Remove all location relations for an object
 *
 * Queries locations via method runtime, then calls removeFromLocation
 * for each. No archivist method exists for bulk unlocate yet.
 */
export async function unlocate(
  ctx: LocationOperationsContext,
  objectUid: number
): Promise<void> {
  const token = ctx.sdk._resolveAuthContext().token;
  const response = await ctx.portal.invokeMethod(token, objectUid, 'getLocation', {});
  const locations = (response.data?.entities || []) as Array<{ uid: number }>;

  for (const location of locations) {
    await ctx.portal.invokeMethod(token, objectUid, 'removeFromLocation', { locationUid: location.uid });
  }
}
