/**
 * Facts Domain Operations
 *
 * Provides domain-specific methods for direct Fact manipulation.
 * Advanced operations for power users working directly with facts.
 */

import {
  Fact,
  FactBatchResult,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations, WriteResult } from '../base/domain-operations';
import type { Uid } from '@corpus-relica/sdk-protocol';

/**
 * Default spec for fact queries
 */
export const FACT_DEFAULT_SPEC = {
  // Facts are typically queried differently than entities
};

/**
 * Fact domain operation class
 *
 * Handles direct fact manipulation for advanced use cases.
 */
export class FactOperations extends DomainOperations {
  /**
   * Relate a thing to another by any relation: `uid > relationUid > targetUid`.
   *
   * The platform's `relateTo`, on either side of anything (730000). It
   * refuses the definition family (1146, 1225, 1726) and the name family,
   * which have their own methods (`sdk.definitions`), and a fact that
   * already exists (systema-relica#810).
   *
   * @throws MethodInvokeError (422) when refused; the reason is in its
   *   message and `refusals`
   */
  async relateTo(uid: Uid, relationUid: Uid, targetUid: Uid): Promise<WriteResult> {
    const result = await this.invokeWrite(uid, 'relateTo', { relationUid, targetUid }, [targetUid]);
    return { factUids: result.createdFacts ?? [] };
  }
}
