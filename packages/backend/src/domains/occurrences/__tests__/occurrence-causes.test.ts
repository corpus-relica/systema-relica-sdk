/**
 * Occurrence cause tests (#184)
 *
 * getEffects is on occurrence (193671) only (systema-relica#1302).
 *
 * removeCauseBeginOf / removeCauseEndOf are individual methods on occurrence
 * (193671) taking the state, removing `self > =4671 > state` and
 * `self > =4672 > state` (systema-relica#1305), and answering `removed`
 * (systema-relica#1319).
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

function createSdk(relUid: number) {
  const removedFact = {
    _factUid: 99001,
    lh: { _uid: OCCURRENCE_UID, name: 'occurrence' },
    rel: { _uid: relUid, name: 'cause' },
    rh: { _uid: STATE_UID, name: 'state' },
  };
  const mockPortalClient = createTestPortalClient({
    invokeMethodResult: {
      success: true,
      data: { deletedFacts: [99001], returnMap: { removed: [removedFact] } },
    },
  });
  const sdk = new RelicaBackendSDK(
    mockPortalClient,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);
  return { sdk, mockPortalClient, removedFact };
}

describe('OccurrenceOperations - causes of begin and end', () => {
  it.each([
    ['removeCauseBeginOf', 4671],
    ['removeCauseEndOf', 4672],
  ] as const)('%s invokes on the occurrence with stateUid and answers removed', async (method, relUid) => {
    const { sdk, mockPortalClient, removedFact } = createSdk(relUid);

    const result = await sdk.occurrences[method](OCCURRENCE_UID, STATE_UID);

    const calls = mockPortalClient.getCallsTo('invokeMethod');
    expect(calls).toHaveLength(1);
    const [, entityUid, methodName, params] = calls[0].args;
    expect(entityUid).toBe(OCCURRENCE_UID);
    expect(methodName).toBe(method);
    expect(params).toEqual({ stateUid: STATE_UID });
    expect(result).toEqual({ removed: [removedFact] });
  });

  it('getEffects invokes on the occurrence and returns what it caused', async () => {
    const mockPortalClient = createTestPortalClient({
      invokeMethodResult: {
        success: true,
        data: {
          entities: [{ uid: STATE_UID, quintType: 'state', nature: 'individual', model: { _uid: STATE_UID } }],
        },
      },
    });
    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    const result = await sdk.occurrences.getEffects(OCCURRENCE_UID);

    const [, entityUid, methodName] = mockPortalClient.getCallsTo('invokeMethod')[0].args;
    expect(entityUid).toBe(OCCURRENCE_UID);
    expect(methodName).toBe('getEffects');
    expect(result.map((e) => e._uid)).toEqual([STATE_UID]);
  });
});
