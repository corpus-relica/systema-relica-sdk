/**
 * Method Runtime Types
 *
 * Typed contract for the Archivist method runtime.
 * SDK-side mirror of the websocket-contracts definitions,
 * without Zod dependency.
 */

// =====================================================
// METHOD ACTIONS
// =====================================================

export const MethodActions = {
  INVOKE: 'method:invoke',
  LIST: 'method:list',
  RESOLVE: 'method:resolve',
} as const;

export type MethodActionType = (typeof MethodActions)[keyof typeof MethodActions];

// =====================================================
// METHOD INVOKE TYPES
// =====================================================

/**
 * Parameters for invoking a method on an entity.
 */
export interface MethodInvokeParams {
  entityUid: number;
  methodName: string;
  params?: Record<string, unknown>;
}

/**
 * Request-level options for a method invocation, sent alongside
 * (not inside) the method's own params.
 */
export interface MethodInvokeOptions {
  /**
   * Collection to write created facts into, including those written by
   * nested method calls. Must be the caller's default collection or one
   * they own; anything else is refused with a 403. Omitted → Portal falls
   * back to the caller's default collection.
   */
  collectionUid?: number;
}

/**
 * Result of a successful method invocation (write operations).
 */
export interface MethodInvokeResult {
  createdFacts?: number[];
  deletedFacts?: number[];
  entityUid?: number;
  /** Hydrated entities from the resolution layer (read operations). */
  entities?: ResolvedEntity[];
  /** Resolved facts from the resolution layer (read operations). */
  facts?: ResolvedFact[];
  /**
   * Keyed return values from the method's DSL `return:` statement(s),
   * hydrated to full entity/fact models by the resolution layer.
   * Scalar refs resolve to a single value; query-result refs resolve to
   * an array. Present only when the invoked method declares a `return:`
   * label — the way read methods hand results back to callers.
   */
  returnMap?: Record<string, ResolvedReturnValue | ResolvedReturnValue[]>;
}

// =====================================================
// RESOLUTION LAYER TYPES
// =====================================================

/** Quintessential type categories. */
export type QuintessentialTypeName =
  | 'physicalObject'
  | 'aspect'
  | 'occurrence'
  | 'role'
  | 'relation'
  | 'state';

/** Entity nature: individual instance or kind (type). */
export type EntityNature = 'individual' | 'kind';

/**
 * A resolved entity from the method runtime resolution layer.
 * Contains the entity UID, its detected type/nature, and the
 * hydrated model pulled with the canonical spec.
 */
export interface ResolvedEntity {
  uid: number;
  quintType: QuintessentialTypeName;
  nature: EntityNature;
  /** Hydrated model from Pull with canonical spec. */
  model: Record<string, any>;
  /**
   * Relation fact UID from the query that found this entity.
   * Present on read-operation results — the fact that relates this entity
   * to the queried entity. Needed for removal operations (disconnect, takeOut, etc.).
   * Stitched by PortalClient from raw.queryResults.
   */
  _queryFactUid?: number;
}

/**
 * A resolved fact from the method runtime resolution layer.
 */
export interface ResolvedFact {
  _factUid: number;
  lh: { _uid: number; name: string };
  rel: { _uid: number; name: string };
  rh: { _uid: number; name: string };
}

/** A single hydrated return-map value — either an entity or a fact. */
export type ResolvedReturnValue = ResolvedEntity | ResolvedFact;

/**
 * What a remove method (disconnect, removePart, takeOut, removeAspect,
 * unrelateCause, removeCauseBeginOf/EndOf) removed: the facts it deleted,
 * from the method's `removed` return (systema-relica#1319). Empty when
 * nothing matched: a remove never fails for want of something to remove.
 */
export interface RemoveResult {
  removed: ResolvedFact[];
}

// =====================================================
// METHOD INFO TYPES
// =====================================================

/**
 * Parameter definition for a method.
 */
export interface MethodParamDef {
  name: string;
  type: string;
  required: boolean;
  description?: string;
}

/**
 * Method info returned by list/resolve operations.
 */
export interface MethodInfo {
  name: string;
  definedOn: number;
  params: MethodParamDef[];
  inherited: boolean;
  description?: string;
}
