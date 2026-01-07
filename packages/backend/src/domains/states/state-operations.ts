/**
 * States Domain Operations
 *
 * Provides domain-specific methods for State operations.
 * States represent states of being for entities.
 */

import {
  EntityData,
  EntitySpec,
  QuintessentialTypes,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';

/**
 * Default spec for state queries
 */
export const STATE_DEFAULT_SPEC = {
  name: { _field: 'lh_object_name' },
};

/**
 * State domain operation class
 *
 * Handles operations on States (quintessential type 790123):
 * states of being for entities.
 */
export class StateOperations extends DomainOperations {
  // TODO: Implement state-specific methods
  // - getState(uid, spec?)
  // - createState(name)
  // - succeedState(oldStateUid, newStateUid)
  // - addAspectToState(stateUid, aspectUid)
  // - etc.
}
