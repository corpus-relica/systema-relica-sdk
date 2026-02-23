/**
 * Physical Objects Domain Tests
 *
 * TDD tests for PhysicalObjectOperations methods
 */

import { PhysicalObjectOperations } from '../physical-object-operations';
import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import { createTestPortalClient, createTestCacheAdapter, createTestPubSubAdapter } from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import {
  PHYSICAL_OBJECT_KINDS,
  PUMP_KIND,
  VALVE_KIND,
  TEMPERATURE_ASPECT_KIND,
  TEST_USER_TOKEN,
} from '../../../__tests__/fixtures/entities';

describe('PhysicalObjectOperations', () => {
  describe('getKinds()', () => {
    it('should return all Physical Object kinds', async () => {
      // Arrange
      // Mock subtypes response with fact format
      const subtypesFacts = [
        { lh_object_uid: 100001, lh_object_name: 'Pump' },
        { lh_object_uid: 100002, lh_object_name: 'Centrifugal Pump' },
        { lh_object_uid: 100003, lh_object_name: 'Valve' },
        { lh_object_uid: 100004, lh_object_name: 'Table' },
      ];

      const mockPortalClient = createTestPortalClient({
        subtypesData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: subtypesFacts,
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getKinds();

      // Assert - returns raw facts
      expect(result).toHaveLength(4);
      expect(result[0].lh_object_uid).toBe(100001);
      expect(result[0].lh_object_name).toBe('Pump');

      // Verify Portal API was called correctly
      const calls = mockPortalClient.getCallsTo('subtypes');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
    });

    it('should return empty array when no kinds exist', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        subtypesData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [],
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getKinds();

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should use correct PHYSICAL_OBJECT constant', async () => {
      // Arrange
      const subtypesFacts = [
        { lh_object_uid: 100001, lh_object_name: 'Pump' },
        { lh_object_uid: 100003, lh_object_name: 'Valve' },
      ];

      const mockPortalClient = createTestPortalClient({
        subtypesData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: subtypesFacts,
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      await sdk.physicalObjectOps.getKinds();

      // Assert - verify the constant value is correct
      const calls = mockPortalClient.getCallsTo('subtypes');
      expect(calls[0].args[1]).toBe(730044); // PHYSICAL_OBJECT UID
    });

    it('should return kinds with proper structure', async () => {
      // Arrange
      const subtypesFacts = [
        { lh_object_uid: 100001, lh_object_name: 'Pump' },
      ];

      const mockPortalClient = createTestPortalClient({
        subtypesData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: subtypesFacts,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getKinds();

      // Assert - verify raw fact structure
      expect(result[0]).toHaveProperty('lh_object_uid');
      expect(result[0]).toHaveProperty('lh_object_name');
      expect(result[0].lh_object_uid).toBe(100001);
      expect(result[0].lh_object_name).toBe('Pump');
    });
  });

  describe('getKind()', () => {
    it('should fetch a Physical Object kind by UID', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [PUMP_KIND._uid]: PUMP_KIND,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getKind(PUMP_KIND._uid);

      // Assert
      expect(result).toEqual(PUMP_KIND);
      expect(result._uid).toBe(PUMP_KIND._uid);
      expect(result.name).toEqual({ value: 'Pump' });

      // Verify Portal API was called correctly
      const calls = mockPortalClient.getCallsTo('modelPull');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(PUMP_KIND._uid);
    });

    it('should throw error when kind not found', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [999999]: null, // Not found
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(sdk.physicalObjectOps.getKind(999999)).rejects.toThrow('Physical Object kind not found');
    });

    it('should throw error when entity is not a Physical Object', async () => {
      // Arrange - TEMPERATURE_ASPECT_KIND is an Aspect, not a Physical Object
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TEMPERATURE_ASPECT_KIND._uid]: TEMPERATURE_ASPECT_KIND,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(sdk.physicalObjectOps.getKind(TEMPERATURE_ASPECT_KIND._uid)).rejects.toThrow(
        'Entity is not a Physical Object kind'
      );
    });

    it('should validate taxonomy includes PHYSICAL_OBJECT', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [VALVE_KIND._uid]: VALVE_KIND,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getKind(VALVE_KIND._uid);

      // Assert - verify taxonomy validation
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(result._taxonomy).toContain(730044); // Explicit UID check
    });
  });

  describe('createKind()', () => {
    it('should create a new Physical Object kind with name and description', async () => {
      // Arrange
      const newKindData = {
        name: 'Centrifugal Pump',
        description: 'A pump using centrifugal force',
      };

      const createdKind = {
        _uid: 100005,
        name: { value: 'Centrifugal Pump' },
        description: { value: 'A pump using centrifugal force' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100005],
      };

      // Parent kind for specialization
      const physicalObjectKind: any = {
        _uid: QuintessentialTypes.PHYSICAL_OBJECT,
        name: { value: 'physical object' },
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: physicalObjectKind,
          [100005]: createdKind,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 100005 }],
          summary: { totalFacts: 1, byRelationType: { 1146: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.createKind(newKindData);

      // Assert
      expect(result).toEqual(createdKind);
      expect(result._uid).toBe(100005);
      expect(result.name).toEqual({ value: 'Centrifugal Pump' });

      // Verify submitBatch was called with specialization fact
      const batchCalls = mockPortalClient.getCallsTo('submitBatch');
      expect(batchCalls).toHaveLength(1);
      const submittedFact = batchCalls[0].args[1][0];
      expect(submittedFact.lh_object_name).toBe('Centrifugal Pump');
      expect(submittedFact.rel_type_uid).toBe(1146); // IS_SPECIALIZATION_OF
      expect(submittedFact.rh_object_uid).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(submittedFact.partial_definition).toBe('A pump using centrifugal force');
    });

    it('should create a kind with only name (description optional)', async () => {
      // Arrange
      const newKindData = {
        name: 'Generic Pump',
      };

      const createdKind = {
        _uid: 100006,
        name: { value: 'Generic Pump' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100006],
      };

      const physicalObjectKind: any = {
        _uid: QuintessentialTypes.PHYSICAL_OBJECT,
        name: { value: 'physical object' },
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: physicalObjectKind,
          [100006]: createdKind,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 100006 }],
          summary: { totalFacts: 1, byRelationType: { 1146: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.createKind(newKindData);

      // Assert
      expect(result).toEqual(createdKind);
      expect(result.name).toEqual({ value: 'Generic Pump' });
      expect(result.description).toBeUndefined();
    });

    it('should throw error when name is missing', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(sdk.physicalObjectOps.createKind({ name: '' })).rejects.toThrow('Name is required');
    });

    it('should create IS_SPECIALIZATION_OF relation to PHYSICAL_OBJECT', async () => {
      // Arrange
      const newKindData = {
        name: 'Test Kind',
      };

      const createdKind = {
        _uid: 100007,
        name: { value: 'Test Kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100007],
      };

      const physicalObjectKind: any = {
        _uid: QuintessentialTypes.PHYSICAL_OBJECT,
        name: { value: 'physical object' },
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: physicalObjectKind,
          [100007]: createdKind,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 100007 }],
          summary: { totalFacts: 1, byRelationType: { 1146: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      await sdk.physicalObjectOps.createKind(newKindData);

      // Assert - verify IS_SPECIALIZATION_OF fact created via submitBatch
      const batchCalls = mockPortalClient.getCallsTo('submitBatch');
      expect(batchCalls).toHaveLength(1);

      const submittedFact = batchCalls[0].args[1][0];
      expect(submittedFact.lh_object_name).toBe('Test Kind');
      expect(submittedFact.rel_type_uid).toBe(1146); // IS_SPECIALIZATION_OF
      expect(submittedFact.rh_object_uid).toBe(730044); // PHYSICAL_OBJECT
    });

    it('should return entity with proper structure', async () => {
      // Arrange
      const newKindData = {
        name: 'Structured Kind',
        description: 'A well-structured kind',
      };

      const createdKind = {
        _uid: 100008,
        name: { value: 'Structured Kind' },
        description: { value: 'A well-structured kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100008],
      };

      const physicalObjectKind: any = {
        _uid: QuintessentialTypes.PHYSICAL_OBJECT,
        name: { value: 'physical object' },
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: physicalObjectKind,
          [100008]: createdKind,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 100008 }],
          summary: { totalFacts: 1, byRelationType: { 1146: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.createKind(newKindData);

      // Assert - verify entity structure
      expect(result).toHaveProperty('_uid');
      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('_taxonomy');
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(typeof result._uid).toBe('number');
      expect(result.name).toEqual({ value: 'Structured Kind' });
    });
  });

  describe('get()', () => {
    it('should fetch a Physical Object instance by UID with position and dimensions', async () => {
      // Arrange
      const pumpInstance = {
        _uid: 200001,
        name: { value: 'Pump #1' },
        description: { value: 'Main coolant pump' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200001],
        position: {
          x: { value: 10 },
          y: { value: 20 },
          z: { value: 0 },
        },
        dimensions: {
          width: { value: { value: 100 }, uom: { value: 'cm' } },
          depth: { value: { value: 50 }, uom: { value: 'cm' } },
          height: { value: { value: 150 }, uom: { value: 'cm' } },
        },
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [200001]: pumpInstance,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.get(200001);

      // Assert
      expect(result).toEqual(pumpInstance);
      expect(result._uid).toBe(200001);
      expect(result.name).toEqual({ value: 'Pump #1' });
      expect(result.position).toBeDefined();
      expect(result.dimensions).toBeDefined();

      // Verify Portal API was called with PHYSICAL_OBJECT_SPEC
      const calls = mockPortalClient.getCallsTo('modelPull');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(200001);
      expect(calls[0].args[2]).toBeDefined(); // PHYSICAL_OBJECT_SPEC
    });

    it('should throw error when instance not found', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [999999]: null, // Not found
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(sdk.physicalObjectOps.get(999999)).rejects.toThrow('Physical Object instance not found');
    });

    it('should throw error when entity is not a Physical Object instance', async () => {
      // Arrange - TEMPERATURE_ASPECT_KIND is an Aspect, not a Physical Object
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TEMPERATURE_ASPECT_KIND._uid]: TEMPERATURE_ASPECT_KIND,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(sdk.physicalObjectOps.get(TEMPERATURE_ASPECT_KIND._uid)).rejects.toThrow(
        'Entity is not a Physical Object instance'
      );
    });

    it('should validate taxonomy includes PHYSICAL_OBJECT', async () => {
      // Arrange
      const valveInstance = {
        _uid: 200002,
        name: { value: 'Valve #1' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, VALVE_KIND._uid, 200002],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [200002]: valveInstance,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.get(200002);

      // Assert - verify taxonomy validation
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(result._taxonomy).toContain(730044); // Explicit UID check
    });
  });

  describe('getByKind()', () => {
    it('should fetch all instances of a Physical Object kind', async () => {
      // Arrange
      const pumpInstance1 = {
        _uid: 200001,
        name: { value: 'Pump #1' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200001],
      };

      const pumpInstance2 = {
        _uid: 200002,
        name: { value: 'Pump #2' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200002],
      };

      const classifiedFacts = [
        { lh_object_uid: 200001 },
        { lh_object_uid: 200002 },
      ];

      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [PUMP_KIND._uid]: classifiedFacts,
        },
        pullData: {
          [200001]: pumpInstance1,
          [200002]: pumpInstance2,
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getByKind(PUMP_KIND._uid);

      // Assert
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(200001);
      expect(result[0].name).toEqual({ value: 'Pump #1' });
      expect(result[1]._uid).toBe(200002);
      expect(result[1].name).toEqual({ value: 'Pump #2' });

      // Verify classified was called
      const classifiedCalls = mockPortalClient.getCallsTo('classified');
      expect(classifiedCalls).toHaveLength(1);
      expect(classifiedCalls[0].args[1]).toBe(PUMP_KIND._uid);
    });

    it('should return empty array when kind has no instances', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [VALVE_KIND._uid]: [], // No instances
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getByKind(VALVE_KIND._uid);

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should support pagination with limit', async () => {
      // Arrange
      const pumpInstances = [
        { _uid: 200001, name: { value: 'Pump #1' }, _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT] },
        { _uid: 200002, name: { value: 'Pump #2' }, _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT] },
        { _uid: 200003, name: { value: 'Pump #3' }, _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT] },
      ];

      const classifiedFacts = pumpInstances.map((p) => ({ lh_object_uid: p._uid }));

      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [PUMP_KIND._uid]: classifiedFacts,
        },
        pullData: {
          [200001]: pumpInstances[0],
          [200002]: pumpInstances[1],
          [200003]: pumpInstances[2],
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getByKind(PUMP_KIND._uid, { limit: 2 });

      // Assert - should only return first 2
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(200001);
      expect(result[1]._uid).toBe(200002);
    });

    it('should support pagination with offset and limit', async () => {
      // Arrange
      const pumpInstances = [
        { _uid: 200001, name: { value: 'Pump #1' }, _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT] },
        { _uid: 200002, name: { value: 'Pump #2' }, _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT] },
        { _uid: 200003, name: { value: 'Pump #3' }, _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT] },
      ];

      const classifiedFacts = pumpInstances.map((p) => ({ lh_object_uid: p._uid }));

      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [PUMP_KIND._uid]: classifiedFacts,
        },
        pullData: {
          [200001]: pumpInstances[0],
          [200002]: pumpInstances[1],
          [200003]: pumpInstances[2],
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getByKind(PUMP_KIND._uid, { offset: 1, limit: 2 });

      // Assert - should return items 2 and 3
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(200002);
      expect(result[1]._uid).toBe(200003);
    });
  });

  describe('create()', () => {
    it('should create a new Physical Object instance with name and description', async () => {
      // Arrange
      const newInstanceData = {
        kindUid: PUMP_KIND._uid,
        name: 'Pump #5',
        description: 'New centrifugal pump for coolant system',
      };

      const createdInstance = {
        _uid: 200005,
        name: { value: 'Pump #5' },
        description: { value: 'New centrifugal pump for coolant system' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200005],
      };

      // Mock PUMP_KIND for instantiateKind name lookup
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [PUMP_KIND._uid]: PUMP_KIND,
          [200005]: createdInstance,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 200005 }],
          summary: { totalFacts: 1, byRelationType: { 1225: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.create(newInstanceData);

      // Assert
      expect(result).toEqual(createdInstance);
      expect(result._uid).toBe(200005);
      expect(result.name).toEqual({ value: 'Pump #5' });
      expect(result.description).toEqual({ value: 'New centrifugal pump for coolant system' });

      // Verify submitBatch was called with classification fact (1225)
      const batchCalls = mockPortalClient.getCallsTo('submitBatch');
      expect(batchCalls).toHaveLength(1);
      const submittedFact = batchCalls[0].args[1][0];
      expect(submittedFact.lh_object_name).toBe('Pump #5');
      expect(submittedFact.rel_type_uid).toBe(1225); // IS_CLASSIFIED_AS
      expect(submittedFact.rh_object_uid).toBe(PUMP_KIND._uid);
      expect(submittedFact.partial_definition).toBe('New centrifugal pump for coolant system');
    });

    it('should create an instance with only name (description optional)', async () => {
      // Arrange
      const newInstanceData = {
        kindUid: VALVE_KIND._uid,
        name: 'Valve #10',
      };

      const createdInstance = {
        _uid: 200010,
        name: { value: 'Valve #10' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, VALVE_KIND._uid, 200010],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [VALVE_KIND._uid]: VALVE_KIND,
          [200010]: createdInstance,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 200010 }],
          summary: { totalFacts: 1, byRelationType: { 1225: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.create(newInstanceData);

      // Assert
      expect(result).toEqual(createdInstance);
      expect(result.name).toEqual({ value: 'Valve #10' });
      expect(result.description).toBeUndefined();

      // Verify no partial_definition in submitted fact
      const batchCalls = mockPortalClient.getCallsTo('submitBatch');
      const submittedFact = batchCalls[0].args[1][0];
      expect(submittedFact.partial_definition).toBeUndefined();
    });

    it('should throw error when name is missing', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(
        sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: '' })
      ).rejects.toThrow('Name is required');
    });

    it('should throw error when name is whitespace only', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert
      await expect(
        sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: '   ' })
      ).rejects.toThrow('Name is required');
    });

    it('should create IS_CLASSIFIED_AS relation to kind', async () => {
      // Arrange
      const newInstanceData = {
        kindUid: PUMP_KIND._uid,
        name: 'Test Instance',
      };

      const createdInstance = {
        _uid: 200011,
        name: { value: 'Test Instance' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200011],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [PUMP_KIND._uid]: PUMP_KIND,
          [200011]: createdInstance,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 200011 }],
          summary: { totalFacts: 1, byRelationType: { 1225: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      await sdk.physicalObjectOps.create(newInstanceData);

      // Assert - verify IS_CLASSIFIED_AS fact created via submitBatch
      const batchCalls = mockPortalClient.getCallsTo('submitBatch');
      expect(batchCalls).toHaveLength(1);

      const submittedFact = batchCalls[0].args[1][0];
      expect(submittedFact.lh_object_name).toBe('Test Instance');
      expect(submittedFact.rel_type_uid).toBe(1225); // IS_CLASSIFIED_AS
      expect(submittedFact.rh_object_uid).toBe(PUMP_KIND._uid);
    });

    it('should return entity with proper structure', async () => {
      // Arrange
      const newInstanceData = {
        kindUid: PUMP_KIND._uid,
        name: 'Structured Instance',
        description: 'A well-structured instance',
      };

      const createdInstance = {
        _uid: 200012,
        name: { value: 'Structured Instance' },
        description: { value: 'A well-structured instance' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200012],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [PUMP_KIND._uid]: PUMP_KIND,
          [200012]: createdInstance,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 200012 }],
          summary: { totalFacts: 1, byRelationType: { 1225: 1 } },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.create(newInstanceData);

      // Assert - verify entity structure
      expect(result).toHaveProperty('_uid');
      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('_taxonomy');
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(typeof result._uid).toBe('number');
      expect(result.name).toEqual({ value: 'Structured Instance' });
    });
  });

  describe('SDK Integration', () => {
    it('should be accessible via sdk.physicalObjectOps', () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert - verify physicalObjects property exists
      expect(sdk.physicalObjectOps).toBeDefined();
      expect(sdk.physicalObjectOps).toBeInstanceOf(PhysicalObjectOperations);
    });

    it('should have all expected methods', () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert - verify all methods exist
      expect(typeof sdk.physicalObjectOps.getKinds).toBe('function');
      expect(typeof sdk.physicalObjectOps.getKind).toBe('function');
      expect(typeof sdk.physicalObjectOps.createKind).toBe('function');
      expect(typeof sdk.physicalObjectOps.get).toBe('function');
      expect(typeof sdk.physicalObjectOps.getByKind).toBe('function');
      expect(typeof sdk.physicalObjectOps.create).toBe('function');
    });

    it('should be able to call getKinds() through SDK', async () => {
      // Arrange
      const subtypesFacts = [
        { lh_object_uid: 100001, lh_object_name: 'Pump' },
        { lh_object_uid: 100003, lh_object_name: 'Valve' },
      ];

      const mockPortalClient = createTestPortalClient({
        subtypesData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: subtypesFacts,
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getKinds();

      // Assert - returns raw facts
      expect(result).toHaveLength(2);
      expect(result[0].lh_object_uid).toBe(100001);
      expect(result[0].lh_object_name).toBe('Pump');
      expect(result[1].lh_object_uid).toBe(100003);
      expect(result[1].lh_object_name).toBe('Valve');
    });

    it('should throw error when calling domain methods without token set', async () => {
      // Arrange - SDK without token
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub);

      // Accessing the domain namespace no longer throws (token resolved lazily)
      expect(() => sdk.physicalObjectOps).not.toThrow();

      // Calling a method that needs the token should throw
      await expect(sdk.physicalObjectOps.getKinds()).rejects.toThrow('User token not set');
    });
  });
});
