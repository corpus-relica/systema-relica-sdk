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
const TO_STATE_KIND_UID = 790125;
const VIA_OCCURRENCE_UID = 44001;
const MOCK_NEW_STATE_UID = 87002;
const MOCK_FACT_UIDS = [77001, 77002];

describe('StateOperations - Lifecycle', () => {
  function createSdk() {
    const mockPortalClient = createTestPortalClient({
      invokeMethodResult: {
        success: true,
        data: {
          createdFacts: MOCK_FACT_UIDS,
          entityUid: MOCK_NEW_STATE_UID,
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
    it('should delegate to transitionState with required params', async () => {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.states.transitionState(
        FROM_STATE_UID,
        TO_STATE_KIND_UID,
        VIA_OCCURRENCE_UID
      );

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params] = invokeCalls[0].args;
      expect(entityUid).toBe(FROM_STATE_UID);
      expect(methodName).toBe('transitionState');
      expect(params.toStateKindUid).toBe(TO_STATE_KIND_UID);
      expect(params.viaOccurrenceUid).toBe(VIA_OCCURRENCE_UID);
      expect(params.atMs).toBeUndefined();
      expect(params.collectionUid).toBe(100);

      expect(result.newStateUid).toBe(MOCK_NEW_STATE_UID);
      expect(result.factUids).toEqual(MOCK_FACT_UIDS);
    });

    it('should forward atMs when provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const AT = 1700000000000;

      await sdk.states.transitionState(FROM_STATE_UID, TO_STATE_KIND_UID, VIA_OCCURRENCE_UID, AT);

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.atMs).toBe(AT);
    });
  });

  describe('exitState()', () => {
    it('should dispatch exitState with no optional params', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.states.exitState(FROM_STATE_UID);

      const [, entityUid, methodName, params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(FROM_STATE_UID);
      expect(methodName).toBe('exitState');
      expect(params.atMs).toBeUndefined();
      expect(params.viaOccurrenceUid).toBeUndefined();
      expect(params.collectionUid).toBe(100);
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
