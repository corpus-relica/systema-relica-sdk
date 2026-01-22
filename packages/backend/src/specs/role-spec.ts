/**
 * Role Specification
 *
 * Defines the Pull API spec for role entities.
 * Roles represent participation types in relationships (e.g., "author", "owner", "participant").
 *
 * Quintessential Type: ROLE (UID 160170)
 */

import { EntitySpec, IS_CLASSIFIED_AS } from '@corpus-relica/sdk-protocol';

/**
 * Minimal spec for role entities
 *
 * Usage:
 * ```typescript
 * const role = await sdk.get(roleUid, ROLE_SPEC);
 * const role = await sdk.getRole(roleUid); // Uses ROLE_SPEC by default
 * ```
 */
export const ROLE_SPEC: EntitySpec = {
  _type: [IS_CLASSIFIED_AS], // role kind UID added at runtime
  name: { _field: 'lh_object_name' },
  description: { _field: 'full_definition' },
};
