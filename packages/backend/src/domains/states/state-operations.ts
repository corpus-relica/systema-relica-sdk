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
  RemoveResult,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations, WriteResult, returnedEntitiesOf, returnedUidOf } from '../base/domain-operations';

/** A deadline: the intended period, its due point, and the point's value. */
export interface Deadline {
  periods: EntityData[];
  duePoints: EntityData[];
  dueValues: EntityData[];
}

/** What a reanchor wrote, and the point it anchored to (none when skipped). */
export interface ReanchorResult extends WriteResult {
  pointUid?: number;
}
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
    const facts = response.data?.facts || [];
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

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.STATE,
      'createKind',
      params,
      undefined,
      { collectionUid }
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
   * @param data - Aspect data (value + unit, OR qualification)
   * @returns Created aspect UID and relation fact UID
   * @throws MethodInvokeError when the aspect kind's category isn't exactly
   *   aspect (790229), e.g. a role or information kind: the platform refuses
   *   it with a 422 (systema-relica#1268)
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
   *   unit: 920247, // celsius
   * });
   */
  async addAspect(
    stateUid: number,
    aspectKindUid: number,
    data: {
      value?: any;
      unit?: number;
      unitName?: string;
      qualification?: number;
    }
  ): Promise<{ aspectUid: number; factUid: number }> {
    return addAspectFn(this.operationContext, stateUid, aspectKindUid, data);
  }

  /**
   * Remove an aspect from a state
   *
   * Invoked on the state: removes the aspect it has (`state > =1727 >
   * aspect`) with its classification and value, and the aspect's number only
   * when nothing else uses it. Not this state's aspect: removes nothing
   * (systema-relica#1315).
   *
   * @param stateUid - UID of the state that has the aspect
   * @param aspectUid - UID of the aspect to remove
   * @returns The `has as aspect` fact removed; empty when it wasn't this state's aspect
   *
   * @example
   * const aspects = await sdk.states.getAspects(stateUid);
   * const soot = aspects.find(a => a.name === 'sootiness');
   * await sdk.states.removeAspect(stateUid, soot._uid);
   */
  async removeAspect(stateUid: number, aspectUid: number): Promise<RemoveResult> {
    return this.invokeRemove(stateUid, 'removeAspect', { aspectUid }, aspectUid);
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

    const response = await this.portal.invokeMethod(
      token,
      fromStateUid,
      'transitionState',
      params,
      undefined,
      { collectionUid }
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

    const response = await this.portal.invokeMethod(token, stateUid, 'exitState', params, undefined, { collectionUid });

    await this.sdk.invalidateCache(stateUid);

    return {
      factUids: response.data?.createdFacts ?? [],
    };
  }

  // ============================================================
  // Causal links (archivist #705)
  //
  // `relateCause` / `unrelateCause` and `getCauses` are individual methods
  // of STATE (790123); Occurrence (193671) is a subtype of State, so they
  // work on occurrences too. `getEffects` is on Occurrence only:
  // `occurrences.getEffects`.
  // ============================================================

  /**
   * A state's (or occurrence's) intended deadline: its 4871 period (never
   * the 4872 actual extent), the period's 1281 due point, and that point's
   * 5025 value. Each is empty when there is no deadline.
   */
  async getDeadline(stateUid: number): Promise<Deadline> {
    const response = await this.portal.invokeMethod(this.userToken, stateUid, 'getDeadline', {});
    return {
      periods: returnedEntitiesOf(response.data, 'periods'),
      duePoints: returnedEntitiesOf(response.data, 'duePoints'),
      dueValues: returnedEntitiesOf(response.data, 'dueValues'),
    };
  }

  /**
   * Move a state's (or occurrence's) begin to `atMs`: its period's
   * beginning point is replaced. A state with no period begin is left as it
   * is (the method's guard): then `pointUid` is undefined.
   *
   * @returns The created fact UID(s), and the new begin point's UID
   */
  async reanchorBegin(stateUid: number, atMs: number): Promise<ReanchorResult> {
    return this.reanchor(stateUid, 'reanchorBegin', atMs);
  }

  /**
   * Move a state's (or occurrence's) end to `atMs`: its period's end point
   * is replaced. A state with no period end is left as it is: then
   * `pointUid` is undefined.
   *
   * @returns The created fact UID(s), and the new end point's UID
   */
  async reanchorEnd(stateUid: number, atMs: number): Promise<ReanchorResult> {
    return this.reanchor(stateUid, 'reanchorEnd', atMs);
  }

  /**
   * Move a point-anchored state or occurrence (4800) to `atMs`. One without
   * a point in time is left as it is: then `pointUid` is undefined.
   *
   * @returns The created fact UID(s), and the new point's UID
   */
  async reanchorPoint(stateUid: number, atMs: number): Promise<ReanchorResult> {
    return this.reanchor(stateUid, 'reanchorPoint', atMs);
  }

  private async reanchor(stateUid: number, methodName: string, atMs: number): Promise<ReanchorResult> {
    const result = await this.invokeWrite(stateUid, methodName, { atMs });
    return { factUids: result?.createdFacts ?? [], pointUid: returnedUidOf(result, 'point') };
  }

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

    const response = await this.portal.invokeMethod(token, effectUid, 'relateCause', params, undefined, { collectionUid });

    await this.sdk.invalidateCache(effectUid);
    await this.sdk.invalidateCache(causeUid);

    return {
      factUids: response.data?.createdFacts ?? [],
    };
  }

  /**
   * Remove that a state or occurrence was caused by `causeUid`
   *
   * Removes the `cause > =1922 > effect` fact (exactly 1922; cause of begin
   * 4671 and cause of end 4672 stay, see `occurrences.removeCauseBeginOf` /
   * `removeCauseEndOf`). Inverse of `relateCause`.
   *
   * @param effectUid - UID of the state or occurrence that was caused
   * @param causeUid - UID of the cause to unlink
   * @returns The causal facts removed; empty when causeUid wasn't its cause
   */
  async unrelateCause(effectUid: number, causeUid: number): Promise<RemoveResult> {
    return this.invokeRemove(effectUid, 'unrelateCause', { causeUid }, causeUid);
  }


  /**
   * Get causes of this state or occurrence (forward 1922).
   *
   * Works for both State and Occurrence UIDs: the method is on State, and
   * Occurrence is a subtype of State.
   *
   * @param uid - State or Occurrence UID
   * @returns Array of cause entities (states or occurrences)
   */
  async getCauses(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, uid, 'getCauses', {});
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
