/**
 * Relation Direction Constants
 *
 * Provides autocomplete-friendly constants for relation traversal directions.
 * Use these constants instead of string literals for better type safety and IDE support.
 *
 * @example
 * ```typescript
 * import { RELATION_DIRECTIONS } from '@corpus-relica/sdk-protocol';
 *
 * // Use constants for type-safe direction specification
 * const connections = await sdk.getConnections(uid, {
 *   direction: RELATION_DIRECTIONS.INBOUND
 * });
 * ```
 */
export const RELATION_DIRECTIONS = {
  /** Follow relations from entity (default behavior) */
  OUTBOUND: 'outbound' as const,

  /** Follow relations to entity (reverse direction) */
  INBOUND: 'inbound' as const,

  /** Combine outbound and inbound relations */
  BOTH: 'both' as const,
} as const;
