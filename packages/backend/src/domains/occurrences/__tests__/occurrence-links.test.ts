/**
 * Occurrence ordering, causes and triggering (#185 §6)
 *
 * Each write invokes on its live mount (occurrence 193671; triggering on
 * creation or termination 1341) in the caller's default collection, and
 * answers the created fact UIDs. These replace #40 and #41.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const SELF = 44001;
const OTHER = 44002;

function createSdk() {
  const mockPortal = createTestPortalClient({
    invokeMethodResult: { success: true, data: { createdFacts: [6001] } },
  });
  const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
    TEST_USER_TOKEN
  );
  return { sdk, mockPortal };
}

describe('OccurrenceOperations links', () => {
  it.each([
    ['occursBefore', { successorUid: OTHER }],
    ['occursAfter', { predecessorUid: OTHER }],
    ['causeBeginOf', { stateUid: OTHER }],
    ['causeEndOf', { stateUid: OTHER }],
    ['isTriggeringOf', { targetUid: OTHER }],
    ['isTriggeredBy', { triggerUid: OTHER }],
  ] as const)('%s invokes on the first UID with the other, in the default collection', async (method, params) => {
    const { sdk, mockPortal } = createSdk();
    const invalidate = jest.spyOn(sdk, 'invalidateCache');

    await expect((sdk.occurrences as any)[method](SELF, OTHER)).resolves.toEqual({ factUids: [6001] });

    const calls = mockPortal.getCallsTo('invokeMethod');
    expect(calls).toHaveLength(1);
    const [, entityUid, methodName, sent, , options] = calls[0].args;
    expect({ entityUid, methodName, sent, options }).toEqual({
      entityUid: SELF,
      methodName: method,
      sent: params,
      options: { collectionUid: 100 },
    });
    expect(invalidate.mock.calls.map(([uid]) => uid)).toEqual([SELF, OTHER]);
  });
});
