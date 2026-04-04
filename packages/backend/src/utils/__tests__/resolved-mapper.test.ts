/**
 * Resolved Mapper Tests
 *
 * Tests for mapResolvedToEntityData and related utilities.
 */

import { ResolvedEntity, ResolvedFact } from '@corpus-relica/sdk-protocol';
import {
  mapResolvedToEntityData,
  mapResolvedEntitiesToEntityData,
  extractResolvedEntities,
  extractSingleResolvedEntity,
} from '../resolved-mapper';

describe('resolved-mapper', () => {
  const mockEntity: ResolvedEntity = {
    uid: 12345,
    quintType: 'physicalObject',
    nature: 'individual',
    model: {
      _uid: 12345,
      name: { _factUid: 99001, value: 'Test Object' },
      description: { value: '' },
      connections: [],
      parts: [],
      _taxonomy: [730044],
    },
  };

  describe('mapResolvedToEntityData()', () => {
    it('should preserve _uid from resolved entity', () => {
      const result = mapResolvedToEntityData(mockEntity);
      expect(result._uid).toBe(12345);
    });

    it('should preserve _taxonomy from model', () => {
      const result = mapResolvedToEntityData(mockEntity);
      expect(result._taxonomy).toEqual([730044]);
    });

    it('should pass through model fields', () => {
      const result = mapResolvedToEntityData(mockEntity);
      expect(result.name).toEqual({ _factUid: 99001, value: 'Test Object' });
      expect(result.connections).toEqual([]);
    });

    it('should default _taxonomy to empty array when missing', () => {
      const entity: ResolvedEntity = {
        uid: 999,
        quintType: 'physicalObject',
        nature: 'individual',
        model: { _uid: 999, name: { value: 'No Tax' } },
      };
      const result = mapResolvedToEntityData(entity);
      expect(result._taxonomy).toEqual([]);
    });

    it('should use uid from ResolvedEntity over model._uid', () => {
      const entity: ResolvedEntity = {
        uid: 111,
        quintType: 'physicalObject',
        nature: 'individual',
        model: { _uid: 222, name: { value: 'Mismatch' }, _taxonomy: [] },
      };
      const result = mapResolvedToEntityData(entity);
      expect(result._uid).toBe(111);
    });

    it('should attach _queryFactUid as _factUid when present', () => {
      const entity: ResolvedEntity = {
        uid: 333,
        quintType: 'physicalObject',
        nature: 'individual',
        model: { _uid: 333, name: { value: 'With Fact' }, _taxonomy: [] },
        _queryFactUid: 88888,
      };
      const result = mapResolvedToEntityData(entity);
      expect(result._factUid).toBe(88888);
    });

    it('should not attach _factUid when _queryFactUid is absent', () => {
      const result = mapResolvedToEntityData(mockEntity);
      expect(result._factUid).toBeUndefined();
    });
  });

  describe('mapResolvedEntitiesToEntityData()', () => {
    it('should map array of entities', () => {
      const entities: ResolvedEntity[] = [
        mockEntity,
        { uid: 67890, quintType: 'aspect', nature: 'individual', model: { _uid: 67890, name: { value: 'Width' }, _taxonomy: [790229] } },
      ];
      const result = mapResolvedEntitiesToEntityData(entities);
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(12345);
      expect(result[1]._uid).toBe(67890);
    });

    it('should handle empty array', () => {
      expect(mapResolvedEntitiesToEntityData([])).toEqual([]);
    });
  });

  describe('extractResolvedEntities()', () => {
    it('should extract entities from invoke result data', () => {
      const data = {
        entities: [mockEntity],
        facts: [] as ResolvedFact[],
      };
      const result = extractResolvedEntities(data);
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(12345);
    });

    it('should return empty array when no entities', () => {
      expect(extractResolvedEntities({ entities: [] })).toEqual([]);
      expect(extractResolvedEntities(undefined)).toEqual([]);
      expect(extractResolvedEntities({ entities: undefined })).toEqual([]);
    });
  });

  describe('extractSingleResolvedEntity()', () => {
    it('should extract first entity', () => {
      const data = { entities: [mockEntity] };
      const result = extractSingleResolvedEntity(data);
      expect(result).not.toBeNull();
      expect(result!._uid).toBe(12345);
    });

    it('should return null when no entities', () => {
      expect(extractSingleResolvedEntity({ entities: [] })).toBeNull();
      expect(extractSingleResolvedEntity(undefined)).toBeNull();
    });
  });
});
