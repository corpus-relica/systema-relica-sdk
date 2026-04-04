/**
 * Physical Object Connection Operations Tests
 *
 * TDD tests for connection operations using relation UID 1487 ("is connected with")
 * Tests symmetric relationships between physical entities.
 */

import { PhysicalObjectOperations } from '../physical-object-operations';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

// Relation UID for "is connected with" (symmetric relation)
const CONNECTED_TO = 1487;

// Test entity UIDs
const ENTITY_A_UID = 10001;
const ENTITY_B_UID = 10002;
const ENTITY_C_UID = 10003;
const ENTITY_D_UID = 10004;

describe('PhysicalObjectOperations - Connection Operations', () => {
  describe('connect()', () => {
    it('should call portal.invokeMethod with correct arguments', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: {
            createdFacts: [90001],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      await sdk.physicalObjectOps.connect(ENTITY_A_UID, ENTITY_B_UID);

      // Assert
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(ENTITY_A_UID);
      expect(calls[0].args[2]).toBe('connect');
      expect(calls[0].args[3]).toEqual({
        targetUid: ENTITY_B_UID,
        collectionUid: 100,
      });
    });
  });

  describe('disconnect()', () => {
    it('should call invokeMethod with correct disconnect params', async () => {
      const FACT_UID = 99001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [FACT_UID] },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.disconnect(FACT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(730044); // QuintessentialTypes.PHYSICAL_OBJECT
      expect(calls[0].args[2]).toBe('disconnect');
      expect(calls[0].args[3]).toEqual({ factUid: FACT_UID });
    });
  });

  describe('areConnected()', () => {
    it('should return true when entities are directly connected', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [{ _uid: ENTITY_B_UID, name: { value: 'Entity B' }, _taxonomy: [] }],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.areConnected(
        ENTITY_A_UID,
        ENTITY_B_UID
      );

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when entities are not connected', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [], // No connections
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.areConnected(
        ENTITY_A_UID,
        ENTITY_B_UID
      );

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when connections array is undefined', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            // connections property missing
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.areConnected(
        ENTITY_A_UID,
        ENTITY_B_UID
      );

      // Assert
      expect(result).toBe(false);
    });
  });

  describe('getConnections()', () => {
    it('should return direct connections (depth 1)', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              { _uid: ENTITY_B_UID, name: { value: 'Entity B' }, _taxonomy: [] },
              { _uid: ENTITY_C_UID, name: { value: 'Entity C' }, _taxonomy: [] },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID);

      // Assert
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(ENTITY_B_UID);
      expect(result[1]._uid).toBe(ENTITY_C_UID);
    });

    it('should filter by kind when kindUid specified', async () => {
      // Arrange
      const PUMP_KIND_UID = 100001;
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              {
                _uid: ENTITY_B_UID,
                name: { value: 'Entity B (Pump)' },
                _taxonomy: [PUMP_KIND_UID],
              },
              {
                _uid: ENTITY_C_UID,
                name: { value: 'Entity C (Valve)' },
                _taxonomy: [100003],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID, {
        kindUid: PUMP_KIND_UID,
      });

      // Assert - only pump should be returned
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(ENTITY_B_UID);
    });

    it('should return empty array when no connections exist', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID);

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should detect and prevent circular connections', async () => {
      // Arrange - A → B → C → A (circular)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              {
                _uid: ENTITY_B_UID,
                name: { value: 'Entity B' },
                _taxonomy: [],
                connections: [
                  {
                    _uid: ENTITY_C_UID,
                    name: { value: 'Entity C' },
                    _taxonomy: [],
                    connections: [
                      // Circular reference back to A
                      { _uid: ENTITY_A_UID, name: { value: 'Entity A' }, _taxonomy: [] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID, {
        depth: 3,
      });

      // Assert - should only return B and C, not duplicate A
      expect(result).toHaveLength(2);
      expect(result.map((e) => e._uid)).toContain(ENTITY_B_UID);
      expect(result.map((e) => e._uid)).toContain(ENTITY_C_UID);
      expect(result.map((e) => e._uid)).not.toContain(ENTITY_A_UID);
    });
  });

  describe('getMutualConnections()', () => {
    it('should return entities connected to both inputs', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              { _uid: ENTITY_C_UID, name: { value: 'Entity C' }, _taxonomy: [] },
              { _uid: ENTITY_D_UID, name: { value: 'Entity D' }, _taxonomy: [] },
            ],
          },
          [ENTITY_B_UID]: {
            _uid: ENTITY_B_UID,
            name: { value: 'Entity B' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              { _uid: ENTITY_C_UID, name: { value: 'Entity C' }, _taxonomy: [] },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getMutualConnections(
        ENTITY_A_UID,
        ENTITY_B_UID
      );

      // Assert - C is connected to both A and B
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(ENTITY_C_UID);
    });

    it('should return empty array when no mutual connections', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              { _uid: ENTITY_C_UID, name: { value: 'Entity C' }, _taxonomy: [] },
            ],
          },
          [ENTITY_B_UID]: {
            _uid: ENTITY_B_UID,
            name: { value: 'Entity B' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              { _uid: ENTITY_D_UID, name: { value: 'Entity D' }, _taxonomy: [] },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getMutualConnections(
        ENTITY_A_UID,
        ENTITY_B_UID
      );

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should handle entity with no connections', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [ENTITY_A_UID]: {
            _uid: ENTITY_A_UID,
            name: { value: 'Entity A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [],
          },
          [ENTITY_B_UID]: {
            _uid: ENTITY_B_UID,
            name: { value: 'Entity B' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            connections: [
              { _uid: ENTITY_C_UID, name: { value: 'Entity C' }, _taxonomy: [] },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act
      const result = await sdk.physicalObjectOps.getMutualConnections(
        ENTITY_A_UID,
        ENTITY_B_UID
      );

      // Assert
      expect(result).toEqual([]);
    });
  });
});
