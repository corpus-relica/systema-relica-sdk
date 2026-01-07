/**
 * Physical Objects Domain Tests
 *
 * TDD tests for PhysicalObjectsDomain methods
 */

import { PhysicalObjectsDomain } from '../physical-objects';
import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import { createTestPortalClient, createTestCacheAdapter, createTestPubSubAdapter } from '../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../core/backend-sdk';
import {
  PHYSICAL_OBJECT_KINDS,
  PUMP_KIND,
  VALVE_KIND,
  TEMPERATURE_ASPECT_KIND,
  TEST_USER_TOKEN,
} from '../../__tests__/fixtures/entities';

describe('PhysicalObjectsDomain', () => {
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
      const result = await sdk.physicalObjects.getKinds();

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
      const result = await sdk.physicalObjects.getKinds();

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
      await sdk.physicalObjects.getKinds();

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
      const result = await sdk.physicalObjects.getKinds();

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
      const result = await sdk.physicalObjects.getKind(PUMP_KIND._uid);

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
      await expect(sdk.physicalObjects.getKind(999999)).rejects.toThrow('Physical Object kind not found');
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
      await expect(sdk.physicalObjects.getKind(TEMPERATURE_ASPECT_KIND._uid)).rejects.toThrow(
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
      const result = await sdk.physicalObjects.getKind(VALVE_KIND._uid);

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
      const result = await sdk.physicalObjects.createKind(newKindData);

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
      const result = await sdk.physicalObjects.createKind(newKindData);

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
      await expect(sdk.physicalObjects.createKind({ name: '' })).rejects.toThrow('Name is required');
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
      await sdk.physicalObjects.createKind(newKindData);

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
      const result = await sdk.physicalObjects.createKind(newKindData);

      // Assert - verify entity structure
      expect(result).toHaveProperty('_uid');
      expect(result).toHaveProperty('name');
      expect(result).toHaveProperty('_taxonomy');
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(typeof result._uid).toBe('number');
      expect(result.name).toEqual({ value: 'Structured Kind' });
    });
  });

  describe('SDK Integration', () => {
    it('should be accessible via sdk.physicalObjects', () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act & Assert - verify physicalObjects property exists
      expect(sdk.physicalObjects).toBeDefined();
      expect(sdk.physicalObjects).toBeInstanceOf(PhysicalObjectsDomain);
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
      expect(typeof sdk.physicalObjects.getKinds).toBe('function');
      expect(typeof sdk.physicalObjects.getKind).toBe('function');
      expect(typeof sdk.physicalObjects.createKind).toBe('function');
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
      const result = await sdk.physicalObjects.getKinds();

      // Assert - returns raw facts
      expect(result).toHaveLength(2);
      expect(result[0].lh_object_uid).toBe(100001);
      expect(result[0].lh_object_name).toBe('Pump');
      expect(result[1].lh_object_uid).toBe(100003);
      expect(result[1].lh_object_name).toBe('Valve');
    });

    it('should throw error if userToken not set before accessing physicalObjects', () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub);

      // Act & Assert - accessing physicalObjects should throw
      expect(() => sdk.physicalObjects).toThrow('User token not set');
    });
  });
});
