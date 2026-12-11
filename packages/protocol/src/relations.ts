/**
 * Gellish Relation Type UIDs
 *
 * These constants define the semantic relationships between entities in the Relica platform.
 * All relations are organized by domain and include comprehensive documentation explaining their usage.
 *
 * Each constant uses TypeScript's `as const` assertion for type safety and readonly guarantees.
 */

// ============================================================================
// FOUNDATION RELATIONS
// ============================================================================

/**
 * IS_CLASSIFIED_AS (1225)
 *
 * Establishes that an individual entity is an instance of a kind/class.
 *
 * @example
 * "my-office-table" IS_CLASSIFIED_AS "Table" (kind)
 * "project-alpha" IS_CLASSIFIED_AS "Software Project" (kind)
 */
export const IS_CLASSIFIED_AS = '1225' as const;

/**
 * IS_SPECIALIZATION_OF (1146)
 *
 * Defines subtype/supertype relationships in the ontology hierarchy.
 * Used to build taxonomies where one kind is a more specific version of another.
 *
 * @example
 * "Office Furniture" IS_SPECIALIZATION_OF "Furniture"
 * "Software Engineer" IS_SPECIALIZATION_OF "Engineer"
 */
export const IS_SPECIALIZATION_OF = '1146' as const;

/**
 * IS_CHANGED_INTO (1199)
 *
 * Represents transformation or conversion from one entity to another.
 * Captures state changes, conversions, or evolutionary relationships.
 *
 * **Temporocausal usage:** Anchors state succession in the temporocausal model —
 * predecessor state → successor state forms the backbone of the timeline
 * (see `HAS_AS_CAUSE_OF_BEGIN` / `HAS_AS_CAUSE_OF_END` for the associated
 * causal links).
 *
 * @example
 * "draft-document" IS_CHANGED_INTO "final-document"
 * "candidate" IS_CHANGED_INTO "employee"
 * "pump-state-running" IS_CHANGED_INTO "pump-state-stopped"
 */
export const IS_CHANGED_INTO = '1199' as const;

// ============================================================================
// PHYSICAL OBJECT RELATIONS
// ============================================================================

/**
 * IS_PART_OF (1190)
 *
 * Defines composition/assembly relationships where one physical object is a
 * structural component of another. Represents the part-whole relationship.
 *
 * **Semantic distinction:**
 * - IS_PART_OF: Structural component (e.g., wheel is part of car)
 * - IS_CONTAINED_IN: Spatial containment (e.g., book is contained in box)
 * - IS_LOCATED_IN: Location reference (e.g., desk is located in office)
 *
 * @example
 * "wheel-1" IS_PART_OF "car-123"
 * "CPU" IS_PART_OF "computer"
 */
export const IS_PART_OF = '1190' as const;

/**
 * IS_LOCATED_IN (5138)
 *
 * Specifies the location or spatial context of a physical object.
 * Represents "where" something is without implying containment or structural relationship.
 *
 * @example
 * "desk-42" IS_LOCATED_IN "office-101"
 * "server-rack" IS_LOCATED_IN "data-center-A"
 */
export const IS_LOCATED_IN = '5138' as const;

/**
 * IS_CONTAINED_BY (4692)
 *
 * Indicates physical containment where one object is enclosed by another.
 * Implies a containment volume but not necessarily a structural part-whole relationship.
 *
 * Official Gellish term: "is contained by" (synonym of "containment of an individual physical object")
 *
 * @example
 * "document-bundle" IS_CONTAINED_BY "filing-cabinet"
 * "sample-A" IS_CONTAINED_BY "test-tube-5"
 */
export const IS_CONTAINED_BY = '4692' as const;

/**
 * CONNECTED_TO (1487)
 *
 * Represents a physical connection between two objects.
 * Used for systems where objects are linked, attached, or physically joined.
 *
 * @example
 * "pipe-A" CONNECTED_TO "pipe-B"
 * "cable-1" CONNECTED_TO "router-main"
 */
export const CONNECTED_TO = '1487' as const;

/**
 * HAS_AS_ASPECT (1727)
 *
 * Associates an entity with its aspects (properties, qualities, characteristics).
 * Used to relate physical objects to their measurable or qualitative attributes.
 *
 * @example
 * "table-1" HAS_AS_ASPECT "width-measurement"
 * "room-42" HAS_AS_ASPECT "temperature-reading"
 */
export const HAS_AS_ASPECT = '1727' as const;

// ============================================================================
// ASPECT RELATIONS
// ============================================================================

/**
 * HAS_ON_SCALE_AS_VALUE (5025)
 *
 * Associates an aspect with its quantitative value on a measurement scale.
 * Used for numerical properties that have units of measure.
 *
 * **Note:** This relation typically includes metadata:
 * - uom_uid: Unit of measure UID
 * - uom_name: Unit of measure name (e.g., "meters", "kilograms")
 *
 * @example
 * "width-aspect" HAS_ON_SCALE_AS_VALUE "2.5" (with uom: meters)
 * "temperature-reading" HAS_ON_SCALE_AS_VALUE "23" (with uom: celsius)
 */
export const HAS_ON_SCALE_AS_VALUE = '5025' as const;

/**
 * IS_QUALIFIED_AS (5020)
 *
 * Associates an aspect with its qualitative value or classification.
 * Used for non-numerical properties and categorical attributes.
 *
 * @example
 * "color-aspect" IS_QUALIFIED_AS "blue"
 * "priority-aspect" IS_QUALIFIED_AS "high"
 */
export const IS_QUALIFIED_AS = '5020' as const;

// ============================================================================
// OCCURRENCE RELATIONS
// ============================================================================

/**
 * INVOLVEMENT_AS_PARTICIPANT (5644)
 *
 * Links an entity to an occurrence (event/process) in which it participates.
 * Represents the "who" or "what" is involved in an event.
 *
 * @example
 * "user-123" INVOLVEMENT_AS_PARTICIPANT "meeting-456"
 * "engineer-A" INVOLVEMENT_AS_PARTICIPANT "project-release"
 */
export const INVOLVEMENT_AS_PARTICIPANT = '5644' as const;

/**
 * OCCURRENCE_DURING_PERIOD (4872)
 *
 * Associates an occurrence with its temporal period.
 * Defines when an event or process takes place.
 *
 * **Hierarchy:** Specialization of `LOCATION_IN_TIME` (4800). Use this relation
 * when the temporal anchor is a bounded period; use `LOCATION_IN_TIME` as the
 * umbrella when the temporal shape isn't yet known.
 *
 * @example
 * "sprint-3" OCCURRENCE_DURING_PERIOD "q1-2026"
 * "maintenance-event" OCCURRENCE_DURING_PERIOD "weekend-schedule"
 */
export const OCCURRENCE_DURING_PERIOD = '4872' as const;

/**
 * LOCATION_IN_TIME (4800)
 *
 * Umbrella relation for temporal anchoring of an occurrence. Parent of
 * `OCCURRENCE_DURING_PERIOD` (4872, bounded period) and the point-in-time
 * relation (1785). Consumers generally pick the more specific specialization;
 * this constant exists for methods that query across the whole family.
 *
 * @example
 * // Temporocausal reads traverse this umbrella to collect both period and
 * // point-in-time anchors for a given occurrence.
 */
export const LOCATION_IN_TIME = '4800' as const;

/**
 * HAS_AS_START_POINT (1384)
 *
 * Associates a period with its starting time point. Paired with
 * `HAS_AS_END_POINT` to delimit the bounds of a period referenced via
 * `OCCURRENCE_DURING_PERIOD`.
 *
 * @example
 * "q1-2026" HAS_AS_START_POINT "2026-01-01T00:00:00Z"
 */
export const HAS_AS_START_POINT = '1384' as const;

/**
 * HAS_AS_END_POINT (1281)
 *
 * Associates a period with its ending time point. Paired with
 * `HAS_AS_START_POINT` to delimit the bounds of a period referenced via
 * `OCCURRENCE_DURING_PERIOD`.
 *
 * @example
 * "q1-2026" HAS_AS_END_POINT "2026-03-31T23:59:59Z"
 */
export const HAS_AS_END_POINT = '1281' as const;

// ============================================================================
// INVOLVEMENT RELATIONS
// ============================================================================

/**
 * IS_INVOLVED_IN (4767)
 *
 * Umbrella relation for entity involvement in an occurrence. Parent of
 * `INVOLVEMENT_AS_PARTICIPANT` (5644) and the other role-specific involvement
 * kinds. Prefer the more specific specialization when the role is known; use
 * this umbrella for reads that span the whole family.
 *
 * @example
 * // Temporocausal reads gather all involvement kinds under one call.
 */
export const IS_INVOLVED_IN = '4767' as const;

// ============================================================================
// CAUSAL RELATIONS
// ============================================================================

/**
 * HAS_AS_CAUSE (1922)
 *
 * Generic causal link between two occurrences or states. Use when the causal
 * granularity (cause-of-begin vs. cause-of-end) isn't relevant or isn't yet
 * known.
 *
 * @example
 * "pressure-spike" HAS_AS_CAUSE "pump-failure"
 */
export const HAS_AS_CAUSE = '1922' as const;

/**
 * HAS_AS_CAUSE_OF_BEGIN (4671)
 *
 * Transition-specific causal link: names the cause that initiated the
 * beginning of an occurrence or state. Paired with `HAS_AS_CAUSE_OF_END` in
 * the state-based temporocausal model (archivist PRs #692/#704).
 *
 * @example
 * "state-running" HAS_AS_CAUSE_OF_BEGIN "start-event"
 */
export const HAS_AS_CAUSE_OF_BEGIN = '4671' as const;

/**
 * HAS_AS_CAUSE_OF_END (4672)
 *
 * Transition-specific causal link: names the cause that terminated an
 * occurrence or state. Paired with `HAS_AS_CAUSE_OF_BEGIN` in the state-based
 * temporocausal model (archivist PRs #692/#704).
 *
 * @example
 * "state-running" HAS_AS_CAUSE_OF_END "stop-event"
 */
export const HAS_AS_CAUSE_OF_END = '4672' as const;

// ============================================================================
// STATE RELATIONS
// ============================================================================

/**
 * IS_IN_STATE (5448)
 *
 * Indicates the current state of an entity.
 * Used to track status, conditions, or phases of entities.
 *
 * @example
 * "task-789" IS_IN_STATE "in-progress"
 * "document-v2" IS_IN_STATE "approved"
 */
export const IS_IN_STATE = '5448' as const;

// ============================================================================
// INTRINSIC PROPERTY RELATIONS
// ============================================================================

/**
 * HAS_AS_NAME (5526)
 *
 * Associates an entity with its name.
 *
 * **Note:** While technically a relation in Gellish, name behaves as an
 * intrinsic property in the Relica SDK. This relation is used internally
 * by the backend SDK for entity naming operations.
 *
 * @example
 * "entity-123" HAS_AS_NAME "Project Alpha"
 * "user-456" HAS_AS_NAME "Jane Smith"
 */
export const HAS_AS_NAME = '5526' as const;

/**
 * HAS_AS_DESCRIPTION (5191)
 *
 * Associates an entity with its description or explanatory text.
 *
 * **Note:** While technically a relation in Gellish, description behaves as an
 * intrinsic property in the Relica SDK. This relation is used internally
 * by the backend SDK for entity description operations.
 *
 * @example
 * "project-789" HAS_AS_DESCRIPTION "Q1 infrastructure modernization initiative"
 * "meeting-101" HAS_AS_DESCRIPTION "Weekly team sync and planning session"
 */
export const HAS_AS_DESCRIPTION = '5191' as const;

// ============================================================================
// INFORMATION RELATIONS
// ============================================================================

/**
 * IS_QUALIFICATION_OF (1726)
 *
 * Makes a value of a kind. A piece of information is a value of an
 * information kind, with its text in the fact's definition columns
 * (systema-relica#1121).
 *
 * @example
 * "Kitchen leak note" IS_QUALIFICATION_OF "note"
 */
export const IS_QUALIFICATION_OF = '1726' as const;

/**
 * INFORMATION_ABOUT (1273)
 *
 * The cone of ways a piece of information is about an individual thing.
 * Written subject first: `subject > 1273-cone > information`. Its subtypes
 * include IS_DESCRIBED_IN (5046) and, under that, "is depicted in".
 */
export const INFORMATION_ABOUT = '1273' as const;

/**
 * IS_DESCRIBED_IN (5046)
 *
 * The default way a piece of information is about something, subject first.
 *
 * @example
 * "kitchen faucet" IS_DESCRIBED_IN "Kitchen leak note"
 */
export const IS_DESCRIBED_IN = '5046' as const;

/**
 * IS_PRESENTER_OF (4996)
 *
 * A carrier (an individual physical object) presents a piece of
 * information. Written carrier first.
 *
 * @example
 * "whiteboard-3" IS_PRESENTER_OF "Kitchen leak note"
 */
export const IS_PRESENTER_OF = '4996' as const;

/**
 * CAN_PLAY_A_ROLE_AS_A (5343)
 *
 * A kind can by definition play a role: the Gellish 2020 grant, with its
 * subtypes 5817, 5847 and 5849. Relica writes it player kind first ("can by
 * definition possibly play a role as a"); the library stores its own role
 * first, with the inverse phrase "is by definition a role of a". So a
 * reader looks both ways and tells the role from the phrase.
 *
 * @example
 * "material" CAN_PLAY_A_ROLE_AS_A "reference location"
 */
export const CAN_PLAY_A_ROLE_AS_A = '5343' as const;

/**
 * @deprecated 4714 is the Gellish 2012 grant; on the 2020 library it is only
 * 5343's ancestor and nothing writes it. Use CAN_PLAY_A_ROLE_AS_A (5343).
 */
export const CAN_HAVE_A_ROLE_AS_A = '4714' as const;
