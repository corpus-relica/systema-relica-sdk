/**
 * Occurrence Operations Tests
 *
 * Tests for addParticipant delegation to method runtime.
 */

import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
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

  describe('removeParticipant()', () => {
    it('should call invokeMethod with correct removeParticipant params', async () => {
      const FACT_UID = 94002;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.removeParticipant(FACT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.OCCURRENCE);
      expect(calls[0].args[2]).toBe('removeParticipant');
      expect(calls[0].args[3]).toEqual({ factUid: FACT_UID });
    });
  });

  describe('createKind()', () => {
    it('should call invokeMethod with correct createKind params', async () => {
      const createdKind = {
        _uid: 900001,
        name: { value: 'Workshop' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.OCCURRENCE, 900001],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [900001]: createdKind,
        },
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [99030], entityUid: 900001 },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.createKind({
        name: 'Workshop',
        description: 'Educational session',
      });

      expect(result).toEqual(createdKind);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.OCCURRENCE);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toEqual({
        name: 'Workshop',
        supertypeUid: QuintessentialTypes.OCCURRENCE,
        description: 'Educational session',
        collectionUid: 100,
      });
    });

    it('should omit description when not provided', async () => {
      const createdKind = {
        _uid: 900002,
        name: { value: 'Meeting' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.OCCURRENCE, 900002],
      };

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [900002]: createdKind,
        },
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [99031], entityUid: 900002 },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.createKind({ name: 'Meeting' });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3]).not.toHaveProperty('description');
    });

    it('should throw error when name is empty', async () => {
      const sdk = new RelicaBackendSDK(
        createTestPortalClient(),
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await expect(sdk.occurrences.createKind({ name: '' })).rejects.toThrow('Name is required');
    });
  });
});
