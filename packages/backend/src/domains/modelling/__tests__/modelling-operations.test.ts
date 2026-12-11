/**
 * Modelling operations tests (#185 §7)
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import { ModellingPayload, SubmitModelResult } from '@corpus-relica/sdk-protocol';

const MODEL: ModellingPayload = { modelType: 'name' };

function createSdk() {
  const mockPortal = createTestPortalClient({});
  const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
    TEST_USER_TOKEN
  );
  return { sdk, mockPortal };
}

describe('ModellingOperations', () => {
  it('preview passes the payload with the caller token', async () => {
    const { sdk, mockPortal } = createSdk();

    const preview = await sdk.modelling.preview(MODEL);

    expect(preview.key).toBe('mock-preview-key');
    const [token, model] = mockPortal.getCallsTo('previewModel')[0].args;
    expect([token, model]).toEqual([TEST_USER_TOKEN, MODEL]);
  });

  it.each<[SubmitModelResult, boolean]>([
    [{ outcome: 'written', preview: { modelType: 'name', facts: [] }, facts: [], factIds: ['1'] }, true],
    [{ outcome: 'uncertain', message: 'may have been written' }, true],
    [{ outcome: 'refused', message: 'no', reasons: ['empty name'] }, false],
  ])('submit answers %o and clears the cache only if it may have written', async (result, cleared) => {
    const { sdk, mockPortal } = createSdk();
    jest.spyOn(mockPortal, 'submitModel').mockResolvedValue(result);
    const clearCache = jest.spyOn(sdk, 'clearCache');

    await expect(sdk.modelling.submit(MODEL, 'k1')).resolves.toEqual(result);

    expect(mockPortal.submitModel).toHaveBeenCalledWith(TEST_USER_TOKEN, MODEL, 'k1', expect.anything());
    expect(clearCache).toHaveBeenCalledTimes(cleared ? 1 : 0);
  });
});
