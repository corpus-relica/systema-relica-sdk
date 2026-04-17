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

import { EntityData, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { addAspect as addAspectFn, AspectOperationsContext } from '../shared/aspects';
import { extractResolvedEntities } from '../../utils/resolved-mapper';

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
}
