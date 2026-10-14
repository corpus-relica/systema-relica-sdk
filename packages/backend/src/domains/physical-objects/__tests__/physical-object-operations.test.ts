/**
 * Physical Objects Domain Tests
 *
 * TDD tests for PhysicalObjectOperations methods
 */

import { PhysicalObjectOperations } from '../physical-object-operations';
import { QuintessentialTypes, IS_SPECIALIZATION_OF, AuthenticationError } from '@corpus-relica/sdk-protocol';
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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getKind(PUMP_KIND._uid);

      // Assert
      expect(result).toEqual(PUMP_KIND);
      expect(result._uid).toBe(PUMP_KIND._uid);
      expect(result.name).toEqual({ value: 'Pump' });

      // Verify invokeMethod('getEntity') was called
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(PUMP_KIND._uid);
      expect(calls[0].args[2]).toBe('getEntity');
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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getKind(VALVE_KIND._uid);

      // Assert - verify taxonomy validation
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(result._taxonomy).toContain(730044); // Explicit UID check
    });
  });

  describe('createKind()', () => {
    it('should call invokeMethod with correct createKind params', async () => {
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

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [100005]: createdKind,
        },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: {
              createdFacts: [99001],
              entityUid: 100005,
            },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.createKind(newKindData);

      // Assert
      expect(result).toEqual(createdKind);
      expect(result._uid).toBe(100005);

      // Verify invokeMethod was called: createKind + getEntity readback
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toEqual({
        name: 'Centrifugal Pump',
        supertypeUid: QuintessentialTypes.PHYSICAL_OBJECT,
        description: 'A pump using centrifugal force',
      });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
    });

    it('should create a kind with only name (no description in params)', async () => {
      // Arrange
      const createdKind = {
        _uid: 100006,
        name: { value: 'Generic Pump' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100006],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [100006]: createdKind,
        },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99002], entityUid: 100006 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.createKind({ name: 'Generic Pump' });

      // Assert
      expect(result).toEqual(createdKind);

      // Verify no description in params
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3]).not.toHaveProperty('description');
    });

    it('should throw error when name is missing', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act & Assert
      await expect(sdk.physicalObjectOps.createKind({ name: '' })).rejects.toThrow('Name is required');
    });

    it('should dispatch on PHYSICAL_OBJECT quintessential type', async () => {
      // Arrange
      const createdKind = {
        _uid: 100007,
        name: { value: 'Test Kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100007],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [100007]: createdKind,
        },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99003], entityUid: 100007 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      await sdk.physicalObjectOps.createKind({ name: 'Test Kind' });

      // Assert - verify dispatch entity is PHYSICAL_OBJECT (first call is createKind)
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(730044); // PHYSICAL_OBJECT
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toHaveProperty('supertypeUid', 730044);
    });

    it('should return entity with proper structure from resolution layer', async () => {
      // Arrange
      const createdKind = {
        _uid: 100008,
        name: { value: 'Structured Kind' },
        description: { value: 'A well-structured kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100008],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [100008]: createdKind,
        },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99004], entityUid: 100008 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.createKind({
        name: 'Structured Kind',
        description: 'A well-structured kind',
      });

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.get(200001);

      // Assert
      expect(result).toEqual(pumpInstance);
      expect(result._uid).toBe(200001);
      expect(result.name).toEqual({ value: 'Pump #1' });
      expect(result.position).toBeDefined();
      expect(result.dimensions).toBeDefined();

      // Verify invokeMethod('getEntity') was called
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(200001);
      expect(calls[0].args[2]).toBe('getEntity');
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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getByKind(PUMP_KIND._uid, { offset: 1, limit: 2 });

      // Assert - should return items 2 and 3
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(200002);
      expect(result[1]._uid).toBe(200003);
    });
  });

  describe('create()', () => {
    it('should call invokeMethod with correct create params', async () => {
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

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [200005]: createdInstance,
        },
        invokeMethodResults: {
          create: {
            success: true,
            data: { createdFacts: [99010], entityUid: 200005 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.create(newInstanceData);

      // Assert
      expect(result).toEqual(createdInstance);
      expect(result._uid).toBe(200005);

      // Verify invokeMethod was called: create + getEntity readback
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);
      expect(calls[0].args[1]).toBe(PUMP_KIND._uid); // dispatch on kindUid
      expect(calls[0].args[2]).toBe('create');
      expect(calls[0].args[3]).toEqual({
        name: 'Pump #5',
        kindUid: PUMP_KIND._uid,
        description: 'New centrifugal pump for coolant system',
      });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
    });

    it('should create an instance with only name (no description passed to runtime)', async () => {
      // Arrange
      const createdInstance = {
        _uid: 200010,
        name: { value: 'Valve #10' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, VALVE_KIND._uid, 200010],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [200010]: createdInstance,
        },
        invokeMethodResults: {
          create: {
            success: true,
            data: { createdFacts: [99011], entityUid: 200010 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.create({
        kindUid: VALVE_KIND._uid,
        name: 'Valve #10',
      });

      // Assert
      expect(result).toEqual(createdInstance);
      expect(result.description).toBeUndefined();
      const [createCall] = mockPortalClient.getCallsTo('invokeMethod');
      expect(createCall.args[3]).toEqual({ name: 'Valve #10', kindUid: VALVE_KIND._uid });
    });

    it('should throw error when name is missing', async () => {
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();
      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      await expect(
        sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: '' })
      ).rejects.toThrow('Name is required');
    });

    it('should throw error when name is whitespace only', async () => {
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();
      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      await expect(
        sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: '   ' })
      ).rejects.toThrow('Name is required');
    });

    it('should dispatch on the kindUid', async () => {
      // Arrange
      const createdInstance = {
        _uid: 200011,
        name: { value: 'Test Instance' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200011],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [200011]: createdInstance,
        },
        invokeMethodResults: {
          create: {
            success: true,
            data: { createdFacts: [99012], entityUid: 200011 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();
      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      await sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: 'Test Instance' });

      // Assert - dispatch entity is the kindUid (first call is create)
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(PUMP_KIND._uid);
      expect(calls[0].args[2]).toBe('create');
    });

    it('should return entity with proper structure from resolution layer', async () => {
      // Arrange
      const createdInstance = {
        _uid: 200012,
        name: { value: 'Structured Instance' },
        description: { value: 'A well-structured instance' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, PUMP_KIND._uid, 200012],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [200012]: createdInstance,
        },
        invokeMethodResults: {
          create: {
            success: true,
            data: { createdFacts: [99013], entityUid: 200012 },
          },
        },
      });

      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();
      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.create({
        kindUid: PUMP_KIND._uid,
        name: 'Structured Instance',
        description: 'A well-structured instance',
      });

      // Assert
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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act & Assert - verify physicalObjects property exists
      expect(sdk.physicalObjectOps).toBeDefined();
      expect(sdk.physicalObjectOps).toBeInstanceOf(PhysicalObjectOperations);
    });

    it('should have all expected methods', () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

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

      // Calling a method that needs the token should throw AuthenticationError
      await expect(sdk.physicalObjectOps.getKinds()).rejects.toThrow(AuthenticationError);
    });
  });
});
