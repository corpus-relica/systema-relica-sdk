/**
 * Domain Operations
 *
 * Exports all domain operation classes organized by quintessential category.
 */

export { DomainOperations, WriteResult, returnedUidOf } from './base/domain-operations';

// Domain operation classes
export { PhysicalObjectOperations, StructuredAspect } from './physical-objects';
export { OccurrenceOperations } from './occurrences';
export { AspectOperations } from './aspects';
export { StateOperations, ReanchorResult, Deadline } from './states';
export { RoleOperations } from './roles';
export { RelationOperations } from './relations';
export { InformationOperations } from './information';
export { GoalOperations } from './goals';
export { FactOperations, FACT_DEFAULT_SPEC } from './facts';
export { ScaleOperations, SCALE_DEFAULT_SPEC } from './scales';
export { MethodOperations } from './methods';
export { CollectionOperations } from './collections';
export { DefinitionOperations } from './definitions';
export { ModellingOperations } from './modelling';
