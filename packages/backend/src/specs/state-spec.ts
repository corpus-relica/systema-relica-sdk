/**
 * State Specification
 *
 * Defines the Pull API spec for state entities.
 * States represent conditions or phases that entities can exist in (e.g., "active", "pending", "completed").
 *
 * Quintessential Type: STATE (UID 790123)
 */

import {
  EntitySpec,
  IS_CLASSIFIED_AS,
  HAS_AS_ASPECT,
} from '@corpus-relica/sdk-protocol';

/**
 * Spec for state entities with aspects and succession
 *
 * Usage:
 * ```typescript
 * const state = await sdk.get(stateUid, STATE_SPEC);
 * const state = await sdk.getState(stateUid); // Uses STATE_SPEC by default
 * ```
 *
 * Graph structure:
 * state --[1225: IS_CLASSIFIED_AS]--> stateKind
 * state --[1727: HAS_AS_ASPECT]--> aspect (properties of the state)
 * state --[1199: IS_CHANGED_INTO]--> nextState (state transitions)
 */
export const STATE_SPEC: EntitySpec = {
  _type: [IS_CLASSIFIED_AS], // state kind UID added at runtime
  name: { _field: 'lh_object_name' },
  description: { _field: 'full_definition' },
  aspects: {
    _via: HAS_AS_ASPECT,
    _array: true,
    name: { _field: 'rh_object_name' },
  },
  succession: {
    _via: 1199, // IS_CHANGED_INTO
    name: { _field: 'rh_object_name' },
  },
};

/**
 * Additional relation type UIDs used in state operations
 */
export const STATE_RELATIONS = {
  IS_CHANGED_INTO: 1199,
} as const;
