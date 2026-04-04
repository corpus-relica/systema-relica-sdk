/**
 * Resolved Model → EntityData Mapper
 *
 * Maps the resolution layer's hydrated model shape into SDK EntityData.
 * The resolution layer returns models pulled with canonical specs;
 * this utility normalizes them for SDK consumers.
 */

import { EntityData, ResolvedEntity, ResolvedFact } from '@corpus-relica/sdk-protocol';

/**
 * Map a single ResolvedEntity to EntityData.
 *
 * The resolved model already uses Pull V2 shape (nested FactValue),
 * so we primarily need to ensure _uid and _taxonomy are present.
 */
export function mapResolvedToEntityData(resolved: ResolvedEntity): EntityData {
  const model = resolved.model ?? {};
  return {
    ...model,
    _uid: resolved.uid ?? model._uid,
    _taxonomy: model._taxonomy ?? [],
    // Attach the relation fact UID from the query that found this entity.
    // This is the fact UID needed for removal operations (takeOut, disconnect, etc.).
    ...(resolved._queryFactUid != null ? { _factUid: resolved._queryFactUid } : {}),
  };
}

/**
 * Map an array of ResolvedEntity to EntityData[].
 */
export function mapResolvedEntitiesToEntityData(entities: ResolvedEntity[]): EntityData[] {
  return (entities ?? []).map(mapResolvedToEntityData);
}

/**
 * Extract EntityData[] from a method invoke result that contains resolved entities.
 * Used by read operations that return arrays of related entities.
 */
export function extractResolvedEntities(data: {
  entities?: ResolvedEntity[];
  facts?: ResolvedFact[];
} | undefined): EntityData[] {
  if (!data?.entities || data.entities.length === 0) {
    return [];
  }
  return mapResolvedEntitiesToEntityData(data.entities);
}

/**
 * Extract a single EntityData from a method invoke result.
 * Returns null if no entities were resolved.
 */
export function extractSingleResolvedEntity(data: {
  entities?: ResolvedEntity[];
} | undefined): EntityData | null {
  if (!data?.entities || data.entities.length === 0) {
    return null;
  }
  return mapResolvedToEntityData(data.entities[0]);
}
