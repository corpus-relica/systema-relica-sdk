/**
 * Relation Specification
 *
 * Defines the Pull API spec for relation entities.
 * Relations are connection types between entities (e.g., "is part of", "is located in").
 *
 * Quintessential Type: RELATION (UID 2850)
 */

import { EntitySpec, IS_CLASSIFIED_AS } from '@corpus-relica/sdk-protocol';

/**
 * Minimal spec for relation entities
 *
 * Usage:
 * ```typescript
 * const relation = await sdk.get(relationUid, RELATION_SPEC);
 * const relation = await sdk.getRelation(relationUid); // Uses RELATION_SPEC by default
 * ```
 *
 * Future enhancements may include:
 * - Inverse relations (bidirectional mapping)
 * - Synonyms and alternate names
 * - Domain and range constraints
 */
export const RELATION_SPEC: EntitySpec = {
  _type: [IS_CLASSIFIED_AS], // relation kind UID added at runtime
  name: { _field: 'lh_object_name' },
  description: { _field: 'full_definition' },
};
