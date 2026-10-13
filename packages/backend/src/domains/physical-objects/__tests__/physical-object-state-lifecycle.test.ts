/**
 * Physical Object State Lifecycle Operations Tests
 *
 * Tests for enterState / enterStateAt delegation to the archivist method
 * runtime. Archivist registered these methods on Physical Object in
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
const PO_UID = 10001;
const STATE_KIND_UID = 790124; // hypothetical "running" state kind
const MOCK_STATE_UID = 87001;
const MOCK_FACT_UIDS = [77001, 77002];

describe('PhysicalObjectOperations - State Lifecycle', () => {
  function createSdk() {
    const mockPortalClient = createTestPortalClient({
      invokeMethodResult: {
        success: true,
        data: {
          createdFacts: MOCK_FACT_UIDS,
          entityUid: MOCK_STATE_UID,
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

  describe('enterState()', () => {
    it('should delegate to enterState with stateKindUid', async () => {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.physicalObjectOps.enterState(PO_UID, STATE_KIND_UID);

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(PO_UID);
      expect(methodName).toBe('enterState');
      expect(params.stateKindUid).toBe(STATE_KIND_UID);
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.stateUid).toBe(MOCK_STATE_UID);
      expect(result.factUids).toEqual(MOCK_FACT_UIDS);
    });
  });

  describe('enterStateAt()', () => {
    it('should delegate to enterStateAt with begin time', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const BEGIN_AT = 1700000000000;

      const result = await sdk.physicalObjectOps.enterStateAt(
        PO_UID,
        STATE_KIND_UID,
        BEGIN_AT
      );

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(PO_UID);
      expect(methodName).toBe('enterStateAt');
      expect(params.stateKindUid).toBe(STATE_KIND_UID);
      expect(params.beginAtMs).toBe(BEGIN_AT);
      expect(params.timeUnit).toBeUndefined();
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.stateUid).toBe(MOCK_STATE_UID);
    });

    it('should forward explicit timeUnit when provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const CUSTOM_TIME_UNIT = 999;

      await sdk.physicalObjectOps.enterStateAt(
        PO_UID,
        STATE_KIND_UID,
        1700000000000,
        CUSTOM_TIME_UNIT
      );

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.timeUnit).toBe(CUSTOM_TIME_UNIT);
    });
  });

  describe('getStates() — runtime variant (#161)', () => {
    it('dispatches getStates with no params and returns extracted entities', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: {
            entities: [
              { uid: MOCK_STATE_UID, model: { _uid: MOCK_STATE_UID, _taxonomy: [], name: { value: 'open' } } },
            ],
          } as any,
        },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getStates(PO_UID);

      const [, entityUid, methodName, params] =
        mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(PO_UID);
      expect(methodName).toBe('getStates');
      expect(params).toEqual({});
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(MOCK_STATE_UID);
    });

    it('returns [] for an object with no states', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { entities: [] } as any },
      });
      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getStates(PO_UID);
      expect(result).toEqual([]);
    });
  });
});
