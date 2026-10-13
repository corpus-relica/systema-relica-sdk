/**
 * State Lifecycle Operations Tests
 *
 * Tests for State.transitionState / exitState delegation to the archivist
 * method runtime. Archivist registered these methods on State in
 * corpus-relica/systema-relica#704.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

/** Test UIDs */
const FROM_STATE_UID = 87001;
const TO_STATE_UID = 87002;
const VIA_OCCURRENCE_UID = 44001;
const MOCK_FACT_UIDS = [77001, 77002];

describe('StateOperations - Lifecycle', () => {
  function createSdk() {
    const mockPortalClient = createTestPortalClient({
      invokeMethodResult: {
        success: true,
        data: {
          createdFacts: MOCK_FACT_UIDS,
        },
      },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    return { sdk, mockPortalClient };
  }

  describe('transitionState()', () => {
    it('should delegate to transitionState with toStateUid (existing entity, NOT a kind)', async () => {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.states.transitionState(
        FROM_STATE_UID,
        TO_STATE_UID,
        VIA_OCCURRENCE_UID
      );

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(FROM_STATE_UID);
      expect(methodName).toBe('transitionState');
      expect(params.toStateUid).toBe(TO_STATE_UID);
      expect(params.toStateKindUid).toBeUndefined();
      expect(params.viaOccurrenceUid).toBe(VIA_OCCURRENCE_UID);
      expect(params.atMs).toBeUndefined();
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.toStateUid).toBe(TO_STATE_UID);
      expect(result.factUids).toEqual(MOCK_FACT_UIDS);
    });

    it('should forward atMs when provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const AT = 1700000000000;

      await sdk.states.transitionState(FROM_STATE_UID, TO_STATE_UID, VIA_OCCURRENCE_UID, AT);

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.atMs).toBe(AT);
    });
  });

  describe('transitionStateAt() — composed enterState + transitionState', () => {
    it('should call enterState then transitionState and merge fact UIDs', async () => {
      const PO_UID = 10001;
      const TO_KIND_UID = 790125;
      const NEW_STATE_UID = 87099;
      const ENTER_FACTS = [78001, 78002];
      const TRANSITION_FACTS = [78003, 78004, 78005];

      // Mock keyed by archivist method name; enterState returns the new
      // state UID inline, transitionState returns its own factUids.
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          enterState: {
            success: true,
            data: { entityUid: NEW_STATE_UID, createdFacts: ENTER_FACTS },
          },
          transitionState: {
            success: true,
            data: { createdFacts: TRANSITION_FACTS },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.transitionStateAt(
        FROM_STATE_UID,
        PO_UID,
        TO_KIND_UID,
        VIA_OCCURRENCE_UID,
        1700000000000
      );

      expect(result.toStateUid).toBe(NEW_STATE_UID);
      expect(result.factUids).toEqual([...ENTER_FACTS, ...TRANSITION_FACTS]);

      // Verify both archivist methods were invoked in order
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);

      const [, enterEntity, enterMethod, enterParams] = calls[0].args;
      expect(enterEntity).toBe(PO_UID);
      expect(enterMethod).toBe('enterState');
      expect(enterParams.stateKindUid).toBe(TO_KIND_UID);

      const [, transitionEntity, transitionMethod, transitionParams] = calls[1].args;
      expect(transitionEntity).toBe(FROM_STATE_UID);
      expect(transitionMethod).toBe('transitionState');
      expect(transitionParams.toStateUid).toBe(NEW_STATE_UID);
      expect(transitionParams.viaOccurrenceUid).toBe(VIA_OCCURRENCE_UID);
      expect(transitionParams.atMs).toBe(1700000000000);
    });
  });

  describe('exitState()', () => {
    it('should dispatch exitState with no optional params', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.states.exitState(FROM_STATE_UID);

      const [, entityUid, methodName, params, , options] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(FROM_STATE_UID);
      expect(methodName).toBe('exitState');
      expect(params.atMs).toBeUndefined();
      expect(params.viaOccurrenceUid).toBeUndefined();
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });
    });

    it('should forward atMs only', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const AT = 1700000000000;

      await sdk.states.exitState(FROM_STATE_UID, { atMs: AT });

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.atMs).toBe(AT);
      expect(params.viaOccurrenceUid).toBeUndefined();
    });

    it('should forward viaOccurrenceUid only', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.states.exitState(FROM_STATE_UID, { viaOccurrenceUid: VIA_OCCURRENCE_UID });

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.atMs).toBeUndefined();
      expect(params.viaOccurrenceUid).toBe(VIA_OCCURRENCE_UID);
    });

    it('should forward both atMs and viaOccurrenceUid together', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const AT = 1700000000000;

      await sdk.states.exitState(FROM_STATE_UID, {
        atMs: AT,
        viaOccurrenceUid: VIA_OCCURRENCE_UID,
      });

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.atMs).toBe(AT);
      expect(params.viaOccurrenceUid).toBe(VIA_OCCURRENCE_UID);
    });
  });
});
