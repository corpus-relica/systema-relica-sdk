import {
  IS_CLASSIFIED_AS,
  HAS_AS_ASPECT,
  HAS_ON_SCALE_AS_VALUE,
} from '@corpus-relica/sdk-protocol';

export const TABLE_SPEC = {
  _type: [IS_CLASSIFIED_AS, 1000000143],
  name: { _field: "lh_object_name" },
  pos: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, 5718],
    disp: {
      _via: 1777,
      _type: [IS_CLASSIFIED_AS, 553729],
      value: {
        _via: HAS_ON_SCALE_AS_VALUE,
        _field: "rh_object_name",
        _type: [IS_CLASSIFIED_AS, 928370],
      }
    }
  },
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
