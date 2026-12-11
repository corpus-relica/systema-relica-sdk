/**
 * Quintessential Type System
 *
 * The five core categories from Gellish that categorize all entities.
 */

export const QuintessentialTypes = {
  /** Universal parent - all entities are classified under this */
  ANYTHING: '730000',

  /** Physical objects - tangible entities that can be located */
  PHYSICAL_OBJECT: '730044',

  /** Aspects - properties, qualities, characteristics */
  ASPECT: '790229',

  /** Roles - participation types in relationships */
  ROLE: '160170',

  /** Relations - the connections themselves */
  RELATION: '2850',

  /** Occurrences - events, processes, activities */
  OCCURRENCE: '193671',

  STATE: '790123',

  /** Information - documents, notes, datasets (⊂ ASPECT; own detected category since systema-relica#866) */
  INFORMATION: '970002',
} as const;

/**
 * Common relation types
 */
export const CommonRelations = {
  /** Entity is classified as a kind */
  IS_CLASSIFIED_AS: '1225',

  /** Kind is a specialization of another kind */
  IS_SPECIALIZATION_OF: '1146',

  /** Physical object is part of another object */
  IS_PART_OF: '1190',

  /** Location is the location of a thing */
  IS_THE_LOCATION_OF: '4668',

  /** Thing is located in a location */
  IS_LOCATED_IN: '5138',

  /** Occurrence involves an entity as participant */
  INVOLVEMENT_AS_PARTICIPANT: '5644',

  /** Occurrence happens during a time period */
  OCCURRENCE_DURING_PERIOD: '4872',

  /** Entity has an aspect */
  HAS_AS_ASPECT: '1727',

  /** Aspect has value on scale (includes uom_uid/uom_name metadata on relation) */
  HAS_ON_SCALE_AS_VALUE: '5025',

  /** Synonym relation (alternative name) */
  IS_A_SYNONYM_OF: '1981',

  /** Inverse synonym relation */
  IS_AN_INVERSE_SYNONYM_OF: '1986',
} as const;

export type QuintessentialTypeUID =
  (typeof QuintessentialTypes)[keyof typeof QuintessentialTypes];
export type CommonRelationUID =
  (typeof CommonRelations)[keyof typeof CommonRelations];
