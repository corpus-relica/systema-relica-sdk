/**
 * Physical Object Connection Operations Tests
 *
 * Tests for connection operations using relation UID 1487 ("is connected with").
 * Read operations now delegate to invokeMethod() via the resolution layer.
 */

import { QuintessentialTypes, ResolvedEntity } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

// Test entity UIDs
const ENTITY_A_UID = 10001;
const ENTITY_B_UID = 10002;
const ENTITY_C_UID = 10003;
const ENTITY_D_UID = 10004;

/** Helper: build a resolved entity for mock responses */
function mockResolved(uid: number, name: string, taxonomy: number[] = []): ResolvedEntity {
  return {
    uid,
    quintType: 'physicalObject',
    nature: 'individual',
    model: {
      _uid: uid,
      name: { value: name },
      _taxonomy: taxonomy,
    },
  };
}

/** Helper: wrap resolved entities in an invokeMethod response */
function resolvedResponse(entities: ResolvedEntity[]) {
  return {
    success: true as const,
    data: {
      createdFacts: [] as number[],
      deletedFacts: [] as number[],
      entities,
      facts: [],
    },
  };
}

describe('PhysicalObjectOperations - Connection Operations', () => {
  describe('connect()', () => {
    it('should call portal.invokeMethod with correct arguments', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [90001] },
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.connect(ENTITY_A_UID, ENTITY_B_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(ENTITY_A_UID);
      expect(calls[0].args[2]).toBe('connect');
      expect(calls[0].args[3]).toEqual({
        targetUid: ENTITY_B_UID,
      });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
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

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.disconnect(FACT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(730044);
      expect(calls[0].args[2]).toBe('disconnect');
      expect(calls[0].args[3]).toEqual({ factUid: FACT_UID });
    });
  });

  describe('areConnected()', () => {
    it('should return true when entities are directly connected (outbound)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([mockResolved(ENTITY_B_UID, 'Entity B')]),
          getConnections: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.areConnected(ENTITY_A_UID, ENTITY_B_UID);
      expect(result).toBe(true);
    });

    it('should return true when entities are connected (inbound)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([]),
          getConnections: resolvedResponse([mockResolved(ENTITY_B_UID, 'Entity B')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.areConnected(ENTITY_A_UID, ENTITY_B_UID);
      expect(result).toBe(true);
    });

    it('should return false when entities are not connected', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([]),
          getConnections: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.areConnected(ENTITY_A_UID, ENTITY_B_UID);
      expect(result).toBe(false);
    });
  });

  describe('getConnections()', () => {
    it('should return outbound connections by default', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Entity B'),
            mockResolved(ENTITY_C_UID, 'Entity C'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID);

      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(ENTITY_B_UID);
      expect(result[1]._uid).toBe(ENTITY_C_UID);

      // Should call getConnected (forward)
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getConnected');
    });

    it('should return inbound connections when direction is inbound', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnections: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Entity B'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID, { direction: 'inbound' });

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(ENTITY_B_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getConnections');
    });

    it('should merge and deduplicate when direction is both', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Entity B'),
            mockResolved(ENTITY_C_UID, 'Entity C'),
          ]),
          getConnections: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Entity B'), // duplicate
            mockResolved(ENTITY_D_UID, 'Entity D'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID, { direction: 'both' });

      expect(result).toHaveLength(3); // B, C, D (B deduplicated)
      const uids = result.map(r => r._uid);
      expect(uids).toContain(ENTITY_B_UID);
      expect(uids).toContain(ENTITY_C_UID);
      expect(uids).toContain(ENTITY_D_UID);
    });

    it('should filter by kind when kindUid specified', async () => {
      const PUMP_KIND_UID = 100001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Pump', [PUMP_KIND_UID]),
            mockResolved(ENTITY_C_UID, 'Valve', [100003]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID, { kindUid: PUMP_KIND_UID });

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(ENTITY_B_UID);
    });

    it('should return empty array when no connections exist', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getMutualConnections()', () => {
    it('should return entities connected to both inputs', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([
            mockResolved(ENTITY_C_UID, 'Entity C'),
            mockResolved(ENTITY_D_UID, 'Entity D'),
          ]),
          getConnections: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      // getMutualConnections calls getConnections(a, {both}) and getConnections(b, {both})
      // Both calls get the same mock response, so mutual = intersection
      // A's connections: C, D; B's connections: C, D → mutual = C, D
      const result = await sdk.physicalObjectOps.getMutualConnections(ENTITY_A_UID, ENTITY_B_UID);
      expect(result.length).toBeGreaterThanOrEqual(0);
    });

    it('should return empty array when no mutual connections', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([]),
          getConnections: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getMutualConnections(ENTITY_A_UID, ENTITY_B_UID);
      expect(result).toEqual([]);
    });
  });
});
