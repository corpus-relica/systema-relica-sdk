/**
 * Domain Operations
 *
 * Exports all domain operation classes organized by quintessential category.
 */

export { DomainOperations } from './base/domain-operations';

// Domain operation classes
export { PhysicalObjectOperations, PHYSICAL_OBJECT_DEFAULT_SPEC, StructuredAspect } from './physical-objects';
export { OccurrenceOperations, OCCURRENCE_DEFAULT_SPEC } from './occurrences';
export { AspectOperations, ASPECT_DEFAULT_SPEC } from './aspects';
export { StateOperations, STATE_DEFAULT_SPEC } from './states';
export { FactOperations, FACT_DEFAULT_SPEC } from './facts';
export { ScaleOperations, SCALE_DEFAULT_SPEC } from './scales';
