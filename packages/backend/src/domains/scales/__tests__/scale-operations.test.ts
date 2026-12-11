/**
 * Scale operations tests (#185 §1)
 *
 * getUOMs read `response.data.data.facts` only, the shape before PortalClient
 * unwrapped Portal's envelope; it now reads `response.data.facts`.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

function createSdk(queryResponse: unknown) {
  const mockPortal = createTestPortalClient({});
  jest.spyOn(mockPortal, 'queryExecute').mockResolvedValue(queryResponse as any);
  const sdk = new RelicaBackendSDK(
    mockPortal,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);
  return { sdk, mockPortal };
}

describe('ScaleOperations', () => {
  it('getUOMs reads the facts one level down', async () => {
    const { sdk } = createSdk({
      success: true,
      data: {
        facts: [{ lh_object_uid: '920245', lh_object_name: 'cm', partial_definition: 'centimeter' }],
      },
    });

    await expect(sdk.scales.getUOMs()).resolves.toEqual([
      { uid: '920245', name: 'cm', description: 'centimeter' },
    ]);
  });

  it('getUOMs answers [] when the query is refused', async () => {
    const { sdk } = createSdk({ success: false, error: 'GEL Query parsing failed' });

    await expect(sdk.scales.getUOMs()).resolves.toEqual([]);
  });

  it('searchUOMs reads the facts one level down', async () => {
    const { sdk } = createSdk({
      success: true,
      data: { facts: [{ lh_object_uid: '920245', lh_object_name: 'cm' }] },
    });

    const result = await sdk.scales.searchUOMs('cm');

    expect(result.map((u) => u.uid)).toEqual(['920245']);
  });
});
