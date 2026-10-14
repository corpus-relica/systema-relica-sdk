/**
 * Command translation tests (#184)
 *
 * `execute(command)` translates an EntityCommand into a domain operation.
 * These pin which method each command invokes, on which entity, with which
 * params, now that remove methods take the other thing rather than a fact UID.
 */

import { EntityCommandType, ResolvedFact } from '@corpus-relica/sdk-protocol';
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

  it.each([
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
