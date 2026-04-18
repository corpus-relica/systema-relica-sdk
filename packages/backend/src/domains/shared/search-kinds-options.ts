/**
 * Shared kind-discovery types used across quintessential domains.
 *
 * Centralized here so new domains (state, occurrence, role, relation)
 * import the same definitions that aspects and physical-objects use,
 * avoiding drift across per-domain copies.
 */

/**
 * Search mode for kind queries.
 */
export type SearchMode = 'contains' | 'prefix' | 'fuzzy';

/**
 * Search options for searchKinds.
 */
export interface SearchKindsOptions {
  mode?: SearchMode;
}
