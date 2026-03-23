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
 * Result of a successful method invocation.
 */
export interface MethodInvokeResult {
  createdFacts?: number[];
  deletedFacts?: number[];
  entityUid?: number;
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
