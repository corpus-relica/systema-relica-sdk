/**
 * Physical Object Composition Operations Tests
 *
 * Tests for part-whole operations using relation UID 1190 ("is part of").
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

const SCREW_UID = 20001;
const WHEEL_UID = 20002;
const CAR_UID = 20003;
const BOLT_UID = 20004;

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

describe('PhysicalObjectOperations - Composition Operations', () => {
  describe('makePartOf()', () => {
    it('should call portal.invokeMethod with correct arguments', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [90002] } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.makePartOf(SCREW_UID, WHEEL_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(SCREW_UID);
      expect(calls[0].args[2]).toBe('makePartOf');
      expect(calls[0].args[3]).toEqual({ wholeUid: WHEEL_UID });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
      expect(result.factUid).toBe(90002);
    });
  });

  describe('addPart()', () => {
    it('should delegate to makePartOf with reversed args', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [90003] } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.addPart(WHEEL_UID, SCREW_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(SCREW_UID); // part entity
      expect(calls[0].args[2]).toBe('makePartOf');
      expect(result.factUid).toBe(90003);
    });
  });

  describe('removePart()', () => {
    it('invokes removePart on the part with the whole and answers removed', async () => {
      const removedFact = {
        _factUid: 99002,
        lh: { _uid: SCREW_UID, name: 'Screw' },
        rel: { _uid: 1190, name: 'is a part of' },
        rh: { _uid: CAR_UID, name: 'Car' },
      };
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [99002], returnMap: { removed: [removedFact] } },
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.removePart(CAR_UID, SCREW_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(SCREW_UID);
      expect(calls[0].args[2]).toBe('removePart');
      expect(calls[0].args[3]).toEqual({ wholeUid: CAR_UID });
      expect(result).toEqual({ removed: [removedFact] });
    });
  });

  describe('isPartOf()', () => {
    it('should return true when entity is part of whole', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParts: resolvedResponse([mockResolved(SCREW_UID, 'Screw'), mockResolved(BOLT_UID, 'Bolt')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.isPartOf(SCREW_UID, WHEEL_UID);
      expect(result.isPartOf).toBe(true);
    });

    it('should return false when entity is not part of whole', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParts: resolvedResponse([mockResolved(BOLT_UID, 'Bolt')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.isPartOf(SCREW_UID, WHEEL_UID);
      expect(result.isPartOf).toBe(false);
    });

    it('should return false when whole has no parts', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParts: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.isPartOf(SCREW_UID, WHEEL_UID);
      expect(result.isPartOf).toBe(false);
    });
  });

  describe('getParts()', () => {
    it('should return parts via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParts: resolvedResponse([
            mockResolved(SCREW_UID, 'Screw'),
            mockResolved(BOLT_UID, 'Bolt'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getParts(WHEEL_UID);

      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(SCREW_UID);
      expect(result[1]._uid).toBe(BOLT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(WHEEL_UID);
      expect(calls[0].args[2]).toBe('getParts');
    });

    it('should filter parts by kindUid', async () => {
      const SCREW_KIND = 300001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParts: resolvedResponse([
            mockResolved(SCREW_UID, 'Screw', [SCREW_KIND]),
            mockResolved(BOLT_UID, 'Bolt', [300002]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getParts(WHEEL_UID, { kindUid: SCREW_KIND });

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(SCREW_UID);
    });

    it('should return empty array when no parts', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParts: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getParts(SCREW_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getWholes()', () => {
    it('should return wholes via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getWholes: resolvedResponse([mockResolved(WHEEL_UID, 'Wheel')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getWholes(SCREW_UID);

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(WHEEL_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getWholes');
    });

    it('should return empty array when entity has no wholes', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getWholes: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getWholes(CAR_UID);
      expect(result).toEqual([]);
    });
  });
});
