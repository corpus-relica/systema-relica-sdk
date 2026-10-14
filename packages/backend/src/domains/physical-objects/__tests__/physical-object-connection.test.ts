/**
 * Physical Object Connection Operations Tests
 *
 * Tests for connection operations using relation UID 1487 ("is connected with").
 * Only connection assemblies (340022) connect: connect and getConnected run on
 * the assembly, getConnections on any physical object (its assemblies).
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
    it('invokes disconnect on the first end with the other as targetUid', async () => {
      const removedFact = {
        _factUid: 99001,
        lh: { _uid: ENTITY_A_UID, name: 'a' },
        rel: { _uid: 1487, name: 'is connected to' },
        rh: { _uid: ENTITY_B_UID, name: 'b' },
      };
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [99001], returnMap: { removed: [removedFact] } },
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.disconnect(ENTITY_A_UID, ENTITY_B_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(ENTITY_A_UID);
      expect(calls[0].args[2]).toBe('disconnect');
      expect(calls[0].args[3]).toEqual({ targetUid: ENTITY_B_UID });
      expect(result).toEqual({ removed: [removedFact] });
    });

    it('answers removed: [] when the two were not connected', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [], returnMap: { removed: [] } },
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      expect(await sdk.physicalObjectOps.disconnect(ENTITY_A_UID, ENTITY_B_UID)).toEqual({ removed: [] });
    });

    it('invalidates both ends instead of clearing the whole cache', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { returnMap: { removed: [] } } },
      });
      const cache = createTestCacheAdapter();
      const invalidate = jest.spyOn(cache, 'invalidate');
      const clear = jest.spyOn(cache, 'clear');
      const sdk = new RelicaBackendSDK(mockPortalClient, cache, createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.disconnect(ENTITY_A_UID, ENTITY_B_UID);

      expect(invalidate).toHaveBeenCalledWith(ENTITY_A_UID);
      expect(invalidate).toHaveBeenCalledWith(ENTITY_B_UID);
      expect(clear).not.toHaveBeenCalled();
    });
  });

  describe('getConnected()', () => {
    it('invokes getConnected on the assembly and returns what it joins', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Pump'),
            mockResolved(ENTITY_C_UID, 'Pipe'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnected(ENTITY_A_UID);

      expect(result.map(r => r._uid)).toEqual([ENTITY_B_UID, ENTITY_C_UID]);
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(ENTITY_A_UID);
      expect(calls[0].args[2]).toBe('getConnected');
    });

    it('filters by kind when kindUid is given', async () => {
      const PUMP_KIND_UID = 100001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnected: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Pump', [PUMP_KIND_UID]),
            mockResolved(ENTITY_C_UID, 'Pipe', [100003]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnected(ENTITY_A_UID, { kindUid: PUMP_KIND_UID });

      expect(result.map(r => r._uid)).toEqual([ENTITY_B_UID]);
    });
  });

  describe('getConnections()', () => {
    it('invokes getConnections on the object and returns its assemblies', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnections: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Flange'),
            mockResolved(ENTITY_D_UID, 'Coupling'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID);

      expect(result.map(r => r._uid)).toEqual([ENTITY_B_UID, ENTITY_D_UID]);
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(ENTITY_A_UID);
      expect(calls[0].args[2]).toBe('getConnections');
    });

    it('filters by kind when kindUid is given', async () => {
      const FLANGE_KIND_UID = 100005;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnections: resolvedResponse([
            mockResolved(ENTITY_B_UID, 'Flange', [FLANGE_KIND_UID]),
            mockResolved(ENTITY_D_UID, 'Coupling', [100006]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getConnections(ENTITY_A_UID, { kindUid: FLANGE_KIND_UID });

      expect(result.map(r => r._uid)).toEqual([ENTITY_B_UID]);
    });

    it('returns an empty array when nothing connects to it', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getConnections: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      expect(await sdk.physicalObjectOps.getConnections(ENTITY_A_UID)).toEqual([]);
    });
  });
});
