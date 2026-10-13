/**
 * Occurrence Time Helper Operations Tests
 *
 * Tests for setOccurrenceBegin / setOccurrenceEnd delegation to the archivist
 * method runtime. Archivist dual-registered these methods on Occurrence AND
 * State in corpus-relica/systema-relica#704 — this suite verifies the SDK
 * passes the UID through verbatim so the archivist can dispatch on kind.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const OCCURRENCE_UID = 44001;
const STATE_UID = 87001;
const MOCK_FACT_UIDS = [77001];
const AT = 1700000000000;

describe('OccurrenceOperations - Time-Point Helpers', () => {
  function createSdk() {
    const mockPortalClient = createTestPortalClient({
      invokeMethodResult: {
        success: true,
        data: {
          createdFacts: MOCK_FACT_UIDS,
          entityUid: 0,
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

  describe('setOccurrenceBegin()', () => {
    it('should dispatch setOccurrenceBegin on an Occurrence UID', async () => {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.occurrences.setOccurrenceBegin(OCCURRENCE_UID, AT);

      const [, entityUid, methodName, params, , options] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(methodName).toBe('setOccurrenceBegin');
      expect(params.atMs).toBe(AT);
      expect(params.timeUnit).toBeUndefined();
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.factUids).toEqual(MOCK_FACT_UIDS);
    });

    it('should pass a State UID through to the same method (dual-mount)', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.occurrences.setOccurrenceBegin(STATE_UID, AT);

      const [, entityUid, methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('setOccurrenceBegin');
    });

    it('should forward explicit timeUnit', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const CUSTOM_TIME_UNIT = 999;

      await sdk.occurrences.setOccurrenceBegin(OCCURRENCE_UID, AT, CUSTOM_TIME_UNIT);

      const [, , , params] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(params.timeUnit).toBe(CUSTOM_TIME_UNIT);
    });
  });

  describe('setOccurrenceEnd()', () => {
    it('should dispatch setOccurrenceEnd on an Occurrence UID', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.occurrences.setOccurrenceEnd(OCCURRENCE_UID, AT);

      const [, entityUid, methodName, params, , options] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(methodName).toBe('setOccurrenceEnd');
      expect(params.atMs).toBe(AT);
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });
    });

    it('should pass a State UID through (dual-mount)', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.occurrences.setOccurrenceEnd(STATE_UID, AT);

      const [, entityUid, methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('setOccurrenceEnd');
    });
  });
});
