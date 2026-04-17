/**
 * Occurrence Operations Tests
 *
 * Tests for addParticipant delegation to method runtime.
 */

import { QuintessentialTypes, ResolvedEntity } from '@corpus-relica/sdk-protocol';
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
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99030], entityUid: 900001 },
          },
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

      // createKind + getEntity readback
      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);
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
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99031], entityUid: 900002 },
          },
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

  describe('createEvent()', () => {
    const MOCK_EVENT_UID = 60001;

    function createEventSdk(overrides?: any) {
      // Use per-method map so `createEvent` returns the entityUid and the
      // subsequent `getEntity` readback auto-resolves from pullData.
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [MOCK_EVENT_UID]: {
            _uid: MOCK_EVENT_UID,
            name: { value: 'Test Event' },
            _taxonomy: [QuintessentialTypes.OCCURRENCE],
          },
        },
        invokeMethodResults: {
          createEvent: {
            success: true,
            data: { entityUid: MOCK_EVENT_UID, createdFacts: [88001, 88002] },
          },
        },
        ...overrides,
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      return { sdk, mockPortalClient };
    }

    it('should call invokeMethod with correct createEvent params', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({
        name: 'Team Standup',
        startMs: 1000000,
        endMs: 2000000,
        participants: [123, 456],
      });

      // createEvent triggers two invokeMethod calls: createEvent itself + the
      // getEntity readback that the resolution layer now uses for hydration.
      const createEventCalls = mockPortalClient
        .getCallsTo('invokeMethod')
        .filter((c: any) => c.args[2] === 'createEvent');
      expect(createEventCalls).toHaveLength(1);
      expect(createEventCalls[0].args[1]).toBe(QuintessentialTypes.OCCURRENCE);
      expect(createEventCalls[0].args[3]).toEqual({
        name: 'Team Standup',
        kindUid: QuintessentialTypes.OCCURRENCE,
        participants: [123, 456],
        startTime: '1000000',
        endTime: '2000000',
        collectionUid: 100,
      });
    });

    it('should default kindUid to QT.OCCURRENCE when not provided', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({ name: 'Simple Event' });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3].kindUid).toBe(QuintessentialTypes.OCCURRENCE);
    });

    it('should accept custom kindUid', async () => {
      const { sdk, mockPortalClient } = createEventSdk();
      const MEETING_KIND = 999999;

      await sdk.occurrences.createEvent({ name: 'Meeting', kindUid: MEETING_KIND });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3].kindUid).toBe(MEETING_KIND);
    });

    it('should omit startTime/endTime when startMs not provided', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({ name: 'No Time Event' });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      const params = calls[0].args[3];
      expect(params.startTime).toBeUndefined();
      expect(params.endTime).toBeUndefined();
      // participants always sent (method runtime requires it for for_each)
      expect(params.participants).toEqual([]);
    });

    it('should default endTime to startTime when endMs not provided', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({ name: 'Point Event', startMs: 5000000 });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      const params = calls[0].args[3];
      expect(params.startTime).toBe('5000000');
      expect(params.endTime).toBe('5000000');
    });

    it('should accept note but not pass it to invokeMethod', async () => {
      const { sdk, mockPortalClient } = createEventSdk();
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();

      await sdk.occurrences.createEvent({ name: 'Noted Event', note: 'Some note' });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      const params = calls[0].args[3];
      expect(params.note).toBeUndefined();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('note param accepted'));

      warnSpy.mockRestore();
    });

    it('should pull back the created event entity', async () => {
      const { sdk } = createEventSdk();

      const result = await sdk.occurrences.createEvent({ name: 'Pull Test' });

      expect(result._uid).toBe(MOCK_EVENT_UID);
    });
  });

  describe('getParticipants()', () => {
    function mockResolved(uid: number, name: string): ResolvedEntity {
      return {
        uid,
        quintType: 'physicalObject',
        nature: 'individual',
        model: { _uid: uid, name: { value: name }, _taxonomy: [] },
      };
    }

    function resolvedResponse(entities: ResolvedEntity[]) {
      return {
        success: true as const,
        data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities, facts: [] },
      };
    }

    it('should return participants via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParticipants: resolvedResponse([
            mockResolved(50010, 'Alice'),
            mockResolved(50011, 'Bob'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getParticipants(OCCURRENCE_UID);

      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(50010);
      expect(result[1]._uid).toBe(50011);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getParticipants');
    });

    it('should return empty array when no participants', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getParticipants: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getParticipants(OCCURRENCE_UID);
      expect(result).toEqual([]);
    });
  });

  describe('getKinds()', () => {
    function resolvedResponse(entities: ResolvedEntity[]) {
      return {
        success: true as const,
        data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities, facts: [] },
      };
    }

    it('should call invokeMethod with getSubtypes on OCCURRENCE kind', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getSubtypes: resolvedResponse([
            { uid: 70001, quintType: 'occurrence', nature: 'kind', model: { _uid: 70001, name: { value: 'Meeting' }, _taxonomy: [] } },
            { uid: 70002, quintType: 'occurrence', nature: 'kind', model: { _uid: 70002, name: { value: 'Workshop' }, _taxonomy: [] } },
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getKinds();

      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(70001);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(QuintessentialTypes.OCCURRENCE);
      expect(calls[0].args[2]).toBe('getSubtypes');
    });
  });
});
