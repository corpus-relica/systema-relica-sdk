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
}
