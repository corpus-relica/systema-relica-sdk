/**
 * Definition operations tests (#185 §6)
 *
 * rename/addAlias on either side of 730000, reclassify on an individual,
 * changeSupertype and getSubtypes on a kind; each write goes to the caller's
 * default collection.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import { EntityCommandType, MethodInvokeResult } from '@corpus-relica/sdk-protocol';

const WRITE: MethodInvokeResult = { createdFacts: ['5001', '5002'], deletedFacts: ['5000'] };

function createSdk(invokeMethodResult: MethodInvokeResult = WRITE) {
  const mockPortal = createTestPortalClient({ invokeMethodResult });
  const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
    TEST_USER_TOKEN
  );
  return { sdk, mockPortal };
}

function onlyInvoke(mockPortal: ReturnType<typeof createTestPortalClient>) {
  const calls = mockPortal.getCallsTo('invokeMethod');
  expect(calls).toHaveLength(1);
  const [, entityUid, methodName, params, , options] = calls[0].args;
  return { entityUid, methodName, params, options };
}

describe('DefinitionOperations', () => {
  it('rename invokes on the thing with the name and answers nothing', async () => {
    const { sdk, mockPortal } = createSdk();

    await expect(sdk.definitions.rename('7', 'P-102')).resolves.toBeUndefined();

    expect(onlyInvoke(mockPortal)).toEqual({
      entityUid: '7',
      methodName: 'rename',
      params: { name: 'P-102' },
      options: { collectionUid: '100' },
    });
  });

  it.each([
    ['addAlias', (sdk: any) => sdk.definitions.addAlias('7', 'P2', '1981'), '7', { phrase: 'P2', relationUid: '1981' }],
    [
      'reclassify',
      (sdk: any) => sdk.definitions.reclassify('7', '100', '200'),
      '7',
      { fromKindUid: '100', newKindUid: '200' },
    ],
    [
      'changeSupertype',
      (sdk: any) => sdk.definitions.changeSupertype('300', '100', '200', 'is a pump that …'),
      '300',
      { fromUid: '100', toUid: '200', definition: 'is a pump that …' },
    ],
  ])('%s invokes on the thing with its params in the default collection', async (method, call, uid, params) => {
    const { sdk, mockPortal } = createSdk();

    await expect(call(sdk)).resolves.toEqual({ factUids: ['5001', '5002'] });

    expect(onlyInvoke(mockPortal)).toEqual({
      entityUid: uid,
      methodName: method,
      params,
      options: { collectionUid: '100' },
    });
  });

  it('addAlias sends languageUid only when given', async () => {
    const { sdk, mockPortal } = createSdk();

    await sdk.definitions.addAlias('7', 'P2', '1981', '910036');

    expect(onlyInvoke(mockPortal).params).toEqual({ phrase: 'P2', relationUid: '1981', languageUid: '910036' });
  });

  it('getSubtypes answers the resolved subtypes', async () => {
    const { sdk, mockPortal } = createSdk({
      entities: [{ uid: '587190', quintType: 'physicalObject', nature: 'kind', model: { _uid: '587190' } }],
    });

    const subtypes = await sdk.definitions.getSubtypes('100029');

    expect(subtypes.map((e) => e._uid)).toEqual(['587190']);
    expect(onlyInvoke(mockPortal)).toEqual(expect.objectContaining({ entityUid: '100029', methodName: 'getSubtypes' }));
  });

  it('the setName command renames through the method runtime, not pull/scaffold/persist', async () => {
    const { sdk, mockPortal } = createSdk();

    const result = await sdk.execute({ type: EntityCommandType.SET_NAME, entityUid: '7', args: { name: 'P-102' } });

    expect(result.success).toBe(true);
    expect(onlyInvoke(mockPortal)).toEqual(expect.objectContaining({ entityUid: '7', methodName: 'rename', params: { name: 'P-102' } }));
    expect(mockPortal.getCallsTo('modelPull')).toHaveLength(0);
    expect(mockPortal.getCallsTo('modelPersist')).toHaveLength(0);
  });
});
