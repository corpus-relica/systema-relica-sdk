export const BLOCK_SPEC = {
  _type: [1225, 1000000142],
  name: { _field: "lh_object_name" },

  // Changed from singular 'state' to plural 'states' array
  states: {
    _via: 5448, // "is in state" relation
    _array: true, // Fetch ALL state relations (no filtering)
    _type: [1225, 790123], // state kind

    // Metadata from classification relation (state instance → state kind)
    // Uses standard _field directive (no special syntax needed)
    effective_from: { _field: "effective_from" },
    latest_update: { _field: "latest_update" },
    created_at: { _field: "created_at" },
    updated_at: { _field: "updated_at" },

    // State succession tracking
    successor: {
      _via: 1199, // "is changed into" relation
      _type: [1225, 790123], // points to another state
      // Minimal successor data (just UID, can expand later)
    },

    // State aspects
    displacement: {
      _via: 1727, // "has as aspect"
      _type: [1225, 553729], // displacement in 3D
      value: {
        _via: 5025, // "has on scale a value equal to"
        _field: "rh_object_name",
        _type: [1225, 928370], // ordered triple of numbers
      },
    },
  },

  // Intrinsic dimensions (unchanged)
  width: {
    _via: 1727,
    _type: [1225, 550464],
    value: {
      _via: 5025,
      _field: "rh_object_name",
      _type: [1726, 920245],
    }
  },
  depth: {
    _via: 1727,
    _type: [1225, 550095],
    value: {
      _via: 5025,
      _field: "rh_object_name",
      _type: [1726, 920245],
    }
  },
  height: {
    _via: 1727,
    _type: [1225, 550126],
    value: {
      _via: 5025,
      _field: "rh_object_name",
      _type: [1726, 920245],
    }
  },
} as const;
