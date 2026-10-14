/**
 * Base class for all domain operation classes
 *
 * Provides shared utilities and access to SDK primitives and Portal API.
 * All domain classes extend this to ensure consistent architecture.
 */

import type {
  EntityData,
  MethodInvokeResult,
  RemoveResult,
  ResolvedEntity,
  ResolvedFact,
} from '@corpus-relica/sdk-protocol';
import { mapResolvedToEntityData } from '../../utils/resolved-mapper';
import type { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/**
 * The facts a remove method answered under its `removed` return key.
 * Absent or non-fact values count as nothing removed.
 */
export function removedFactsOf(result: MethodInvokeResult | undefined): ResolvedFact[] {
  const removed = result?.returnMap?.removed;
  const values = removed == null ? [] : Array.isArray(removed) ? removed : [removed];
  return values.filter((v): v is ResolvedFact => (v as ResolvedFact)._factUid != null);
}

/**
 * The UID a method answered under `key`: its `returnMap` entry, which the
 * resolution layer hydrates (`{ uid, quintType, nature, model }`) or leaves
 * a bare UID.
 */
export function returnedUidOf(result: MethodInvokeResult | undefined, key: string): number | undefined {
  const value = result?.returnMap?.[key] as unknown;
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === 'number') return first;
  if (typeof first === 'string' && first.trim() !== '' && !Number.isNaN(Number(first))) return Number(first);
  if (first && typeof first === 'object') {
    const entity = first as { uid?: unknown; _uid?: unknown; model?: { _uid?: unknown } };
    const uid = entity.uid ?? entity._uid ?? entity.model?._uid;
    return uid != null ? Number(uid) : undefined;
  }
  return undefined;
}

/**
 * The entities a method answered under `key`, mapped like every other read:
 * hydrated entries (`{ uid, quintType, nature, model }`) become EntityData,
 * bare UIDs `{ _uid }`.
 */
export function returnedEntitiesOf(result: MethodInvokeResult | undefined, key: string): EntityData[] {
  const value = result?.returnMap?.[key] as unknown;
  const values = value == null ? [] : Array.isArray(value) ? value : [value];
  return values.flatMap((v): EntityData[] => {
    if (typeof v === 'number') return [{ _uid: v } as EntityData];
    if (v && typeof v === 'object' && 'model' in v) return [mapResolvedToEntityData(v as ResolvedEntity)];
    return [];
  });
}

/** What a write method made: the UIDs of the facts it created. */
export interface WriteResult {
  factUids: number[];
}

/**
 * Abstract base class for domain-specific operations
 *
 * Domain classes compose SDK primitives (instantiateKind, relateEntities, etc.)
 * into higher-level domain operations organized by quintessential category.
 *
 * The userToken is resolved dynamically via the SDK's auth context,
 * not captured at construction time. This ensures request-scoped
 * token isolation in multi-user server contexts.
 *
 * @example
 * export class PhysicalObjectOperations extends DomainOperations {
 *   async createKind(name: string): Promise<number> {
 *     return this.sdk.specializeKind(PHYSICAL_OBJECT, name);
 *   }
 * }
 */
export abstract class DomainOperations {
  constructor(
    protected readonly sdk: IBackendSDK
  ) {}

  /**
   * Dynamic token getter — resolves from SDK's auth context per call
   */
  protected get userToken(): string {
    return this.sdk._resolveAuthContext().token;
  }

  /**
   * Access to Portal API client for direct Portal operations
   *
   * @example
   * const response = await this.portal.modelPull(this.userToken, uid, spec);
   */
  protected get portal(): PortalAPIClient {
    return this.sdk.portal;
  }

  /**
   * Get method-runtime invocation context from the SDK auth context.
   */
  protected getMethodInvocationContext(): {
    token: string;
    collectionUid?: number;
  } {
    const authContext = this.sdk._resolveAuthContext();

    return {
      token: authContext.token,
      collectionUid: authContext.collectionContext?.defaultCollectionId,
    };
  }

  /**
   * Invoke a remove method on `selfUid` and answer what it removed.
   *
   * Remove methods take the thing at the other end, never a fact UID, and
   * find the fact by the two things and its exact relation
   * (systema-relica#1305). Nothing to remove is a quiet no-op, answered as
   * `removed: []`. Both ends' caches are invalidated.
   */
  /**
   * Invoke a write method on `selfUid` in the caller's default collection,
   * and invalidate the caches of `selfUid` and every UID in `touched`.
   *
   * @throws MethodInvokeError when the method or Submit's check refuses it
   *   (422, with `refusals`) or the caller may not write there (403)
   */
  protected async invokeWrite(
    selfUid: number,
    methodName: string,
    params: Record<string, unknown>,
    touched: number[] = []
  ): Promise<MethodInvokeResult | undefined> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, selfUid, methodName, params, undefined, { collectionUid });

    for (const uid of [selfUid, ...touched]) {
      await this.sdk.invalidateCache(uid);
    }
    return response.data;
  }

  protected async invokeRemove(
    selfUid: number,
    methodName: string,
    params: Record<string, unknown>,
    otherUid: number
  ): Promise<RemoveResult> {
    const response = await this.portal.invokeMethod(this.userToken, selfUid, methodName, params);

    await this.sdk.invalidateCache(selfUid);
    await this.sdk.invalidateCache(otherUid);

    return { removed: removedFactsOf(response.data) };
  }
}
