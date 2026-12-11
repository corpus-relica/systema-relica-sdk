import type { Uid } from './uid';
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
  DRY_RUN: 'method:dry-run',
  DRY_RUN_SCRIPT: 'method:dry-run-script',
  COMMIT_SCRIPT: 'method:commit-script',
} as const;

export type MethodActionType = (typeof MethodActions)[keyof typeof MethodActions];

// =====================================================
// METHOD INVOKE TYPES
// =====================================================

/**
 * Parameters for invoking a method on an entity.
 */
export interface MethodInvokeParams {
  entityUid: Uid;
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
  collectionUid?: Uid;
}

/**
 * Result of a successful method invocation (write operations).
 */
export interface MethodInvokeResult {
  createdFacts?: Uid[];
  deletedFacts?: Uid[];
  entityUid?: Uid;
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
  uid: Uid;
  quintType: QuintessentialTypeName;
  nature: EntityNature;
  /** Hydrated model from Pull with canonical spec. */
  model: Record<string, any>;
}

/**
 * A resolved fact from the method runtime resolution layer.
 */
export interface ResolvedFact {
  _factUid: Uid;
  lh: { _uid: Uid; name: string };
  rel: { _uid: Uid; name: string };
  rh: { _uid: Uid; name: string };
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
  definedOn: Uid;
  params: MethodParamDef[];
  inherited: boolean;
  description?: string;
  /** The method's declared return values, by `returnMap` key. */
  returns?: MethodReturnEntry[];
}

/**
 * A single declared return entry for a method.
 */
export interface MethodReturnEntry {
  key: string;
  description?: string;
}

/**
 * The methods an entity offers (`GET /method/list/:uid`). Since
 * systema-relica#1304 a kind lists only its own methods; ask with
 * `forIndividuals` for those its individuals are offered.
 */
export interface MethodList {
  entityUid: Uid;
  methods: MethodInfo[];
}

// =====================================================
// DRY RUNS AND SCRIPTS (#185 §2)
// =====================================================

/** A fact row as Archivist answers it (`fact_uid`, `lh_object_uid`, …). */
export type FactRow = Record<string, unknown>;

/**
 * One fact Submit's check would refuse. `index` points into the checked
 * `wouldCreate`.
 */
export interface FactValidationError {
  index: number;
  fact_uid?: Uid;
  lh_object_uid?: Uid;
  lh_object_name?: string;
  rel_type_uid?: Uid;
  rel_type_name?: string;
  rh_object_uid?: Uid;
  rh_object_name?: string;
  field?: 'lh' | 'rel' | 'rh' | 'valid_ctx' | 'role1' | 'role2' | 'general';
  expected?: string;
  actual?: string;
  message: string;
}

/**
 * What Submit would say about a dry run's `wouldCreate`
 * (systema-relica#1265). Report only: a failing verdict refuses nothing in
 * a dry run, but a real invoke or commit with it is refused.
 */
export interface DryRunValidation {
  valid: boolean;
  message?: string;
  validationErrors: FactValidationError[];
  /** How many facts were checked. */
  checked: number;
}

/** What one method call would write, without writing it. */
export interface DryRunResult {
  wouldCreate: FactRow[];
  wouldDelete: FactRow[];
  returnMap?: Record<string, unknown>;
  validation?: DryRunValidation;
}

/** The most steps one script may have. */
export const MAX_SCRIPT_STEPS = 500;

/**
 * One method call in a script. `target` is the entity the method runs on,
 * or a reference: `$name` is an earlier step's first return value,
 * `$name.key` a named one. Any value in `args` may be a reference too
 * (`$$` at the start stands for a literal `$`). No other keys are allowed.
 */
export interface ScriptStep {
  let?: string;
  /** A UID, or a reference: `$name`, `$name.key`. */
  target: string;
  method: string;
  args?: Record<string, unknown>;
}

/** What one step did in a dry run. */
export interface ScriptStepResult {
  index: number;
  let?: string;
  /** The entity the method ran on, references filled in. */
  target: Uid;
  method: string;
  wouldCreate: FactRow[];
  wouldDelete: FactRow[];
  /** Return values as UIDs: what `$name` and `$name.key` stand for. */
  values?: Record<string, Uid | Uid[]>;
  returnMap?: Record<string, unknown>;
}

/** The step that stopped a script, and why. */
export interface ScriptFailedStep {
  index: number;
  let?: string;
  /** A UID, or a reference: `$name`, `$name.key`. */
  target: string;
  method: string;
  message: string;
}

/**
 * A script's dry run. A failing step is data, not an error: `ok` is false,
 * `failedStep` says which and why, and `steps` holds those that ran. The
 * totals are netted. `key` is present when every step ran; send it back to
 * `commitScript`.
 */
export interface DryRunScriptResult {
  ok: boolean;
  steps: ScriptStepResult[];
  failedStep?: ScriptFailedStep;
  wouldCreate: FactRow[];
  wouldDelete: FactRow[];
  validation?: DryRunValidation;
  key?: string;
}

/** What one committed step wrote. */
export interface CommittedStep {
  index: number;
  let?: string;
  target: Uid;
  method: string;
  /** The facts the step made, with real UIDs. */
  created: FactRow[];
  /** The UIDs of the facts it deleted. */
  deleted: Uid[];
  /**
   * Return values as real UIDs, by the method's declared `returns` key: a
   * thing the step made is here (e.g. `values.information` for
   * `recordInformation`), not in `created`.
   */
  values?: Record<string, Uid | Uid[]>;
  returnMap?: Record<string, unknown>;
}

/**
 * Why a commit wrote nothing:
 * - `failed-step`: a step failed (`failedStep`);
 * - `changed`: the script, or what it would write, differs from the dry run
 *   whose key was sent; dry-run it again and review;
 * - `invalid`: Submit's check refuses what it would write (`validation`);
 * - `timeout`: it ran past its time limit and was rolled back;
 * - `busy`: another script was being committed; try again.
 */
export type ScriptCommitRefusal = 'failed-step' | 'changed' | 'invalid' | 'timeout' | 'busy';

/**
 * A script commit's answer, by `outcome`:
 * - `committed`: everything was written, in one transaction;
 * - `refused`: nothing was written;
 * - `uncertain`: it may or may not have been written. Check the graph
 *   before committing again: a blind retry makes every new thing twice.
 */
export type CommitScriptResult =
  | {
      outcome: 'committed';
      steps: CommittedStep[];
      created: FactRow[];
      deleted: Uid[];
      validation: DryRunValidation;
    }
  | {
      outcome: 'refused';
      reason: ScriptCommitRefusal;
      message: string;
      failedStep?: ScriptFailedStep;
      validation?: DryRunValidation;
    }
  | {
      outcome: 'uncertain';
      message: string;
    };
