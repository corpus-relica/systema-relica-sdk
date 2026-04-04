/**
 * Occurrence Operations Tests
 *
 * Tests for addParticipant delegation to method runtime.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const OCCURRENCE_UID = 50001;
const PARTICIPANT_UID = 50002;
const MOCK_FACT_UID = 94001;

describe('OccurrenceOperations', () => {
  describe('addParticipant()', () => {
    it('should delegate to addParticipant method runtime with collection scope', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: {
            createdFacts: [MOCK_FACT_UID],
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.addParticipant(OCCURRENCE_UID, PARTICIPANT_UID);

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [token, entityUid, methodName, params] = invokeCalls[0].args;
      expect(token).toBe(TEST_USER_TOKEN);
      expect(entityUid).toBe(OCCURRENCE_UID);
      expect(methodName).toBe('addParticipant');
      expect(params).toEqual({
        participantUid: PARTICIPANT_UID,
        collectionUid: 100,
      });

      expect(result).toBe(MOCK_FACT_UID);
    });
  });
});
