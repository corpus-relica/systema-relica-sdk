/**
 * Occurrence Operations Tests
 *
 * Tests for addParticipant delegation to method runtime.
 */

import {
  QuintessentialTypes,
  ResolvedEntity,
  INVOLVEMENT_AS_PARTICIPANT,
  IS_INVOLVED_IN,
} from '@corpus-relica/sdk-protocol';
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
  describe('createOccurrence()', () => {
    it('should delegate to createOccurrence method runtime and extract UID', async () => {
      const OCC_UID = 600501;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entityUid: OCC_UID, createdFacts: [77001] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.createOccurrence('test-occ');

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.OCCURRENCE);
      expect(calls[0].args[2]).toBe('createOccurrence');
      expect(calls[0].args[3]).toEqual({
        name: 'test-occ',
        kindUid: QuintessentialTypes.OCCURRENCE,
        collectionUid: 100,
      });
      expect(result).toBe(OCC_UID);
    });

    it('should pass custom kindUid when provided', async () => {
      const MEETING_KIND = 900042;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { entityUid: 600502, createdFacts: [77002] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.createOccurrence('standup', MEETING_KIND);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3].kindUid).toBe(MEETING_KIND);
    });

    it('should fall back through model._uid when entityUid absent (PROJECT_LORE gotcha)', async () => {
      const OCC_UID = 600503;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: {
            entities: [
              {
                uid: OCC_UID,
                quintType: 'occurrence',
                nature: 'individual',
                model: { _uid: OCC_UID, name: { value: 'fallback-test' }, _taxonomy: [] },
              } as ResolvedEntity,
            ],
            createdFacts: [77003],
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.createOccurrence('fallback-test');
      expect(result).toBe(OCC_UID);
    });

    it('should throw when no UID is returned', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [] } },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await expect(sdk.occurrences.createOccurrence('ghost')).rejects.toThrow(
        /did not return a UID/
      );
    });
  });

  describe('setOccurrencePeriod()', () => {
    it('should delegate to setOccurrencePeriod method runtime', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [88001, 88002, 88003] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.setOccurrencePeriod(
        OCCURRENCE_UID,
        1700000000000,
        1700000600000
      );

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(OCCURRENCE_UID);
      expect(calls[0].args[2]).toBe('setOccurrencePeriod');
      expect(calls[0].args[3]).toEqual({
        beginMs: 1700000000000,
        endMs: 1700000600000,
        collectionUid: 100,
      });
      expect(result.factUids).toEqual([88001, 88002, 88003]);
    });

    it('should forward timeUnit when provided', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [] } },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const CUSTOM_UOM = 920245;
      await sdk.occurrences.setOccurrencePeriod(OCCURRENCE_UID, 1, 2, CUSTOM_UOM);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3].timeUnit).toBe(CUSTOM_UOM);
    });
  });

  describe('setOccurrencePoint()', () => {
    it('should delegate to setOccurrencePoint method runtime (4800 direct-point)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [88100, 88101, 88102, 88103] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.setOccurrencePoint(
        OCCURRENCE_UID,
        1700000000000
      );

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(OCCURRENCE_UID);
      expect(calls[0].args[2]).toBe('setOccurrencePoint');
      expect(calls[0].args[3]).toEqual({
        atMs: 1700000000000,
        collectionUid: 100,
      });
      expect(result.factUids).toHaveLength(4);
    });
  });

  describe('addInvolvement() — occurrence perspective', () => {
    it('should delegate to addInvolvement with objectUid + involvementRelUid', async () => {
      const OBJECT_UID = 50100;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.addInvolvement(
        OCCURRENCE_UID,
        OBJECT_UID,
        IS_INVOLVED_IN
      );

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(OCCURRENCE_UID);
      expect(calls[0].args[2]).toBe('addInvolvement');
      expect(calls[0].args[3]).toEqual({
        objectUid: OBJECT_UID,
        involvementRelUid: IS_INVOLVED_IN,
        collectionUid: 100,
      });
      expect(result.factUids).toEqual([MOCK_FACT_UID]);
    });
  });

  describe('removeInvolvement() — occurrence perspective', () => {
    it('should delegate to removeInvolvement with the full triple (query-based)', async () => {
      const OBJECT_UID = 50101;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.removeInvolvement(
        OCCURRENCE_UID,
        OBJECT_UID,
        INVOLVEMENT_AS_PARTICIPANT
      );

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(OCCURRENCE_UID);
      expect(calls[0].args[2]).toBe('removeInvolvement');
      expect(calls[0].args[3]).toEqual({
        objectUid: OBJECT_UID,
        involvementRelUid: INVOLVEMENT_AS_PARTICIPANT,
      });
    });
  });

  describe('addParticipant()', () => {
    it('should wrap addInvolvement with INVOLVEMENT_AS_PARTICIPANT (5644)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.addParticipant(OCCURRENCE_UID, PARTICIPANT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[2]).toBe('addInvolvement');
      expect(calls[0].args[3]).toEqual({
        objectUid: PARTICIPANT_UID,
        involvementRelUid: INVOLVEMENT_AS_PARTICIPANT,
        collectionUid: 100,
      });
      expect(result).toBe(MOCK_FACT_UID);
    });
  });

  describe('removeParticipant() — BREAKING (3.5.0): signature changed to (occurrenceUid, participantUid)', () => {
    it('should wrap removeInvolvement with INVOLVEMENT_AS_PARTICIPANT (5644)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.occurrences.removeParticipant(OCCURRENCE_UID, PARTICIPANT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(OCCURRENCE_UID);
      expect(calls[0].args[2]).toBe('removeInvolvement');
      expect(calls[0].args[3]).toEqual({
        objectUid: PARTICIPANT_UID,
        involvementRelUid: INVOLVEMENT_AS_PARTICIPANT,
      });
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

  describe('createEvent() — deprecated wrapper over atomic primitives', () => {
    const MOCK_EVENT_UID = 60001;

    function createEventSdk(overrides?: any) {
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [MOCK_EVENT_UID]: {
            _uid: MOCK_EVENT_UID,
            name: { value: 'Test Event' },
            _taxonomy: [QuintessentialTypes.OCCURRENCE],
          },
        },
        invokeMethodResults: {
          createOccurrence: {
            success: true,
            data: { entityUid: MOCK_EVENT_UID, createdFacts: [88001] },
          },
          setOccurrencePeriod: {
            success: true,
            data: { createdFacts: [88010, 88011, 88012] },
          },
          addInvolvement: {
            success: true,
            data: { createdFacts: [88020] },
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

    it('should compose createOccurrence → setOccurrencePeriod → addInvolvement per participant', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({
        name: 'Team Standup',
        startMs: 1000000,
        endMs: 2000000,
        participants: [123, 456],
      });

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      const methodSequence = calls.map((c: any) => c.args[2]);

      expect(methodSequence).toEqual([
        'createOccurrence',
        'setOccurrencePeriod',
        'addInvolvement',
        'addInvolvement',
        'getEntity', // final sdk.get(uid) readback
      ]);

      const periodCall = calls[1];
      expect(periodCall.args[3]).toEqual({
        beginMs: 1000000,
        endMs: 2000000,
        collectionUid: 100,
      });

      const firstInvolvementCall = calls[2];
      expect(firstInvolvementCall.args[1]).toBe(MOCK_EVENT_UID);
      expect(firstInvolvementCall.args[3]).toEqual({
        objectUid: 123,
        involvementRelUid: INVOLVEMENT_AS_PARTICIPANT,
        collectionUid: 100,
      });
    });

    it('should skip setOccurrencePeriod when startMs not provided', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({ name: 'Untimed Event' });

      const methodSequence = mockPortalClient
        .getCallsTo('invokeMethod')
        .map((c: any) => c.args[2]);
      expect(methodSequence).not.toContain('setOccurrencePeriod');
    });

    it('should default endMs to startMs when omitted', async () => {
      const { sdk, mockPortalClient } = createEventSdk();

      await sdk.occurrences.createEvent({ name: 'Point Event', startMs: 5000000 });

      const periodCall = mockPortalClient
        .getCallsTo('invokeMethod')
        .find((c: any) => c.args[2] === 'setOccurrencePeriod');
      expect(periodCall).toBeDefined();
      expect(periodCall!.args[3].beginMs).toBe(5000000);
      expect(periodCall!.args[3].endMs).toBe(5000000);
    });

    it('should warn and ignore note param (not supported by atomic composition)', async () => {
      const { sdk } = createEventSdk();
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();

      await sdk.occurrences.createEvent({ name: 'Noted Event', note: 'Some note' });

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('note param is not supported'));
      warnSpy.mockRestore();
    });

    it('should return the hydrated event entity', async () => {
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
