/**
 * Event/Occurrence Pull Spec
 *
 * Defines the complete data model structure for events/occurrences.
 * Used by both frontend (Pull) and backend (Scaffold/Persist).
 */

import {
  IS_CLASSIFIED_AS,
  OCCURRENCE_DURING_PERIOD,
  HAS_ON_SCALE_AS_VALUE,
  INVOLVEMENT_AS_PARTICIPANT,
} from '@corpus-relica/sdk-protocol';

export const EVENT_SPEC = {
  _type: [IS_CLASSIFIED_AS, 1000000022], // meeting
  name: { _field: "lh_object_name" },
  period: {
    _via: OCCURRENCE_DURING_PERIOD,
    _type: [IS_CLASSIFIED_AS, 2064], // period
    name: { _field: "rh_object_name" },
    start_point: {
      _via: 1384,
      _type: [IS_CLASSIFIED_AS, 550023], // point in time
      name: { _field: "rh_object_name" },
      value: {
        _via: HAS_ON_SCALE_AS_VALUE,
        _field: "rh_object_name",
        _type: [1726, 1000000023],
      },
      precision: { _via: HAS_ON_SCALE_AS_VALUE, _field: "uom_name" },
    },
    end_point: {
      _via: 1281,
      _type: [IS_CLASSIFIED_AS, 550023],
      name: { _field: "rh_object_name" },
      value: {
        _via: HAS_ON_SCALE_AS_VALUE,
        _field: "rh_object_name",
        _type: [1726, 1000000023],
      },
      precision: { _via: HAS_ON_SCALE_AS_VALUE, _field: "uom_name" },
    },
  },
  participants: {
    _via: INVOLVEMENT_AS_PARTICIPANT,
    _type: [IS_CLASSIFIED_AS, 990010],
    _array: true,
    name: { _field: "rh_object_name" },
  },
  information: {
    _via: 5586,
    _array: true,
    content: { _field: "rh_object_name" },
    definition: {
      _via: 1726, // "is defined as"
      value: { _field: "full_definition" },
    },
  },
} as const;

/**
 * Additional relation type UIDs used in event operations
 * (relations not yet consolidated into protocol package)
 */
export const EVENT_RELATIONS = {
  HAS_START_POINT: 1384,
  HAS_END_POINT: 1281,
  HAS_INFORMATION_ASPECT: 5586,
  IS_DEFINED_AS: 1726,
} as const;

/**
 * Entity type UIDs used in event model
 */
export const EVENT_TYPES = {
  MEETING: 1000000022,
  PERIOD: 2064,
  POINT_IN_TIME: 550023,
  TIMESTAMP: 1000000023,
  PERSON: 990010,
} as const;
