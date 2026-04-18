/**
 * States Domain Operations
 *
 * Provides domain-specific methods for State operations.
 * States represent states of being for entities.
 *
 * Aspect methods mirror the physical-object side — archivist dual-registered
 * `addQualifiedAspect`, `addQuantitativeAspect`, `removeAspect`, and
 * `getAspects` on State (790123) as of corpus-relica/systema-relica#698. This
 * lets states carry *temporal* aspects ("currently soot-stained") the way
 * physical objects carry *essential* aspects ("essentially red").
 */

import {
  EntityData,
  QuintessentialTypes,
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { addAspect as addAspectFn, AspectOperationsContext } from '../shared/aspects';
import { SearchKindsOptions } from '../shared/search-kinds-options';
import {
  extractResolvedEntities,
  extractSingleResolvedEntity,
  mapResolvedToEntityData,
} from '../../utils/resolved-mapper';

/**
 * State domain operation class
 *
 * Handles operations on States (quintessential type 790123):
 * states of being for entities.
 *
 * State-lifecycle methods (enter/transition/exit) land in #160.
 */
export class StateOperations extends DomainOperations {
  private get operationContext(): AspectOperationsContext {
    return {
      sdk: this.sdk,
      portal: this.portal,
    };
  }

  /**
   * Get all subtypes (kinds) of STATE.
   *
   * @example
   * const kinds = await sdk.states.getKinds();
   * // [{ lh_object_uid: 100001, lh_object_name: 'running', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.STATE
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search state kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > STATE` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   *
   * @example
   * const results = await sdk.states.searchKinds('stop');
   * // [{ lh_object_uid: 100002, lh_object_name: 'stopped', ... }]
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.STATE}`;
    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term,
            mode: options?.mode || 'contains',
          },
        },
      }
    );
    const facts = response.data?.data?.facts || response.data?.facts || [];
    if (!response.success || !Array.isArray(facts)) return [];
    return facts;
  }

  /**
   * Create a new State kind (subtype of STATE).
   *
   * Dispatches `createKind` on STATE (790123) via the archivist method runtime.
   * The new kind becomes a specialization of STATE; its UID is readable back
   * via `getKinds()` / `searchKinds()` afterwards.
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.description - Optional description
   * @returns Created State kind entity
   *
   * @example
   * const runningKind = await sdk.states.createKind({
   *   name: "running",
   *   description: "Operational state — actively processing",
   * });
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.STATE,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.STATE,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    await this.sdk.invalidateCache(QuintessentialTypes.STATE);

    const token2 = this.sdk._resolveAuthContext().token;
    const readback = await this.portal.invokeMethod(token2, newKindUid, 'getEntity', {});
    const created = readback.data?.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }

  /**
   * Add an aspect to a state
   *
   * Creates a new aspect entity (quantified or qualified) and relates it
   * to this state via HAS_AS_ASPECT (1727). Kind-agnostic delegation to
   * the archivist `addQualifiedAspect` / `addQuantitativeAspect` methods.
   *
   * @param stateUid - UID of the state
   * @param aspectKindUid - UID of the aspect kind
   * @param data - Aspect data (value + scalarKind + unit, OR qualification)
   * @returns Created aspect UID and relation fact UID
   *
   * @example
   * // Qualified temporal aspect: state is currently soot-stained
   * await sdk.states.addAspect(stateUid, sootinessKindUid, {
   *   qualification: sootStainedUid,
   * });
   *
   * // Quantitative temporal aspect: state has temperature 500°C
   * await sdk.states.addAspect(stateUid, temperatureKindUid, {
   *   value: 500,
   *   scalarKind: 928234,
   *   unit: 920247, // celsius
   * });
   */
  async addAspect(
    stateUid: number,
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
    return addAspectFn(this.operationContext, stateUid, aspectKindUid, data);
  }

  /**
   * Remove an aspect from a state with cascade delete
   *
   * Delegates to the archivist method runtime which handles:
   * 1. Deprecates the "has as aspect" relation fact
   * 2. Queries and deletes any value entities
   * 3. Deletes the aspect entity
   *
   * Dispatched on the STATE quintessential type UID — the method is
   * fact-scoped, not entity-scoped, so no stateUid parameter is needed.
   *
   * @param factUid - UID of the "has as aspect" (1727) relation fact
   * @param aspectUid - UID of the aspect entity to delete
   *
   * @example
   * const aspects = await sdk.states.getAspects(stateUid);
   * const soot = aspects.find(a => a.name === 'sootiness');
   * await sdk.states.removeAspect(soot._factUid, soot._uid);
   */
  async removeAspect(factUid: number, aspectUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.STATE, 'removeAspect', {
      factUid,
      aspectUid,
    });

    // Clear all cache — fact-based removal doesn't know which entities were affected
    await this.sdk.clearCache();
  }

  /**
   * Get all aspects of a state
   *
   * Retrieves all aspects attached to this state via HAS_AS_ASPECT.
   *
   * @param stateUid - UID of the state
   * @param options - Optional configuration
   * @param options.kindUid - Filter by aspect kind UID
   * @returns Array of aspect entities with values
   *
   * @example
   * const aspects = await sdk.states.getAspects(stateUid);
   * const sootinessAspects = await sdk.states.getAspects(stateUid, {
   *   kindUid: sootinessKindUid,
   * });
   */
  async getAspects(
    stateUid: number,
    options?: { kindUid?: number }
  ): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const kindUid = options?.kindUid;

    const response = await this.portal.invokeMethod(token, stateUid, 'getAspects', {});
    let aspects = extractResolvedEntities(response.data);

    if (kindUid) {
      aspects = aspects.filter((a) => (a._taxonomy as number[])?.includes(kindUid));
    }

    return aspects;
  }

  // ============================================================
  // State Lifecycle Operations (archivist #704)
  // ============================================================

  /**
   * Transition from one state to another (existing) state
   *
   * Wires structural facts only — relates `fromStateUid → IS_CHANGED_INTO →
   * toStateUid`, optionally anchored via `viaOccurrenceUid` and `atMs`.
   * Does **not** create the target state; both states must already exist
   * (typically created via `enterState` / `enterStateAt` first).
   *
   * Canonical two-step pattern:
   * ```typescript
   * const { stateUid: openUid } = await sdk.physicalObjectOps.enterState(
   *   pumpUid,
   *   openKindUid
   * );
   * const { stateUid: closedUid } = await sdk.physicalObjectOps.enterState(
   *   pumpUid,
   *   closedKindUid
   * );
   * await sdk.states.transitionState(openUid, closedUid, closingEventUid, Date.now());
   * ```
   *
   * @param fromStateUid - UID of the predecessor state
   * @param toStateUid - UID of an existing successor State entity (NOT a kind)
   * @param viaOccurrenceUid - UID of the occurrence that caused the transition
   * @param atMs - Optional epoch ms; when present, anchors transition with
   *   ~12 facts (period, start/end points, etc.). Without atMs, ~3 structural
   *   facts only.
   * @returns Created fact UIDs (and `toStateUid` echoed for symmetry)
   */
  async transitionState(
    fromStateUid: number,
    toStateUid: number,
    viaOccurrenceUid: number,
    atMs?: number
  ): Promise<{ toStateUid: number; factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { toStateUid, viaOccurrenceUid };
    if (atMs != null) params.atMs = atMs;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      fromStateUid,
      'transitionState',
      params
    );

    await this.sdk.invalidateCache(fromStateUid);
    await this.sdk.invalidateCache(toStateUid);

    return {
      toStateUid,
      factUids: response.data?.createdFacts ?? [],
    };
  }

  /**
   * Transition from this state to a new state of a given kind (composed)
   *
   * Convenience that composes the canonical two-step pattern in a single
   * call: creates the target state via `physicalObjectOps.enterState` and
   * then wires the transition via `transitionState`. Returns the new state
   * UID and the union of fact UIDs from both steps.
   *
   * Note: not atomic. If `transitionState` fails after `enterState`
   * succeeds, the new state remains. For atomic semantics use the
   * archivist primitive directly.
   *
   * @param fromStateUid - UID of the predecessor state
   * @param poUid - UID of the physical object the new state attaches to
   * @param toStateKindUid - UID of the kind to classify the new state by
   * @param viaOccurrenceUid - UID of the occurrence that caused the transition
   * @param atMs - Optional epoch ms anchor for the transition
   * @returns New state UID and combined fact UIDs from both calls
   *
   * @example
   * const { toStateUid } = await sdk.states.transitionStateAt(
   *   openStateUid,
   *   pumpUid,
   *   closedKindUid,
   *   closingEventUid,
   *   Date.now()
   * );
   */
  async transitionStateAt(
    fromStateUid: number,
    poUid: number,
    toStateKindUid: number,
    viaOccurrenceUid: number,
    atMs?: number
  ): Promise<{ toStateUid: number; factUids: number[] }> {
    const enter = await this.sdk.physicalObjectOps.enterState(poUid, toStateKindUid);
    const transition = await this.transitionState(
      fromStateUid,
      enter.stateUid,
      viaOccurrenceUid,
      atMs
    );
    return {
      toStateUid: enter.stateUid,
      factUids: [...enter.factUids, ...transition.factUids],
    };
  }

  /**
   * Exit this state
   *
   * Marks the state as ended. Both options are independent — archivist
   * `if:` blocks handle each combination:
   * - both present: anchors the exit with a time and relates a cause
   * - `atMs` only: sets an end-point fact
   * - `viaOccurrenceUid` only: relates a cause without a timestamp
   * - neither: no-op closure
   *
   * @param stateUid - UID of the state to exit
   * @param options - Optional end-point configuration
   * @param options.atMs - Epoch milliseconds marking the exit
   * @param options.viaOccurrenceUid - UID of the occurrence that caused the exit
   *
   * @example
   * await sdk.states.exitState(stateUid, { atMs: Date.now(), viaOccurrenceUid: 42 });
   */
  async exitState(
    stateUid: number,
    options?: { atMs?: number; viaOccurrenceUid?: number }
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {};
    if (options?.atMs != null) params.atMs = options.atMs;
    if (options?.viaOccurrenceUid != null) params.viaOccurrenceUid = options.viaOccurrenceUid;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, stateUid, 'exitState', params);

    await this.sdk.invalidateCache(stateUid);

    return {
      factUids: response.data?.createdFacts ?? [],
    };
  }

  // ============================================================
  // Causal links (archivist #705)
  //
  // `relateCause` / `unrelateCause` and `getCauses` / `getEffects` are
  // registered on STATE only; Occurrence (193671) is a subtype of State per
  // Gellish, so dispatch reaches these methods for occurrence entities via
  // the supertype walk. Same uid can be a State or an Occurrence.
  // ============================================================

  /**
   * Link a state or occurrence to its cause via the generic `has as cause`
   * (1922) relation.
   *
   * @param effectUid - UID of the state or occurrence that was caused
   * @param causeUid - UID of the entity that caused it
   * @returns Created fact UID(s)
   */
  async relateCause(
    effectUid: number,
    causeUid: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { causeUid };
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, effectUid, 'relateCause', params);

    await this.sdk.invalidateCache(effectUid);
    await this.sdk.invalidateCache(causeUid);

    return {
      factUids: response.data?.createdFacts ?? [],
    };
  }

  /**
   * Remove a causal relation by deprecating the 1922 `has as cause` fact.
   *
   * @param factUid - UID of the fact to deprecate (obtain via pull / query)
   */
  async unrelateCause(factUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.STATE, 'unrelateCause', {
      factUid,
    });

    // Fact-scoped removal — clear all cache (we don't know which entities were affected).
    await this.sdk.clearCache();
  }

  /**
   * Get causes of this state or occurrence (forward 1922).
   *
   * Works for both State and Occurrence UIDs — archivist registers the
   * method on State, Occurrence reaches it via supertype walk.
   *
   * @param uid - State or Occurrence UID
   * @returns Array of cause entities (states or occurrences)
   */
  async getCauses(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, uid, 'getCauses', {});
    return extractResolvedEntities(response.data);
  }

  /**
   * Get effects of this state or occurrence (reverse 1922).
   *
   * Works for both State and Occurrence UIDs — same dispatch as `getCauses`.
   *
   * @param uid - State or Occurrence UID
   * @returns Array of effect entities (states or occurrences)
   */
  async getEffects(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, uid, 'getEffects', {});
    return extractResolvedEntities(response.data);
  }

  // ============================================================
  // Transition reads (archivist #706)
  // ============================================================

  /**
   * Get the physical object occupying this state (reverse 5448).
   *
   * @param stateUid - UID of the state
   * @returns The physical object in this state, or null if none found
   */
  async getStateOccupant(stateUid: number): Promise<EntityData | null> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, stateUid, 'getStateOccupant', {});
    return extractSingleResolvedEntity(response.data);
  }

  /**
   * Get states this one transitioned into (forward 1199 `is changed into`).
   *
   * @param stateUid - UID of the state
   * @returns Array of successor state entities
   */
  async getTransitionSuccessors(stateUid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(
      token,
      stateUid,
      'getTransitionSuccessors',
      {}
    );
    return extractResolvedEntities(response.data);
  }

  /**
   * Get states that transitioned into this one (reverse 1199).
   *
   * @param stateUid - UID of the state
   * @returns Array of predecessor state entities
   */
  async getTransitionPredecessors(stateUid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(
      token,
      stateUid,
      'getTransitionPredecessors',
      {}
    );
    return extractResolvedEntities(response.data);
  }
}
