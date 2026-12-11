/**
 * Method runtime operations tests (#185 §2)
 *
 * sdk.methods wraps the PortalClient dry-run and script calls with the
 * caller's token, and clears the entity cache after a commit that wrote or
 * may have written.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import { CommitScriptResult, ScriptStep } from '@corpus-relica/sdk-protocol';

const STEPS: ScriptStep[] = [
  { let: 'pump', target: '730044', method: 'create', args: { name: 'P-101' } },
  { target: '$pump', method: 'rename', args: { name: 'P-102' } },
];

function createSdk() {
  const mockPortal = createTestPortalClient({});
  const cache = createTestCacheAdapter();
  const sdk = new RelicaBackendSDK(mockPortal, cache, createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { sdk, mockPortal, cache };
}

describe('MethodOperations', () => {
  it('dryRun calls the method on the entity with its params and collection', async () => {
    const { sdk, mockPortal } = createSdk();

    await sdk.methods.dryRun('730044', 'create', { name: 'P-101' }, { collectionUid: '77' });

    const [token, entityUid, methodName, params, , options] = mockPortal.getCallsTo('dryRun')[0].args;
    expect([token, entityUid, methodName, params, options]).toEqual([
      TEST_USER_TOKEN,
      '730044',
      'create',
      { name: 'P-101' },
      { collectionUid: '77' },
    ]);
  });

  it('dryRunScript sends the steps and answers the run', async () => {
    const { sdk, mockPortal } = createSdk();

    const run = await sdk.methods.dryRunScript(STEPS);

    expect(run.key).toBe('mock-key');
    const [token, steps] = mockPortal.getCallsTo('dryRunScript')[0].args;
    expect(token).toBe(TEST_USER_TOKEN);
    expect(steps).toEqual(STEPS);
  });

  it.each<[CommitScriptResult['outcome'], CommitScriptResult, boolean]>([
    [
      'committed',
      { outcome: 'committed', steps: [], created: [], deleted: [], validation: { valid: true, validationErrors: [], checked: 0 } },
      true,
    ],
    ['uncertain', { outcome: 'uncertain', message: 'may have been written' }, true],
    ['refused', { outcome: 'refused', reason: 'changed', message: 'changed' }, false],
  ])('commitScript answers %s and clears the cache only if it may have written', async (_o, result, cleared) => {
    const { sdk, mockPortal } = createSdk();
    jest.spyOn(mockPortal, 'commitScript').mockResolvedValue(result);
    const clearCache = jest.spyOn(sdk, 'clearCache');

    await expect(sdk.methods.commitScript(STEPS, 'k1')).resolves.toEqual(result);

    expect(mockPortal.commitScript).toHaveBeenCalledWith(TEST_USER_TOKEN, STEPS, 'k1', expect.anything(), undefined);
    expect(clearCache).toHaveBeenCalledTimes(cleared ? 1 : 0);
  });
});

describe('MethodOperations.listMethods', () => {
  it('answers the methods, passing forIndividuals through', async () => {
    const { sdk, mockPortal } = createSdk();
    const methods = [{ name: 'rename', definedOn: '730000', params: [], inherited: true }];
    jest.spyOn(mockPortal, 'listMethods').mockResolvedValue({ entityUid: '730044', methods });

    await expect(sdk.methods.listMethods('730044', { forIndividuals: true })).resolves.toEqual(methods);
    expect(mockPortal.listMethods).toHaveBeenCalledWith(TEST_USER_TOKEN, '730044', { forIndividuals: true }, expect.anything());
  });
});
