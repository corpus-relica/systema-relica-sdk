import {
  IS_CLASSIFIED_AS,
  IS_IN_STATE,
  IS_CHANGED_INTO,
  HAS_AS_ASPECT,
  HAS_ON_SCALE_AS_VALUE,
} from '@corpus-relica/sdk-protocol';

export const BLOCK_SPEC = {
  _type: [IS_CLASSIFIED_AS, 1000000142],
  name: { _field: "lh_object_name" },

  // Changed from singular 'state' to plural 'states' array
  states: {
    _via: IS_IN_STATE, // "is in state" relation
    _array: true, // Fetch ALL state relations (no filtering)
    _type: [IS_CLASSIFIED_AS, 790123], // state kind

    // Metadata from classification relation (state instance → state kind)
    // Uses standard _field directive (no special syntax needed)
    effective_from: { _field: "effective_from" },
    latest_update: { _field: "latest_update" },
    created_at: { _field: "created_at" },
    updated_at: { _field: "updated_at" },

    // State succession tracking
    successor: {
      _via: IS_CHANGED_INTO, // "is changed into" relation
      _type: [IS_CLASSIFIED_AS, 790123], // points to another state
      // Minimal successor data (just UID, can expand later)
    },

    // State aspects
    displacement: {
      _via: HAS_AS_ASPECT, // "has as aspect"
      _type: [IS_CLASSIFIED_AS, 553729], // displacement in 3D
      value: {
        _via: HAS_ON_SCALE_AS_VALUE, // "has on scale a value equal to"
        _field: "rh_object_name",
        _type: [IS_CLASSIFIED_AS, 928370], // ordered triple of numbers
      },
    },
  },

  // Intrinsic dimensions (unchanged)
  width: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, 550464],
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: "rh_object_name",
      _type: [1726, 920245],
    }
  },
  depth: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, 550095],
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: "rh_object_name",
      _type: [1726, 920245],
    }
  },
  height: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, 550126],
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: "rh_object_name",
      _type: [1726, 920245],
    }
  },
} as const;
