/**
 * Shared Aspect Operations
 *
 * Kind-agnostic aspect lifecycle helpers used by multiple domains.
 *
 * Archivist's `addQualifiedAspect` / `addQuantitativeAspect` are individual
 * methods wired on physical object (730044), individual object (730067) and
 * state (790123), with the same params on each. They're invoked on the
 * individual that owns the aspect.
 */

import { MethodInvokeResult } from '@corpus-relica/sdk-protocol';
import { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';
import type { Uid } from '@corpus-relica/sdk-protocol';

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
 * @param data.value - Value for quantified aspects: the number as written
 *   ("3.40"); its UID and kind follow from the text (systema-relica-public#28),
 *   and a JS number is read as JavaScript writes it (3.40 is "3.4")
 * @param data.unit - Unit of measure UID
 * @param data.unitName - Unit name, when the unit is given by name
 * @param data.qualification - Qualification UID for qualified aspects
 * @returns Created aspect UID and relation fact UID
 * @throws MethodInvokeError when the aspect kind's category isn't exactly
 *   aspect (790229), e.g. a role or information kind: the platform refuses
 *   it with a 422 (systema-relica#1268)
 */
export async function addAspect(
  ctx: AspectOperationsContext,
  ownerUid: Uid,
  aspectKindUid: Uid,
  data: {
    value?: any;
    unit?: Uid;
    unitName?: string;
    qualification?: Uid;
  }
): Promise<{ aspectUid: Uid; factUid: Uid | null }> {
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

    result = await ctx.portal.invokeMethod(token, ownerUid, 'addQualifiedAspect', params, undefined, { collectionUid });
  } else {
    const valueStr = data.value != null ? String(data.value) : '0';

    const params: Record<string, unknown> = {
      aspectKindUid,
      valueStr,
    };
    if (data.unit != null) params.unit = data.unit;
    if (data.unitName != null) params.unitName = data.unitName;

    result = await ctx.portal.invokeMethod(token, ownerUid, 'addQuantitativeAspect', params, undefined, { collectionUid });
  }

  await ctx.sdk.invalidateCache(ownerUid);

  return {
    aspectUid: result.entityUid!,
    factUid: result.createdFacts?.[0] ?? null,
  };
}
