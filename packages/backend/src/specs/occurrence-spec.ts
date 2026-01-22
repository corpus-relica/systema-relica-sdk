/**
 * Occurrence Specification
 *
 * Defines the Pull API spec for the OCCURRENCE quintessential type.
 * Occurrences are happenings, processes, and activities.
 *
 * Note: EVENT is a specific subtype of OCCURRENCE with its own EVENT_SPEC.
 *
 * Quintessential Type: OCCURRENCE (UID 193671)
 */

import {
  EntitySpec,
  IS_CLASSIFIED_AS,
  OCCURRENCE_DURING_PERIOD,
} from '@corpus-relica/sdk-protocol';

/**
 * General spec for occurrence entities
 *
 * More general than EVENT_SPEC - suitable for any occurrence subtype.
 * Includes period for temporal context.
 *
 * Usage:
 * ```typescript
 * const occurrence = await sdk.get(occurrenceUid, OCCURRENCE_SPEC);
 * const occurrence = await sdk.getOccurrence(occurrenceUid); // Uses OCCURRENCE_SPEC by default
 * ```
 *
 * Graph structure:
 * occurrence --[1225: IS_CLASSIFIED_AS]--> occurrenceKind
 * occurrence --[4231: OCCURRENCE_DURING_PERIOD]--> period
 */
export const OCCURRENCE_SPEC: EntitySpec = {
  _type: [IS_CLASSIFIED_AS], // occurrence kind UID added at runtime
  name: { _field: 'lh_object_name' },
  description: { _field: 'full_definition' },
  period: {
    _via: OCCURRENCE_DURING_PERIOD,
    name: { _field: 'rh_object_name' },
  },
};
