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
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: PHYSICAL_OBJECT_KINDS,
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKinds();

      // Assert
      expect(result).toHaveLength(4);
      expect(result).toEqual(PHYSICAL_OBJECT_KINDS);

      // Verify Portal API was called correctly
      const calls = mockPortalClient.getCallsTo('classified');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
    });

    it('should return empty array when no kinds exist', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [],
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKinds();

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should use correct PHYSICAL_OBJECT constant', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [PUMP_KIND, VALVE_KIND],
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      await domain.getKinds();

      // Assert - verify the constant value is correct
      const calls = mockPortalClient.getCallsTo('classified');
      expect(calls[0].args[1]).toBe(730044); // PHYSICAL_OBJECT UID
    });

    it('should return kinds with proper structure', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [PUMP_KIND],
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKinds();

      // Assert - verify entity structure
      expect(result[0]).toHaveProperty('_uid');
      expect(result[0]).toHaveProperty('name');
      expect(result[0]).toHaveProperty('_taxonomy');
      expect(result[0]._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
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

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKind(PUMP_KIND._uid);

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

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act & Assert
      await expect(domain.getKind(999999)).rejects.toThrow('Physical Object kind not found');
    });

    it('should throw error when entity is not a Physical Object', async () => {
      // Arrange - TEMPERATURE_ASPECT_KIND is an Aspect, not a Physical Object
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TEMPERATURE_ASPECT_KIND._uid]: TEMPERATURE_ASPECT_KIND,
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act & Assert
      await expect(domain.getKind(TEMPERATURE_ASPECT_KIND._uid)).rejects.toThrow(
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

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKind(VALVE_KIND._uid);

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

      const scaffoldedEntity = {
        _uid: 100005,
        name: { value: 'Centrifugal Pump' },
        description: { value: 'A pump using centrifugal force' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100005],
      };

      const mockPortalClient = createTestPortalClient({
        scaffoldData: scaffoldedEntity,
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.createKind(newKindData);

      // Assert
      expect(result).toEqual(scaffoldedEntity);
      expect(result._uid).toBe(100005);
      expect(result.name).toEqual({ value: 'Centrifugal Pump' });

      // Verify Portal API calls
      const scaffoldCalls = mockPortalClient.getCallsTo('modelScaffold');
      const relateCalls = mockPortalClient.getCallsTo('relate');

      expect(scaffoldCalls).toHaveLength(1);
      expect(scaffoldCalls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(scaffoldCalls[0].args[2]).toMatchObject(newKindData);

      expect(relateCalls).toHaveLength(1);
      expect(relateCalls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(relateCalls[0].args[1]).toBe(100005); // lh_object_uid (new kind)
      expect(relateCalls[0].args[2]).toBe(IS_SPECIALIZATION_OF); // rel_type_uid (1146)
      expect(relateCalls[0].args[3]).toBe(QuintessentialTypes.PHYSICAL_OBJECT); // rh_object_uid (730044)
    });

    it('should create a kind with only name (description optional)', async () => {
      // Arrange
      const newKindData = {
        name: 'Generic Pump',
      };

      const scaffoldedEntity = {
        _uid: 100006,
        name: { value: 'Generic Pump' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100006],
      };

      const mockPortalClient = createTestPortalClient({
        scaffoldData: scaffoldedEntity,
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.createKind(newKindData);

      // Assert
      expect(result).toEqual(scaffoldedEntity);
      expect(result.name).toEqual({ value: 'Generic Pump' });
      expect(result.description).toBeUndefined();
    });

    it('should throw error when name is missing', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient();
      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act & Assert
      await expect(domain.createKind({ name: '' })).rejects.toThrow('Name is required');
    });

    it('should create IS_SPECIALIZATION_OF relation to PHYSICAL_OBJECT', async () => {
      // Arrange
      const newKindData = {
        name: 'Test Kind',
      };

      const scaffoldedEntity = {
        _uid: 100007,
        name: { value: 'Test Kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100007],
      };

      const mockPortalClient = createTestPortalClient({
        scaffoldData: scaffoldedEntity,
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      await domain.createKind(newKindData);

      // Assert - verify IS_SPECIALIZATION_OF fact created
      const relateCalls = mockPortalClient.getCallsTo('relate');
      expect(relateCalls).toHaveLength(1);

      const [userToken, lhUid, relTypeUid, rhUid] = relateCalls[0].args;
      expect(userToken).toBe(TEST_USER_TOKEN);
      expect(lhUid).toBe(100007); // New kind UID
      expect(relTypeUid).toBe(1146); // IS_SPECIALIZATION_OF
      expect(rhUid).toBe(730044); // PHYSICAL_OBJECT
    });

    it('should return entity with proper structure', async () => {
      // Arrange
      const newKindData = {
        name: 'Structured Kind',
        description: 'A well-structured kind',
      };

      const scaffoldedEntity = {
        _uid: 100008,
        name: { value: 'Structured Kind' },
        description: { value: 'A well-structured kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100008],
      };

      const mockPortalClient = createTestPortalClient({
        scaffoldData: scaffoldedEntity,
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.createKind(newKindData);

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
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [PUMP_KIND, VALVE_KIND],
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
      expect(result).toHaveLength(2);
      expect(result).toEqual([PUMP_KIND, VALVE_KIND]);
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
