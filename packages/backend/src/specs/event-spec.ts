/**
 * Event/Occurrence Pull Spec
 *
 * Defines the complete data model structure for events/occurrences.
 * Used by both frontend (Pull) and backend (Scaffold/Persist).
 */

export const EVENT_SPEC = {
  _type: [1225, 1000000022], // meeting
  name: { _field: "lh_object_name" },
  period: {
    _via: 4872,
    _type: [1225, 2064], // period
    name: { _field: "rh_object_name" },
    start_point: {
      _via: 1384,
      _type: [1225, 550023], // point in time
      name: { _field: "rh_object_name" },
      value: {
        _via: 5025,
        _field: "rh_object_name",
        _type: [1225, 1000000023],
      },
      precision: { _via: 5025, _field: "uom_name" },
    },
    end_point: {
      _via: 1281,
      _type: [1225, 550023],
      name: { _field: "rh_object_name" },
      value: {
        _via: 5025,
        _field: "rh_object_name",
        _type: [1225, 1000000023],
      },
      precision: { _via: 5025, _field: "uom_name" },
    },
  },
  participants: {
    _via: 5644,
    _type: [1225, 990010],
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
 * Relation type UIDs used in event operations
 */
export const EVENT_RELATIONS = {
  CLASSIFICATION: 1225,
  INVOLVEMENT_AS_PARTICIPANT: 5644,
  HAS_LOCATION_IN_TIME: 4872,
  HAS_START_POINT: 1384,
  HAS_END_POINT: 1281,
  HAS_VALUE: 5025,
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
