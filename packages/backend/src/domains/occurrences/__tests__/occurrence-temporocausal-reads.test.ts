/**
 * Occurrence Temporocausal Read Tests
 *
 * Tests for the read-side methods landed in #161 on `sdk.occurrences`:
 * - Temporal: getPeriod (4872 multi-hop), getPoint (4800 multi-hop)
 * - Sequence: getSuccessorOccurrences / getPredecessorOccurrences (1388)
 * - Involvement: getInvolvements (forward), getOccurrencesFor (reverse)
 *
 * Both involvement methods require an explicit `involvementRelUid` —
 * pass `IS_INVOLVED_IN` (4767) for the generic view, or a specific
 * subtype. Omission throws.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import { IS_INVOLVED_IN } from '@corpus-relica/sdk-protocol';

const OCCURRENCE_UID = 44001;
const PO_UID = 10001;
const RELATED_OCCURRENCE_UID = 44002;
const PERIOD_UID = 80001;
const POINT_UID = 80002;
const PERFORMER_RELATION_UID = 5644;

function makeEntity(uid: number, taxonomy: number[] = []) {
  return {
    uid,
    model: { _uid: uid, _taxonomy: taxonomy, name: { value: `entity-${uid}` } },
  };
}

describe('OccurrenceOperations - Temporocausal Reads (#161)', () => {
  describe('getPeriod()', () => {
    it('forwards method name with no params; returns extracted entities', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(PERIOD_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getPeriod(OCCURRENCE_UID);

      const [, entityUid, methodName, params] =
        mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(methodName).toBe('getPeriod');
      expect(params).toEqual({});
      expect(result[0]._uid).toBe(PERIOD_UID);
    });

    it('returns [] for unanchored / point-only occurrences (AC #3)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getPeriod(OCCURRENCE_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getPoint()', () => {
    it('forwards method name; returns extracted entities for point-anchored occurrence', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(POINT_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getPoint(OCCURRENCE_UID);

      const [, , methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(methodName).toBe('getPoint');
      expect(result[0]._uid).toBe(POINT_UID);
    });

    it('returns [] for period-anchored occurrence (AC #2 discrimination)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: {} },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getPoint(OCCURRENCE_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getSuccessorOccurrences() / getPredecessorOccurrences()', () => {
    it('getSuccessorOccurrences forwards method name', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(RELATED_OCCURRENCE_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getSuccessorOccurrences(OCCURRENCE_UID);

      const [, entityUid, methodName, params] =
        mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(methodName).toBe('getSuccessorOccurrences');
      expect(params).toEqual({});
      expect(result[0]._uid).toBe(RELATED_OCCURRENCE_UID);
    });

    it('getPredecessorOccurrences forwards method name', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.getPredecessorOccurrences(OCCURRENCE_UID);

      const [, , methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(methodName).toBe('getPredecessorOccurrences');
    });
  });

  describe('getInvolvements()', () => {
    it('forwards involvementRelUid as param', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(PO_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getInvolvements(OCCURRENCE_UID, IS_INVOLVED_IN);

      const [, entityUid, methodName, params] =
        mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(methodName).toBe('getInvolvements');
      expect(params.involvementRelUid).toBe(IS_INVOLVED_IN);
      expect(result[0]._uid).toBe(PO_UID);
    });

    it('forwards a specific involvement subtype unchanged', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.getInvolvements(OCCURRENCE_UID, PERFORMER_RELATION_UID);

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.involvementRelUid).toBe(PERFORMER_RELATION_UID);
    });

    it('throws descriptive error when involvementRelUid is missing (AC #4)', async () => {
      const mockPortalClient = createTestPortalClient();
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await expect(
        sdk.occurrences.getInvolvements(OCCURRENCE_UID, undefined as any)
      ).rejects.toThrow(/involvementRelUid is required/);

      // Should not have hit the portal at all
      expect(mockPortalClient.getCallsTo('invokeMethod')).toHaveLength(0);
    });
  });

  describe('getOccurrencesFor()', () => {
    it('forwards involvementRelUid as param; dispatches on objectUid', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(OCCURRENCE_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getOccurrencesFor(PO_UID, IS_INVOLVED_IN);

      const [, entityUid, methodName, params] =
        mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(PO_UID);
      expect(methodName).toBe('getOccurrencesFor');
      expect(params.involvementRelUid).toBe(IS_INVOLVED_IN);
      expect(result[0]._uid).toBe(OCCURRENCE_UID);
    });

    it('throws descriptive error when involvementRelUid is missing (AC #4)', async () => {
      const mockPortalClient = createTestPortalClient();
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await expect(
        sdk.occurrences.getOccurrencesFor(PO_UID, undefined as any)
      ).rejects.toThrow(/involvementRelUid is required/);

      expect(mockPortalClient.getCallsTo('invokeMethod')).toHaveLength(0);
    });
  });
});
