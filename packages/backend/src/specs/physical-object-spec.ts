/**
 * Physical Object Specification
 *
 * Defines the data shape for physical object instances including
 * intrinsic properties (name, description) and spatial aspects
 * (position, dimensions).
 */

import { HAS_ON_SCALE_AS_VALUE, CONNECTED_TO, IS_CONTAINED_BY, IS_LOCATED_IN, IS_PART_OF, HAS_AS_ASPECT, IS_IN_STATE } from '@corpus-relica/sdk-protocol';

export const PHYSICAL_OBJECT_SPEC = {
  name: { _field: 'lh_object_name' },
  description: { _field: 'partial_definition' },
  connections: {
    _via: CONNECTED_TO,
    _array: true,
    uid: { _field: "rh_object_uid" },
    name: {
      _field: "rh_object_name"
    }
  },
  connected: {
    _via: CONNECTED_TO,
    _array: true,
    _reverse: true,
    uid: { _field: "lh_object_uid" },
    name: {
      _field: "lh_object_name"
    }
  },
  // Items contained inside this container (container perspective)
  contained: {
    _via: IS_CONTAINED_BY, // 4692 - "is contained by" relation (reversed)
    _array: true,
    _reverse: true, // Container perspective: items contained BY this
    uid: { _field: "lh_object_uid" },
    name: {
      _field: "lh_object_name"
    }
  },
  // Containers that hold this item (item perspective)
  containers: {
    _via: IS_CONTAINED_BY, // 4692 - "is contained by" relation
    _array: true,
    uid: { _field: "rh_object_uid" },
    name: {
      _field: "rh_object_name"
    }
  },
  // Parts that make up this whole (inbound - reverse direction)
  parts: {
    _via: IS_PART_OF, // 1190 - "is part of" relation (reversed)
    _array: true,
    _reverse: true, // Whole perspective: parts that make up this whole
    uid: { _field: "lh_object_uid" },
    name: {
      _field: "lh_object_name"
    }
  },
  // The whole that this is a part of (outbound - forward direction)
  whole: {
    _via: IS_PART_OF, // 1190 - "is part of" relation
    uid: { _field: "rh_object_uid" },
    name: {
      _field: "rh_object_name"
    }
  },
  // Where this entity is located (outbound direction)
  location: {
    _via: IS_LOCATED_IN, // 5138 - "is located in" relation
    _array: true,
    uid: { _field: "rh_object_uid" },
    name: {
      _field: "rh_object_name"
    }
  },
  // Things located IN this entity (inbound direction)
  located: {
    _via: IS_LOCATED_IN, // 5138 - "is located in" relation (reversed)
    _array: true,
    _reverse: true, // Location perspective: things located IN this
    uid: { _field: "lh_object_uid" },
    name: {
      _field: "lh_object_name"
    }
  },
  position: {
    _via: 4731, // "has position" relation
    _nested: {
      x: { _via: 5558, _field: 'rh_object_name' },
      y: { _via: 5559, _field: 'rh_object_name' },
      z: { _via: 5560, _field: 'rh_object_name' },
    },
  },
  dimensions: {
    _via: HAS_ON_SCALE_AS_VALUE, // "has dimensions" relation
    _nested: {
      width: {
        _via: 5394,
        _nested: {
          value: { _field: 'rh_object_name' },
          uom: { _via: 1726, _field: 'lh_object_name' },
        },
      },
      depth: {
        _via: 5395,
        _nested: {
          value: { _field: 'rh_object_name' },
          uom: { _via: 1726, _field: 'lh_object_name' },
        },
      },
      height: {
        _via: 5396,
        _nested: {
          value: { _field: 'rh_object_name' },
          uom: { _via: 1726, _field: 'lh_object_name' },
        },
      },
    },
  },
  aspects: {
    _via: HAS_AS_ASPECT, // 1727 - "has as aspect" relation
    _array: true,
    aspectKind: { _field: 'rh_object_name' },
    value: {
      _via: HAS_ON_SCALE_AS_VALUE, // 5025 - quantitative value relation
      _field: 'rh_object_name'
    },
    uom: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: 'uom_name'
    }
  },
  states: {
    _via: IS_IN_STATE, // 5448 - "is in state" relation (reversed to get states OF this entity)
    _array: true,
    _reverse: true, // Entity perspective: states OF this entity
    name: { _field: 'lh_object_name' },
    aspects: {
      _via: HAS_AS_ASPECT, // 1727 - aspects captured in the state
      _array: true,
      aspectKind: { _field: 'rh_object_name' }
    }
  },
} as const;
