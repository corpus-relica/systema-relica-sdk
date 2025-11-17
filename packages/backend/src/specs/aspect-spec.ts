/**
 * Aspect Specifications
 *
 * Defines specs for creating aspects using the OSM (Object Semantic Mapping) pattern.
 * Aspects can be quantified (measurable values) or qualified (categorical qualities).
 */

import { EntitySpec } from '@corpus-relica/sdk-protocol';

/**
 * Spec for quantified aspects (measurable values with optional units)
 *
 * Examples: width, height, displacement, temperature, count
 *
 * Usage:
 * - Aspect kind UID provided at runtime via _type enrichment
 * - Unit UID provided at runtime in value._type (if applicable)
 * - Value magnitude stored in value field
 *
 * Graph structure:
 * aspect --[1225: IS_CLASSIFIED_AS]--> aspectKind
 * aspect --[5025: HAS_ON_SCALE_AS_VALUE]--> valueEntity
 * valueEntity --[1726: IS_A_QUALIFICATION_OF]--> scalar type (if unit provided)
 * valueEntity.uom_name = unit name (if unit provided)
 * valueEntity.uom_uid = unit UID (if unit provided)
 * valueEntity.rh_object_name = magnitude
 */
export const QUANTIFIED_ASPECT_SPEC: EntitySpec = {
  _type: [1225], // IS_CLASSIFIED_AS - aspect kind UID added at runtime
  name: { _field: 'lh_object_name' },
  value: {
    _via: 5025, // HAS_ON_SCALE_AS_VALUE
    name:{
      _field: 'rh_object_name', // Magnitude field
    },
    _type: [1726], // IS_A_QUALIFICATION_OF - unit UID added at runtime (if unit provided)
    uom_name: {_field: 'uom_name'},
    uom_uid: {_field: 'uom_uid'}
  },
};

// {
//     "spec": {
//         "_type": [
//             1225,
//             553729
//         ],
//         "name": {
//             "_field": "lh_object_name"
//         },
//         "value": {
//             "_via": 5025,
//             "_type": [
//                 1225,
//                 928370
//             ],
//             "name": {
//                 "_field": "rh_object_name"
//             },
//             "uom_name": {
//                 "_field": "uom_name"
//             },
//             "uom_uid": {
//                 "_field": "uom_uid"
//             }
//         }
//     },
//     "payload": {
//         "_uid": 1,
//         "name": "aspect-553729",
//         "value": {
//             "_uid": 2,
//             "name": "9,0.5,-5",
//             "uom_uid": "570399",
//             "uom_name": "cm"
//         }
//     }
// }

// {
//     "spec": {
//         "_type": [
//             1225,
//             553729
//         ],
//         "name": {
//             "_field": "lh_object_name"
//         },
//         "value": {
//             "_via": 5025,
//             "name": {
//                 "_field": "rh_object_name"
//             },
//             "uom_name": {
//                 "_field": "uom_name"
//             },
//             "uom_uid": {
//                 "_field": "uom_uid"
//             }
//         }
//     },
//     "payload": {
//         "_uid": 1,
//         "name": "aspect-553729",
//         "value": {
//             "_uid": 2,
//             "name": "9,0.5,-5"
//         }
//     }
// }

/**
 * Spec for qualified aspects (categorical qualities)
 *
 * Examples: color, material, texture, state of matter
 *
 * Usage:
 * - Aspect kind UID provided at runtime via _type enrichment
 * - Qualification UID provided in payload
 *
 * Graph structure:
 * aspect --[1225: IS_CLASSIFIED_AS]--> aspectKind
 * aspect --[5020: IS_QUALIFIED_AS]--> qualification
 * qualification --[1726: IS_A_QUALIFICATION_OF]--> qualificationType (if applicable)
 */
export const QUALIFIED_ASPECT_SPEC: EntitySpec = {
  _type: [1225], // IS_CLASSIFIED_AS - aspect kind UID added at runtime
  name: { _field: 'lh_object_name' },
  qualification: {
    _via: 5020, // IS_QUALIFIED_AS (verified UID)
    _field: 'rh_object_name', // Qualification name
    _type: [1726], // IS_A_QUALIFICATION_OF - unit UID added at runtime (if unit provided)
  },
};

/**
 * Relation UIDs used in aspect specs
 */
export const ASPECT_RELATIONS = {
  IS_CLASSIFIED_AS: 1225,
  IS_A_QUALIFICATION_OF: 1726,
  HAS_ON_SCALE_AS_VALUE: 5025,
  IS_QUALIFIED_AS: 5020,
} as const;
