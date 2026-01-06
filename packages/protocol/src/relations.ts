/**
 * Gellish Relation Type UIDs
 *
 * These constants define semantic relationships in the Relica knowledge graph.
 * All UIDs correspond to relation types in the Gellish upper ontology.
 */

/**
 * Hierarchy & Classification Relations
 */
export const IS_SPECIALIZATION_OF = 1146;  // Kind-to-Kind subtype relation
export const IS_CLASSIFIED_AS = 1225;      // Individual-to-Kind classification

/**
 * Aspect Relations
 */
export const HAS_ASPECT = 1727;            // Individual possesses aspect
export const CONCEPTUAL_POSSESSION = 2069; // Kind defines possible aspects
export const IS_ASPECT_OF = 2850;          // Aspect belongs to entity
export const IS_QUANTIFIED_AS = 2044;      // Numerical quantification

/**
 * Role Relations
 */
export const REQUIRES_ROLE_1 = 4731;       // First role in relation
export const REQUIRES_ROLE_2 = 4733;       // Second role in relation
export const CAN_HAVE_ROLE_AS = 4714;      // Entity capable of playing role

/**
 * Occurrence Relations
 */
export const IS_INVOLVED_IN = 4767;        // Participation in occurrence
export const INVOLVEMENT_AS_PARTICIPANT = 5644; // Participant involvement relation

/**
 * State Relations
 */
export const IS_SUCCEEDED_BY = 1199;       // State succession (temporal sequence)

/**
 * General Relations
 */
export const IS_RELATED_TO = 5052;         // General hierarchical relation
export const HAS_QUALIFICATION = 4703;     // Qualification relationship

/**
 * Generic Association
 * Used for various entity-to-entity associations including:
 * - Person-to-Organization
 * - Entity-to-State
 */
export const ASSOCIATES_WITH = 5448;
