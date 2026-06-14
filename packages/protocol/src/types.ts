/**
 * Shared Protocol Types
 *
 * These types define the contract between backend and frontend SDKs.
 */

/**
 * Raw entity data from Portal Pull API
 */
export interface EntityData {
  _uid: number;
  _taxonomy: number[];
  name?: FactValue<string>;
  [key: string]: any; // Pull spec fields
}

/**
 * Fact value wrapper from Pull API V2
 */
export interface FactValue<T = any> {
  _factUid?: number;
  value: T;
}

/**
 * Pull specification for entity queries
 */
export interface EntitySpec {
  _type?: number[] | readonly number[]; // Classification filter (e.g., [1225, 1000000143])
  [key: string]: SpecField | SpecRelation | number[] | readonly number[] | undefined;
}

export interface SpecField {
  _field: string;
  _type?: number[] | readonly number[]; // Classification filter for nested fields
}

export interface SpecRelation {
  _via: number;
  _type?: number[] | readonly number[]; // Classification filter for relations
  _array?: boolean;
  // Opt-in subtype-cone matching. When `true`, `_via` matches the relation's
  // full subtype cone (parent + transitive descendants, resolved from
  // Archivist's cone cache) instead of the exact UID. Omitted/false keeps the
  // default exact-match behavior. Matched output retains the leaf
  // `rel_type_uid`/`rel_type_name` so consumers can still distinguish subtypes.
  // Resolver-side support: systema-relica#823.
  _cone?: boolean;
  [key: string]: any;
}

/**
 * Entity query for fetching by kind
 */
export interface EntityQuery {
  kindUid: number;
  filters?: Record<string, any>;
  limit?: number;
  offset?: number;
}

/**
 * Collection scope context for multi-tenant sessions.
 *
 * `visibleCollections` is the full read scope resolved by the server.
 * `defaultCollectionId` is the active collection used for writes and
 * context-sensitive reads when applicable.
 */
export interface CollectionContext {
  visibleCollections: number[];
  defaultCollectionId: number;
}

/**
 * Environment context propagated independently from collection scope.
 */
export interface EnvironmentContext {
  environmentId: string;
}

/**
 * Session scope context exposed by SDK APIs.
 *
 * This is the app-facing view of the currently active scope and identity
 * that the SDK is using for cache partitioning and request scoping.
 *
 * For token-derived SDK sessions, both `collectionContext` and
 * `environmentId` are required scope claims.
 */
export interface SessionContext {
  userId?: string;
  collectionContext: CollectionContext;
  environmentId: string;
}

/**
 * Canonical cache key components for scope-aware caching.
 */
export interface CacheKeyComponents {
  userIdentity: string;
  collectionScope: string;
  environmentId?: string;
  entityUid: number;
  specHash: string;
}

/**
 * Canonical socket event for in-place auth refresh.
 *
 * Server should validate payload access_token and respond with an ack payload
 * that may include updated session scope context.
 */
export const WEBSOCKET_REAUTH_EVENT = 'auth:reauth';

/**
 * Payload emitted by frontend SDK when refreshing websocket auth in-place.
 */
export interface WebSocketReauthPayload {
  access_token: string;
  defaultCollectionId?: number;
  visibleCollections?: number[];
  environmentId?: string;
}

/**
 * Acknowledgment payload expected from websocket re-auth.
 */
export interface WebSocketReauthAck {
  success: boolean;
  collectionContext?: CollectionContext;
  environmentId?: string;
  error?: string;
  [key: string]: any;
}

/**
 * Direction for relation traversal
 *
 * - 'outbound': Follow relations from entity (default)
 * - 'inbound': Follow relations to entity (reverse direction)
 * - 'both': Combine outbound and inbound relations
 */
export type RelationDirection = 'outbound' | 'inbound' | 'both';

/**
 * Protocol message wrapper
 */
export interface ProtocolMessage {
  version: string;
  type: 'command' | 'event' | 'query' | 'response';
  payload: any;
  id?: string; // For request/response correlation
}

/**
 * Semantic triple (fact) structure with temporal metadata
 *
 * Represents a Gellish fact triple (subject-predicate-object) with
 * bitemporal tracking capabilities.
 */
export interface Fact {
  /** Left-hand object UID (subject) */
  lh_object_uid: number;

  /** Left-hand object name (subject name) - required for complete facts */
  lh_object_name?: string;

  /** Relation type UID (predicate) */
  rel_type_uid: number;

  /** Relation type name (predicate name) - required for complete facts */
  rel_type_name?: string;

  /** Right-hand object UID (object) */
  rh_object_uid: number;

  /** Right-hand object name (object name) - required for complete facts */
  rh_object_name?: string;

  // Temporal metadata for bitemporal tracking

  /**
   * Validity time - when the fact became true in the real world
   * (e.g., birthday = "1990-01-01")
   * ISO 8601 format
   */
  effective_from?: string;

  /**
   * Last modification timestamp for the fact
   * ISO 8601 format
   */
  latest_update?: string;

  /**
   * Transaction time - when the fact was inserted into database
   * Managed by Postgres, ISO 8601 format
   */
  created_at?: string;

  /**
   * Last update timestamp - auto-managed by Postgres
   * ISO 8601 format
   */
  updated_at?: string;

  // Optional fields for specific fact types

  /** Unit of measure UID (for aspect/measurement facts) */
  uom_uid?: number;

  /** Unit of measure name (for aspect/measurement facts) */
  uom_name?: string;

  /** Unique fact identifier */
  fact_uid?: number;

  /** Text value for full definition facts */
  full_definition?: string;

  /** Text value for partial definition facts (descriptions) */
  partial_definition?: string;

  /** Collection UID for scoping facts to a specific collection */
  collection_uid?: number;
}

/**
 * Result from batch fact submission
 */
export interface FactBatchResult {
  /** Whether the batch operation succeeded */
  success: boolean;

  /** Array of submitted facts */
  facts: Fact[];

  /** Summary statistics for the batch */
  summary: {
    /** Total number of facts in the batch */
    totalFacts: number;

    /** Count of facts by relation type UID */
    byRelationType: Record<number, number>;
  };
}

/**
 * Unit of Measure for quantified aspects
 *
 * UOMs are qualifications of Scale in Gellish methodology.
 * They characterize measurement scales (distinct from specialization/subtyping).
 */
export interface UnitOfMeasure {
  /** Unique identifier for the unit of measure */
  uid: number;

  /** Display name of the unit (e.g., "meter", "kilogram") */
  name: string;

  /** Optional description or definition */
  description?: string;
}

/**
 * Qualification for qualified aspects
 *
 * Qualifications are predefined values for aspect kinds that use discrete
 * categories rather than numeric measurements. For example, "color" is a
 * qualified aspect kind with qualifications like "red", "blue", "green".
 *
 * Contrast with quantified aspects (e.g., "mass") which use numeric values
 * with units of measure.
 */
export interface Qualification {
  /** Unique identifier for the qualification */
  uid: number;

  /** Display name of the qualification (e.g., "red", "blue") */
  name: string;

  /** Optional description or definition */
  description?: string;
}

/**
 * Protocol version constant
 */
export const PROTOCOL_VERSION = '1.0.0';
