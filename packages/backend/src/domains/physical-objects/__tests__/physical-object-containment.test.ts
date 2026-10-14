/**
 * Physical Object Containment Operations Tests
 *
 * Tests for containment operations using relation UID 4692 ("is contained in").
 * Read operations delegate to invokeMethod() via the resolution layer.
 */

import { QuintessentialTypes, ResolvedEntity } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const TOOL_UID = 30001;
const DRAWER_UID = 30002;
const CABINET_UID = 30003;
const HAMMER_UID = 30004;

function mockResolved(uid: number, name: string, taxonomy: number[] = []): ResolvedEntity {
  return {
    uid,
    quintType: 'physicalObject',
    nature: 'individual',
    model: { _uid: uid, name: { value: name }, _taxonomy: taxonomy },
  };
}

function resolvedResponse(entities: ResolvedEntity[]) {
  return {
    success: true as const,
    data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities, facts: [] },
  };
}

describe('PhysicalObjectOperations - Containment Operations', () => {
  describe('putIn()', () => {
    it('should call portal.invokeMethod with correct arguments', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [90004] } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.putIn(DRAWER_UID, TOOL_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(TOOL_UID); // item entity
      expect(calls[0].args[2]).toBe('putIn');
      expect(calls[0].args[3]).toEqual({ containerUid: DRAWER_UID });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
      expect(result.factUid).toBe(90004);
    });
  });

  describe('putInto()', () => {
    it('should delegate to putIn with reversed args', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [90005] } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.putInto(TOOL_UID, DRAWER_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(TOOL_UID);
      expect(calls[0].args[2]).toBe('putIn');
      expect(result.factUid).toBe(90005);
    });
  });

  describe('takeOut()', () => {
    it('invokes takeOut on the item with the container and answers removed', async () => {
      const removedFact = {
        _factUid: 99003,
        lh: { _uid: TOOL_UID, name: 'Tool' },
        rel: { _uid: 4692, name: 'is contained in' },
        rh: { _uid: DRAWER_UID, name: 'Drawer' },
      };
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [99003], returnMap: { removed: [removedFact] } },
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.takeOut(DRAWER_UID, TOOL_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(TOOL_UID);
      expect(calls[0].args[2]).toBe('takeOut');
      expect(calls[0].args[3]).toEqual({ containerUid: DRAWER_UID });
      expect(result).toEqual({ removed: [removedFact] });
    });
  });

  describe('contains()', () => {
    it('should return true when container contains item', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContained: resolvedResponse([mockResolved(TOOL_UID, 'Tool'), mockResolved(HAMMER_UID, 'Hammer')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.contains(DRAWER_UID, TOOL_UID);
      expect(result.contains).toBe(true);
    });

    it('should return false when container does not contain item', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContained: resolvedResponse([mockResolved(HAMMER_UID, 'Hammer')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.contains(DRAWER_UID, TOOL_UID);
      expect(result.contains).toBe(false);
    });
  });

  describe('getContents()', () => {
    it('should return contents via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContained: resolvedResponse([
            mockResolved(TOOL_UID, 'Tool'),
            mockResolved(HAMMER_UID, 'Hammer'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getContents(DRAWER_UID);

      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(TOOL_UID);
      expect(result[1]._uid).toBe(HAMMER_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getContained');
    });

    it('should filter contents by kindUid', async () => {
      const TOOL_KIND = 400001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContained: resolvedResponse([
            mockResolved(TOOL_UID, 'Tool', [TOOL_KIND]),
            mockResolved(HAMMER_UID, 'Hammer', [400002]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getContents(DRAWER_UID, { kindUid: TOOL_KIND });

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(TOOL_UID);
    });

    it('should return empty array when container is empty', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContained: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getContents(DRAWER_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getContainers()', () => {
    it('should return containers via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContainers: resolvedResponse([mockResolved(DRAWER_UID, 'Drawer')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getContainers(TOOL_UID);

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(DRAWER_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getContainers');
    });

    it('should return empty array when entity has no containers', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getContainers: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getContainers(CABINET_UID);
      expect(result).toEqual([]);
    });
  });
});
