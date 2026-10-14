/**
 * Fact operations tests (#185 §6)
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('FactOperations.relateTo', () => {
  it('invokes relateTo on the thing with the relation and target, in the default collection', async () => {
    const mockPortal = createTestPortalClient({
      invokeMethodResult: { success: true, data: { createdFacts: [5001] } },
    });
    const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
      TEST_USER_TOKEN
    );

    await expect(sdk.facts.relateTo(7, 5138, 9)).resolves.toEqual({ factUids: [5001] });

    const [, entityUid, methodName, params, , options] = mockPortal.getCallsTo('invokeMethod')[0].args;
    expect({ entityUid, methodName, params, options }).toEqual({
      entityUid: 7,
      methodName: 'relateTo',
      params: { relationUid: 5138, targetUid: 9 },
      options: { collectionUid: 100 },
    });
  });
});
