/**
 * Base class for all domain operation classes
 *
 * Provides shared utilities and access to SDK primitives and Portal API.
 * All domain classes extend this to ensure consistent architecture.
 */

import {
  ScriptRefusedError,
  ScriptUncertainError,
  type CommittedStep,
  type CreateKindInput,
  type EntityData,
  type MethodInvokeResult,
  type RemoveResult,
  type ResolvedEntity,
  type ResolvedFact,
  type ScriptStep,
} from '@corpus-relica/sdk-protocol';
import { mapResolvedToEntityData } from '../../utils/resolved-mapper';
import type { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';
import { isUid } from '@corpus-relica/sdk-protocol';
import type { Uid } from '@corpus-relica/sdk-protocol';

/**
 * The facts a remove method answered under its `removed` return key.
 * Absent or non-fact values count as nothing removed.
 */
export function removedFactsOf(result: MethodInvokeResult): ResolvedFact[] {
  const removed = result.returnMap?.removed;
  const values = removed == null ? [] : Array.isArray(removed) ? removed : [removed];
  return values.filter((v): v is ResolvedFact => (v as ResolvedFact)._factUid != null);
}

/**
 * The UID a method answered under `key`: its `returnMap` entry, which the
 * resolution layer hydrates (`{ uid, quintType, nature, model }`) or leaves
 * a bare UID.
 */
export function returnedUidOf(result: MethodInvokeResult, key: string): Uid | undefined {
  const value = result.returnMap?.[key] as unknown;
  const first = Array.isArray(value) ? value[0] : value;
  // UIDs are text (systema-relica-public#30): a bare UID, or a hydrated entry.
  if (isUid(first)) return first;
  if (first && typeof first === 'object') {
    const entity = first as { uid?: unknown; _uid?: unknown; model?: { _uid?: unknown } };
    const uid = entity.uid ?? entity._uid ?? entity.model?._uid;
    return isUid(uid) ? uid : undefined;
  }
  return undefined;
}

/**
 * The entities a method answered under `key`, mapped like every other read:
 * hydrated entries (`{ uid, quintType, nature, model }`) become EntityData,
 * bare UIDs `{ _uid }`.
 */
export function returnedEntitiesOf(result: MethodInvokeResult, key: string): EntityData[] {
  const value = result.returnMap?.[key] as unknown;
  const values = value == null ? [] : Array.isArray(value) ? value : [value];
  return values.flatMap((v): EntityData[] => {
    if (isUid(v)) return [{ _uid: v, _taxonomy: [] } as EntityData];
    if (v && typeof v === 'object' && 'model' in v) return [mapResolvedToEntityData(v as ResolvedEntity)];
    return [];
  });
}

/**
 * A string a script passes as is. A value starting with `$` is a reference
 * to an earlier step, so a literal one is written `$$…`.
 */
export function scriptLiteral(value: string): string {
  return value.startsWith('$') ? `$${value}` : value;
}

/** The UID a committed step answered under `key`: a UID, or the first of a list. */
export function committedValueOf(step: CommittedStep | undefined, key: string): Uid | undefined {
  const value = step?.values?.[key];
  return Array.isArray(value) ? value[0] : value;
}

/** A category whose `createKind` a domain wraps: its top kind. */
export interface KindCategory {
  uid: Uid;
  name: string;
}

/** What a write method made: the UIDs of the facts it created. */
export interface WriteResult {
  factUids: Uid[];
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
    collectionUid?: Uid;
  } {
    const authContext = this.sdk._resolveAuthContext();

    return {
      token: authContext.token,
      collectionUid: authContext.collectionContext?.defaultCollectionId,
    };
  }

  /**
   * Invoke a write method on `selfUid` in the caller's default collection,
   * and invalidate the caches of `selfUid` and every UID in `touched`.
   *
   * @throws MethodInvokeError when the method or Submit's check refuses it
   *   (422, with `refusals`) or the caller may not write there (403)
   */
  protected async invokeWrite(
    selfUid: Uid,
    methodName: string,
    params: Record<string, unknown>,
    touched: Uid[] = []
  ): Promise<MethodInvokeResult> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const result = await this.portal.invokeMethod(token, selfUid, methodName, params, undefined, { collectionUid });

    for (const uid of [selfUid, ...touched]) {
      await this.sdk.invalidateCache(uid);
    }
    return result;
  }

  /**
   * Run `steps` as one script in the caller's default collection: dry run,
   * then commit with the dry run's key, all or nothing. Invalidates the
   * caches of `touched` once the commit is written or may have been.
   *
   * @returns the committed steps, whose `values` hold what each answered
   * @throws ScriptRefusedError when nothing was written: the dry run failed
   *   (`reason: 'dry-run'`, `failedStep`), Submit's check refused it
   *   (`'invalid'`), or the commit was refused (its `reason`)
   * @throws ScriptUncertainError when the commit may have been written.
   *   Don't retry it blindly: every new thing would be made twice.
   */
  protected async runScript(steps: ScriptStep[], touched: Uid[]): Promise<CommittedStep[]> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const options = { collectionUid };

    const run = await this.portal.dryRunScript(token, steps, undefined, options);
    if (!run.ok || !run.key) {
      throw new ScriptRefusedError(
        run.failedStep?.message ?? 'The dry run failed',
        'dry-run',
        run.failedStep,
        run.validation
      );
    }
    if (run.validation && !run.validation.valid) {
      throw new ScriptRefusedError(
        run.validation.message ?? "Submit's check refused what it would write",
        'invalid',
        undefined,
        run.validation
      );
    }

    const commit = await this.portal.commitScript(token, steps, run.key, undefined, options);
    if (commit.outcome === 'refused') {
      throw new ScriptRefusedError(commit.message, commit.reason, commit.failedStep, commit.validation);
    }

    // Written, or maybe written: either way the touched things may have changed
    for (const uid of touched) {
      await this.sdk.invalidateCache(uid);
    }
    if (commit.outcome === 'uncertain') {
      throw new ScriptUncertainError(commit.message);
    }
    return commit.steps;
  }

  /**
   * Refuse a supertype that isn't `category`'s top kind or a kind under it.
   * `createKind` itself doesn't check yet (systema-relica#1362).
   */
  protected async assertSupertypeIn(category: KindCategory, supertypeUid: Uid): Promise<void> {
    if (supertypeUid === category.uid) return;

    const response = await this.portal.invokeMethod(this.userToken, supertypeUid, 'getEntity', {});
    const supertype = response.entities?.[0];
    if (!supertype) {
      throw new Error(`Supertype ${supertypeUid} not found`);
    }
    const taxonomy: unknown = supertype.model?._taxonomy;
    if (!Array.isArray(taxonomy) || !taxonomy.includes(category.uid)) {
      const name = supertype.model?.name?.value ?? supertype.model?.name;
      const label = typeof name === 'string' ? `'${name}' (${supertypeUid})` : `${supertypeUid}`;
      throw new Error(`${label} is not a kind of ${category.name} (${category.uid})`);
    }
  }

  /**
   * Make a kind in `category`: `new > 1146 > supertype`, the supertype
   * defaulting to the category's top kind. `createKind` is invoked on the
   * top kind, so a supertype outside the category can't pick another
   * category's method; it's refused before anything is written.
   *
   * @returns the new kind, read back through the resolution layer
   */
  protected async createKindIn(category: KindCategory, data: CreateKindInput): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }
    const supertypeUid = data.supertypeUid ?? category.uid;
    await this.assertSupertypeIn(category, supertypeUid);

    const params: Record<string, unknown> = { name: data.name, supertypeUid };
    if (data.description) params.description = data.description;

    const response = await this.invokeWrite(category.uid, 'createKind', params, [supertypeUid]);
    const newKindUid = response.entityUid ?? returnedUidOf(response, 'newKind');
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    const readback = await this.portal.invokeMethod(this.userToken, newKindUid, 'getEntity', {});
    const created = readback.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }

  /**
   * Invoke a remove method on `selfUid` and answer what it removed.
   *
   * Remove methods take the thing at the other end, never a fact UID, and
   * find the fact by the two things and its exact relation
   * (systema-relica#1305). Nothing to remove is a quiet no-op, answered as
   * `removed: []`. Both ends' caches are invalidated.
   */
  protected async invokeRemove(
    selfUid: Uid,
    methodName: string,
    params: Record<string, unknown>,
    otherUid: Uid
  ): Promise<RemoveResult> {
    const result = await this.portal.invokeMethod(this.userToken, selfUid, methodName, params);

    await this.sdk.invalidateCache(selfUid);
    await this.sdk.invalidateCache(otherUid);

    return { removed: removedFactsOf(result) };
  }
}
