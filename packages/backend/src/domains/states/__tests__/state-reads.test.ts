/**
 * getDeadline and getCurrentStates (#185 §6)
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import type { Uid } from '@corpus-relica/sdk-protocol';

const hydrated = (uid: Uid) => ({ uid, quintType: 'aspect', nature: 'individual', model: { _uid: uid } });

function createSdk(data: any) {
  const mockPortal = createTestPortalClient({ invokeMethodResult: data });
  const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
    TEST_USER_TOKEN
  );
  return { sdk, mockPortal };
}

describe('state reads', () => {
  it('getDeadline answers the period, due point and value legs', async () => {
    const { sdk, mockPortal } = createSdk({
      returnMap: { periods: [hydrated('1')], duePoints: [hydrated('2')], dueValues: ['3'] },
    });

    const deadline = await sdk.states.getDeadline('87001');

    expect(deadline.periods.map((e) => e._uid)).toEqual(['1']);
    expect(deadline.duePoints.map((e) => e._uid)).toEqual(['2']);
    expect(deadline.dueValues.map((e) => e._uid)).toEqual(['3']);
    const [, entityUid, methodName] = mockPortal.getCallsTo('invokeMethod')[0].args;
    expect([entityUid, methodName]).toEqual(['87001', 'getDeadline']);
  });

  it('getDeadline answers empty legs without a deadline', async () => {
    const { sdk } = createSdk({ returnMap: { periods: [], duePoints: [], dueValues: [] } });

    await expect(sdk.states.getDeadline('87001')).resolves.toEqual({ periods: [], duePoints: [], dueValues: [] });
  });

  it('getCurrentStates answers the physical object\'s current states', async () => {
    const { sdk, mockPortal } = createSdk({
      entities: [{ uid: '87001', quintType: 'state', nature: 'individual', model: { _uid: '87001' } }],
    });

    const states = await sdk.physicalObjectOps.getCurrentStates('73001');

    expect(states.map((s) => s._uid)).toEqual(['87001']);
    const [, entityUid, methodName] = mockPortal.getCallsTo('invokeMethod')[0].args;
    expect([entityUid, methodName]).toEqual(['73001', 'getCurrentStates']);
  });
});
