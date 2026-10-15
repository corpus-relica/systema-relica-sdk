/**
 * Command translation tests (#184, #193)
 *
 * `execute(command)` runs the command's handler, a domain operation.
 * These pin which method each command invokes, on which entity, with which
 * params, now that remove methods take the other thing rather than a fact UID;
 * and, for every command, the `data` it answers (#193).
 */

import {
  CommandResultData,
  EntityCommand,
  EntityCommandType,
  ResolvedFact,
} from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from './utils/test-helpers';
import { RelicaBackendSDK } from '../core/backend-sdk';
import { TEST_USER_TOKEN } from './fixtures/entities';

const A_UID = 10001;
const B_UID = 10002;

const REMOVED_FACT: ResolvedFact = {
  _factUid: 99001,
  lh: { _uid: A_UID, name: 'a' },
  rel: { _uid: 1487, name: 'is connected to' },
  rh: { _uid: B_UID, name: 'b' },
};

function createSdk() {
  const mockPortalClient = createTestPortalClient({
    invokeMethodResult: {
      success: true,
      data: { deletedFacts: [REMOVED_FACT._factUid], returnMap: { removed: [REMOVED_FACT] } },
    },
  });
  const sdk = new RelicaBackendSDK(
    mockPortalClient,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);
  return { sdk, mockPortalClient };
}

function onlyInvoke(mockPortalClient: ReturnType<typeof createTestPortalClient>) {
  const calls = mockPortalClient.getCallsTo('invokeMethod');
  expect(calls).toHaveLength(1);
  const [, entityUid, methodName, params] = calls[0].args;
  return { entityUid, methodName, params };
}

describe('execute() command translation', () => {
  it('DISCONNECT invokes disconnect on the entity with targetUid and answers removed', async () => {
    const { sdk, mockPortalClient } = createSdk();

    const result = await sdk.execute({
      type: EntityCommandType.DISCONNECT,
      entityUid: A_UID,
      args: { targetUid: B_UID },
    });

    expect(onlyInvoke(mockPortalClient)).toEqual({
      entityUid: A_UID,
      methodName: 'disconnect',
      params: { targetUid: B_UID },
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ removed: [REMOVED_FACT] });
  });

  it('REMOVE_PART invokes removePart on the part with the whole (entity) as wholeUid', async () => {
    const { sdk, mockPortalClient } = createSdk();

    const result = await sdk.execute({
      type: EntityCommandType.REMOVE_PART,
      entityUid: A_UID,
      args: { partUid: B_UID },
    });

    expect(onlyInvoke(mockPortalClient)).toEqual({
      entityUid: B_UID,
      methodName: 'removePart',
      params: { wholeUid: A_UID },
    });
    expect(result.data).toEqual({ removed: [REMOVED_FACT] });
  });

  it('TAKE_OUT invokes takeOut on the item with containerUid, from either end', async () => {
    for (const entityUid of [A_UID, B_UID]) {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.execute({
        type: EntityCommandType.TAKE_OUT,
        entityUid,
        args: { itemUid: B_UID, containerUid: A_UID },
      });

      expect(onlyInvoke(mockPortalClient)).toEqual({
        entityUid: B_UID,
        methodName: 'takeOut',
        params: { containerUid: A_UID },
      });
      expect(result.data).toEqual({ removed: [REMOVED_FACT] });
    }
  });

  it.each<[EntityCommandType.REMOVE_ASPECT | EntityCommandType.STATE_REMOVE_ASPECT]>([
    [EntityCommandType.REMOVE_ASPECT],
    [EntityCommandType.STATE_REMOVE_ASPECT],
  ])('%s invokes removeAspect on the owner (entity) with only aspectUid', async (type) => {
    const { sdk, mockPortalClient } = createSdk();

    const result = await sdk.execute({ type, entityUid: A_UID, args: { aspectUid: B_UID } });

    expect(onlyInvoke(mockPortalClient)).toEqual({
      entityUid: A_UID,
      methodName: 'removeAspect',
      params: { aspectUid: B_UID },
    });
    expect(result.data).toEqual({ removed: [REMOVED_FACT] });
  });
});

/**
 * Every command's answer (#193)
 *
 * The protocol types each command's `data` (`CommandResultData`), and the
 * compiler checks the backend's handlers against it. These check what the
 * handlers answer at runtime, which is what crosses the wire. `CASES` is a
 * mapped type, so a new command without a case doesn't compile.
 */
describe('execute() answers each command\'s CommandResultData', () => {
  const WRITTEN = [50001, 50002];
  const NEW_UID = 70001;
  const RELATED_FACT_UID = 60001;
  const LOCATION_UID = 10003;

  function createAnsweringSdk() {
    const mockPortalClient = createTestPortalClient({
      // Every write answers these; each handler reads what it needs
      invokeMethodResult: {
        success: true,
        data: {
          entityUid: NEW_UID,
          createdFacts: WRITTEN,
          deletedFacts: [REMOVED_FACT._factUid],
          returnMap: { removed: [REMOVED_FACT] },
        },
      },
      invokeMethodResults: {
        getLocation: {
          success: true,
          data: {
            entities: [
              { uid: LOCATION_UID, quintType: 'physical object', nature: 'individual', model: { _uid: LOCATION_UID } },
            ],
          } as any,
        },
        getEntity: {
          success: true,
          data: {
            entities: [
              { uid: 790123, quintType: 'state', nature: 'kind', model: { _uid: 790123, name: { value: 'state' } } },
            ],
          } as any,
        },
      },
      relateResult: { success: true, data: { success: true, fact: { fact_uid: RELATED_FACT_UID } as any } },
      submitBatchResult: {
        success: true,
        facts: [{ lh_object_uid: NEW_UID } as any],
        summary: { totalFacts: 1, byRelationType: {} },
      },
      // UPDATE_INFORMATION's pull, scaffold, persist
      scaffoldData: { success: true, data: { facts: [] } } as any,
    });
    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);
    return { sdk, mockPortalClient };
  }

  interface Case<K extends EntityCommandType> {
    command: EntityCommand<K>;
    /** The platform methods invoked, in order */
    invokes: string[];
    data: CommandResultData[K];
  }

  const removed = { removed: [REMOVED_FACT] };
  const written = { factUids: WRITTEN };
  const one = { factUid: WRITTEN[0] };
  const cmd = <K extends EntityCommandType>(type: K, args: EntityCommand<K>['args']) =>
    ({ type, entityUid: A_UID, args }) as EntityCommand<K>;
  const T = EntityCommandType;

  const CASES: { [K in EntityCommandType]: Case<K> } = {
    [T.SET_NAME]: { command: cmd(T.SET_NAME, { name: 'Pump' }), invokes: ['rename'], data: undefined },
    [T.SET_LOCATION]: {
      command: cmd(T.SET_LOCATION, { locationUid: B_UID }),
      invokes: ['getLocation', 'removeFromLocation', 'locate'],
      data: one,
    },
    [T.ADD_PART]: { command: cmd(T.ADD_PART, { partUid: B_UID }), invokes: ['makePartOf'], data: one },
    [T.REMOVE_PART]: { command: cmd(T.REMOVE_PART, { partUid: B_UID }), invokes: ['removePart'], data: removed },
    [T.ADD_ASPECT]: {
      command: cmd(T.ADD_ASPECT, { aspectKindUid: B_UID, data: { qualification: 30001 } }),
      invokes: ['addQualifiedAspect'],
      data: { aspectUid: NEW_UID, factUid: WRITTEN[0] },
    },
    [T.REMOVE_ASPECT]: { command: cmd(T.REMOVE_ASPECT, { aspectUid: B_UID }), invokes: ['removeAspect'], data: removed },
    [T.CONNECT]: { command: cmd(T.CONNECT, { targetUid: B_UID }), invokes: ['connect'], data: one },
    [T.DISCONNECT]: { command: cmd(T.DISCONNECT, { targetUid: B_UID }), invokes: ['disconnect'], data: removed },
    [T.PUT_IN]: { command: cmd(T.PUT_IN, { itemUid: B_UID, containerUid: A_UID }), invokes: ['putIn'], data: one },
    [T.TAKE_OUT]: { command: cmd(T.TAKE_OUT, { itemUid: B_UID, containerUid: A_UID }), invokes: ['takeOut'], data: removed },
    [T.UNLOCATE]: {
      command: cmd(T.UNLOCATE, {}),
      invokes: ['getLocation', 'removeFromLocation'],
      data: removed,
    },
    [T.REMOVE_FROM_LOCATION]: {
      command: cmd(T.REMOVE_FROM_LOCATION, { locationUid: B_UID }),
      invokes: ['removeFromLocation'],
      data: removed,
    },
    [T.ADD_PARTICIPANT]: {
      command: cmd(T.ADD_PARTICIPANT, { participantUid: B_UID }),
      invokes: ['addInvolvement'],
      data: written,
    },
    [T.REMOVE_PARTICIPANT]: {
      command: cmd(T.REMOVE_PARTICIPANT, { participantUid: B_UID }),
      invokes: ['removeInvolvement'],
      data: removed,
    },
    [T.UPDATE_INFORMATION]: {
      command: cmd(T.UPDATE_INFORMATION, { note: 'serviced' }),
      invokes: [],
      data: undefined,
    },
    [T.CREATE_OCCURRENCE]: {
      command: cmd(T.CREATE_OCCURRENCE, { name: 'Overhaul' }),
      invokes: ['createOccurrence'],
      data: { occurrenceUid: NEW_UID },
    },
    [T.SET_OCCURRENCE_PERIOD]: {
      command: cmd(T.SET_OCCURRENCE_PERIOD, { beginMs: 1000, endMs: 2000 }),
      invokes: ['setOccurrencePeriod'],
      data: written,
    },
    [T.SET_OCCURRENCE_POINT]: {
      command: cmd(T.SET_OCCURRENCE_POINT, { atMs: 1000 }),
      invokes: ['setOccurrencePoint'],
      data: written,
    },
    [T.ADD_INVOLVEMENT]: {
      command: cmd(T.ADD_INVOLVEMENT, { objectUid: B_UID, involvementRelUid: 5644 }),
      invokes: ['addInvolvement'],
      data: written,
    },
    [T.REMOVE_INVOLVEMENT]: {
      command: cmd(T.REMOVE_INVOLVEMENT, { objectUid: B_UID, involvementRelUid: 5644 }),
      invokes: ['removeInvolvement'],
      data: removed,
    },
    [T.CREATE_STATE]: { command: cmd(T.CREATE_STATE, {}), invokes: ['getEntity'], data: { stateUid: NEW_UID } },
    [T.ADD_ASPECT_TO_ENTITY]: {
      command: cmd(T.ADD_ASPECT_TO_ENTITY, { aspectUid: B_UID }),
      invokes: [],
      data: { factUid: RELATED_FACT_UID },
    },
    [T.SUCCEED_STATE]: {
      command: cmd(T.SUCCEED_STATE, { newStateUid: B_UID }),
      invokes: [],
      data: { factUid: RELATED_FACT_UID },
    },
    [T.STATE_ADD_ASPECT_KIND]: {
      command: cmd(T.STATE_ADD_ASPECT_KIND, { aspectKindUid: B_UID, data: { value: 3, unit: 570423 } }),
      invokes: ['addQuantitativeAspect'],
      data: { aspectUid: NEW_UID, factUid: WRITTEN[0] },
    },
    [T.STATE_REMOVE_ASPECT]: {
      command: cmd(T.STATE_REMOVE_ASPECT, { aspectUid: B_UID }),
      invokes: ['removeAspect'],
      data: removed,
    },
    [T.ENTER_STATE]: {
      command: cmd(T.ENTER_STATE, { stateKindUid: B_UID }),
      invokes: ['enterState'],
      data: { stateUid: NEW_UID, factUids: WRITTEN },
    },
    [T.TRANSITION_STATE]: {
      command: cmd(T.TRANSITION_STATE, { toStateUid: B_UID, viaOccurrenceUid: 10009 }),
      invokes: ['transitionState'],
      data: { toStateUid: B_UID, factUids: WRITTEN },
    },
    [T.EXIT_STATE]: { command: cmd(T.EXIT_STATE, {}), invokes: ['exitState'], data: written },
    [T.SET_OCCURRENCE_BEGIN]: {
      command: cmd(T.SET_OCCURRENCE_BEGIN, { atMs: 1000 }),
      invokes: ['setOccurrenceBegin'],
      data: written,
    },
    [T.SET_OCCURRENCE_END]: {
      command: cmd(T.SET_OCCURRENCE_END, { atMs: 2000 }),
      invokes: ['setOccurrenceEnd'],
      data: written,
    },
  };

  it.each(Object.entries(CASES))('%s', async (_type, { command, invokes, data }: Case<EntityCommandType>) => {
    const { sdk, mockPortalClient } = createAnsweringSdk();

    const result = await sdk.execute(command);

    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
    expect(mockPortalClient.getCallsTo('invokeMethod').map((c) => c.args[2])).toEqual(invokes);
    expect(result.data).toEqual(data);
  });

  it('ENTER_STATE with beginAtMs invokes enterStateAt', async () => {
    const { sdk, mockPortalClient } = createAnsweringSdk();

    const result = await sdk.execute(cmd(T.ENTER_STATE, { stateKindUid: B_UID, beginAtMs: 1000 }));

    expect(mockPortalClient.getCallsTo('invokeMethod').map((c) => c.args[2])).toEqual(['enterStateAt']);
    expect(result.data).toEqual({ stateUid: NEW_UID, factUids: WRITTEN });
  });

  it('an unknown command type (an untyped HTTP body) answers success: false', async () => {
    const { sdk } = createAnsweringSdk();

    const result = await sdk.execute({ type: 'occurrence.setPeriod', entityUid: A_UID, args: {} } as any);

    expect(result).toEqual({
      success: false,
      error: "Command type 'occurrence.setPeriod' not implemented",
      correlationId: undefined,
    });
  });

  it('a refused invoke answers success: false with its error', async () => {
    const { sdk, mockPortalClient } = createAnsweringSdk();
    // The real PortalClient throws a refusal (MethodInvokeError); the mock answers it
    jest
      .spyOn(mockPortalClient, 'invokeMethod')
      .mockRejectedValue(new Error('Not allowed to write in collection 7'));

    const result = await sdk.execute(cmd(T.CONNECT, { targetUid: B_UID }));

    expect(result.success).toBe(false);
    expect(result.error).toContain('Not allowed to write in collection 7');
    expect(result.data).toBeUndefined();
  });
});
