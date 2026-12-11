/**
 * Collection operations tests (#185 §5)
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

function createSdk() {
  const mockPortal = createTestPortalClient({});
  const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
    TEST_USER_TOKEN
  );
  return { sdk, mockPortal };
}

const MARKS = { isPublic: false, writable: true };

describe('CollectionOperations', () => {
  it('listWritableByMethods keeps the default and the owned collections', async () => {
    const { sdk, mockPortal } = createSdk();
    jest.spyOn(mockPortal, 'listCollections').mockResolvedValue([
      { uid: '1', name: 'default', isOwned: false, isDefault: true, ...MARKS },
      { uid: '2', name: 'owned', isOwned: true, isDefault: false, ...MARKS },
      { uid: '3', name: 'shared', isOwned: false, isDefault: false, ...MARKS },
    ]);

    const writable = await sdk.collections.listWritableByMethods();

    expect(writable.map((c) => c.uid)).toEqual(['1', '2']);
  });

  it('create sends the name and description with the caller token', async () => {
    const { sdk, mockPortal } = createSdk();

    await sdk.collections.create('scratch', 'for an import');

    const [token, name, description] = mockPortal.getCallsTo('createCollection')[0].args;
    expect([token, name, description]).toEqual([TEST_USER_TOKEN, 'scratch', 'for an import']);
  });

  it.each(['empty', 'drop'] as const)('%s passes confirmReferences and clears the cache', async (op) => {
    const { sdk, mockPortal } = createSdk();
    const clearCache = jest.spyOn(sdk, 'clearCache');

    await sdk.collections[op]('9', { confirmReferences: true });

    const method = op === 'empty' ? 'emptyCollection' : 'dropCollection';
    const [, uid, options] = mockPortal.getCallsTo(method)[0].args;
    expect([uid, options]).toEqual(['9', { confirmReferences: true }]);
    expect(clearCache).toHaveBeenCalledTimes(1);
  });
});
