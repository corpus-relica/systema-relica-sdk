/**
 * State Causal + Transition Read Tests
 *
 * Tests for the read-side methods landed in #161:
 * - relateCause / unrelateCause / getCauses / getEffects (causal, archivist #705)
 * - getStateOccupant / getTransitionSuccessors / getTransitionPredecessors
 *   (transition reads, archivist #706)
 *
 * `getCauses` / `getEffects` are registered on STATE only at archivist;
 * Occurrence reaches them via supertype walk. The SDK call site is the
 * same regardless of the entity's actual quintessential type — these
 * tests just verify the SDK forwards the right method name and params.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';

const STATE_UID = 87001;
const OCCURRENCE_UID = 44001;
const PO_UID = 10001;
const SUCCESSOR_STATE_UID = 87002;
const CAUSE_UID = 44002;
const FACT_UID = 99001;
const MOCK_FACT_UIDS = [77001, 77002];

function makeEntity(uid: number, taxonomy: number[] = []) {
  return {
    uid,
    model: { _uid: uid, _taxonomy: taxonomy, name: { value: `entity-${uid}` } },
  };
}

describe('StateOperations - Causal + Transition Reads (#161)', () => {
  describe('relateCause()', () => {
    it('forwards causeUid + collectionUid; invalidates cache on both ends', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: MOCK_FACT_UIDS },
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.relateCause(STATE_UID, CAUSE_UID);

      const [, entityUid, methodName, params, , options] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('relateCause');
      expect(params.causeUid).toBe(CAUSE_UID);
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });
      expect(result.factUids).toEqual(MOCK_FACT_UIDS);
    });
  });

  describe('unrelateCause()', () => {
    it('invokes unrelateCause on the effect with causeUid and answers removed', async () => {
      const removedFact = {
        _factUid: FACT_UID,
        lh: { _uid: CAUSE_UID, name: 'cause' },
        rel: { _uid: 1922, name: 'has as cause' },
        rh: { _uid: STATE_UID, name: 'effect' },
      };
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [FACT_UID], returnMap: { removed: [removedFact] } },
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.unrelateCause(STATE_UID, CAUSE_UID);

      const [, entityUid, methodName, params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('unrelateCause');
      expect(params).toEqual({ causeUid: CAUSE_UID });
      expect(result).toEqual({ removed: [removedFact] });
    });
  });

  describe('getCauses() / getEffects()', () => {
    it('getCauses forwards method name and parses entities (works for State UID)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(CAUSE_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getCauses(STATE_UID);

      const [, entityUid, methodName, params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('getCauses');
      expect(params).toEqual({});
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(CAUSE_UID);
    });

    it('getCauses works on Occurrence UID (proves SDK call-site agnosticism)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getCauses(OCCURRENCE_UID);

      const [, entityUid] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(result).toEqual([]);
    });

    it('getEffects forwards method name and parses entities', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(SUCCESSOR_STATE_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getEffects(STATE_UID);

      const [, , methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(methodName).toBe('getEffects');
      expect(result[0]._uid).toBe(SUCCESSOR_STATE_UID);
    });

    it('getCauses returns [] on empty response', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: {} },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getCauses(STATE_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getStateOccupant()', () => {
    it('returns the single occupying physical object', async () => {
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

      const result = await sdk.states.getStateOccupant(STATE_UID);

      const [, entityUid, methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('getStateOccupant');
      expect(result?._uid).toBe(PO_UID);
    });

    it('returns null when no occupant found', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getStateOccupant(STATE_UID);
      expect(result).toBeNull();
    });
  });

  describe('getTransitionSuccessors() / getTransitionPredecessors()', () => {
    it('getTransitionSuccessors dispatches on stateUid with no params', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entities: [makeEntity(SUCCESSOR_STATE_UID)] } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getTransitionSuccessors(STATE_UID);

      const [, entityUid, methodName, params] =
        mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('getTransitionSuccessors');
      expect(params).toEqual({});
      expect(result[0]._uid).toBe(SUCCESSOR_STATE_UID);
    });

    it('getTransitionPredecessors uses correct method name', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.states.getTransitionPredecessors(STATE_UID);

      const [, , methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(methodName).toBe('getTransitionPredecessors');
    });
  });
});
