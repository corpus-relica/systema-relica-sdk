/**
 * Shared Aspect Operations
 *
 * Kind-agnostic aspect lifecycle helpers used by multiple domains.
 *
 * Archivist's `addQualifiedAspect` / `addQuantitativeAspect` methods are
 * dual-registered on PHYSICAL_OBJECT (730044) and STATE (790123) — the same
 * payload shape works for both. Consumers dispatch on whichever entity UID
 * owns the aspect.
 */

import { ScalarKinds, MethodInvokeResult } from '@corpus-relica/sdk-protocol';
import { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/**
 * Aspect operations context
 * Provides the SDK and Portal client needed for operations
 */
export interface AspectOperationsContext {
  sdk: IBackendSDK;
  portal: PortalAPIClient;
}

/**
 * Add an aspect to an entity
 *
 * Creates a new aspect entity (quantified or qualified) and relates it
 * to the owning entity via HAS_AS_ASPECT (1727). The owning entity can be
 * a physical object or a state — the archivist method runtime dispatches
 * based on the entity's taxonomy.
 *
 * This differs from `addAspectToEntity` (legacy primitive) which relates
 * an existing aspect. Here we CREATE a new aspect entity, then relate it.
 *
 * @param ctx - Operation context with SDK and Portal
 * @param ownerUid - UID of the entity receiving the aspect (PO or State)
 * @param aspectKindUid - UID of the aspect kind (e.g., 550464 for width)
 * @param data - Aspect data
 * @param data.value - Value for quantified aspects
 * @param data.scalarKind - Scalar kind UID (rational number, integer, etc.)
 * @param data.unit - Unit of measure UID
 * @param data.qualification - Qualification UID for qualified aspects
 * @param data.name - Optional aspect name
 * @returns Created aspect UID and relation fact UID
 */
export async function addAspect(
  ctx: AspectOperationsContext,
  ownerUid: number,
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
    const params: Record<string, unknown> = {
      aspectKindUid,
      qualificationUid: data.qualification!,
    };
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await ctx.portal.invokeMethod(token, ownerUid, 'addQualifiedAspect', params);
    result = response.data!;
  } else {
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

    const response = await ctx.portal.invokeMethod(token, ownerUid, 'addQuantitativeAspect', params);
    result = response.data!;
  }

  await ctx.sdk.invalidateCache(ownerUid);

  return {
    aspectUid: result.entityUid!,
    factUid: result.createdFacts?.[0] ?? 0,
  };
}
