/**
 * createKind under a supertype, on all six categories (#202)
 *
 * Each category's `createKind` invokes the method on its top kind with
 * `supertypeUid` (default: the top kind), after refusing a supertype that
 * isn't a kind of the category (systema-relica#1362).
 */

import { CreateKindInput, EntityData, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { MockPortalConfig } from '../../../adapters/__mocks__/portal-adapter.mock';
import { IBackendSDK, RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import type { Uid } from '@corpus-relica/sdk-protocol';

const NEW_KIND = '1900000100';
const SUPERTYPE = '1900000200';

type KindMaker = { createKind(data: CreateKindInput): Promise<EntityData> };

const CATEGORIES: Array<[string, (sdk: IBackendSDK) => KindMaker, Uid, string]> = [
  ['physicalObjectOps', (sdk) => sdk.physicalObjectOps, QuintessentialTypes.PHYSICAL_OBJECT, 'physical object'],
  ['aspects', (sdk) => sdk.aspects, QuintessentialTypes.ASPECT, 'aspect'],
  ['occurrences', (sdk) => sdk.occurrences, QuintessentialTypes.OCCURRENCE, 'occurrence'],
  ['states', (sdk) => sdk.states, QuintessentialTypes.STATE, 'state'],
  ['roles', (sdk) => sdk.roles, QuintessentialTypes.ROLE, 'role'],
  ['relations', (sdk) => sdk.relations, QuintessentialTypes.RELATION, 'relation'],
];

function kind(uid: Uid, name: string, taxonomy: Uid[]): EntityData {
  return { _uid: uid, name: { value: name }, _taxonomy: [uid, ...taxonomy] };
}

function setup(config: MockPortalConfig) {
  const portal = createTestPortalClient(config);
  const cache = createTestCacheAdapter();
  const invalidate = jest.spyOn(cache, 'invalidate');
  const sdk = new RelicaBackendSDK(portal, cache, createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { portal, sdk, invalidate };
}

describe.each(CATEGORIES)('%s.createKind() under a supertype', (_name, ops, categoryUid, categoryName) => {
  const newKind = kind(NEW_KIND, 'new kind', [SUPERTYPE, categoryUid, QuintessentialTypes.ANYTHING]);

  it('invokes createKind on the top kind with the supertype, and reads the new kind back', async () => {
    const { portal, sdk, invalidate } = setup({
      pullData: {
        [SUPERTYPE]: kind(SUPERTYPE, 'supertype', [categoryUid, QuintessentialTypes.ANYTHING]),
        [NEW_KIND]: newKind,
      },
      invokeMethodResults: { createKind: { createdFacts: ['99001'], entityUid: NEW_KIND } },
    });

    const result = await ops(sdk).createKind({ name: 'new kind', supertypeUid: SUPERTYPE, description: 'that is new' });

    expect(result).toEqual(newKind);
    const calls = portal.getCallsTo('invokeMethod');
    expect(calls.map((c) => [c.args[1], c.args[2]])).toEqual([
      [SUPERTYPE, 'getEntity'],
      [categoryUid, 'createKind'],
      [NEW_KIND, 'getEntity'],
    ]);
    expect(calls[1].args[3]).toEqual({ name: 'new kind', supertypeUid: SUPERTYPE, description: 'that is new' });
    expect(calls[1].args[5]).toEqual({ collectionUid: '100' });
    expect(invalidate).toHaveBeenCalledWith(SUPERTYPE);
  });

  it('puts the kind under the top kind when no supertype is given, without reading it', async () => {
    const { portal, sdk } = setup({
      pullData: { [NEW_KIND]: newKind },
      invokeMethodResults: { createKind: { createdFacts: ['99001'], entityUid: NEW_KIND } },
    });

    await ops(sdk).createKind({ name: 'new kind' });

    const calls = portal.getCallsTo('invokeMethod');
    expect(calls.map((c) => c.args[2])).toEqual(['createKind', 'getEntity']);
    expect(calls[0].args[3]).toEqual({ name: 'new kind', supertypeUid: categoryUid });
  });

  it(`refuses a supertype that isn't a kind of ${categoryName}, before writing anything`, async () => {
    const outside = kind(SUPERTYPE, 'elsewhere', [QuintessentialTypes.ANYTHING]);
    const { portal, sdk } = setup({ pullData: { [SUPERTYPE]: outside } });

    await expect(ops(sdk).createKind({ name: 'new kind', supertypeUid: SUPERTYPE })).rejects.toThrow(
      `'elsewhere' (${SUPERTYPE}) is not a kind of ${categoryName} (${categoryUid})`
    );
    expect(portal.getCallsTo('invokeMethod').map((c) => c.args[2])).toEqual(['getEntity']);
  });
});

describe('createKind() — answers and refusals', () => {
  it('refuses a supertype that is not found', async () => {
    const { portal, sdk } = setup({ pullData: { [SUPERTYPE]: null } });

    await expect(sdk.physicalObjectOps.createKind({ name: 'x', supertypeUid: SUPERTYPE })).rejects.toThrow(
      `Supertype ${SUPERTYPE} not found`
    );
    expect(portal.getCallsTo('invokeMethod').map((c) => c.args[2])).toEqual(['getEntity']);
  });

  it("reads the new kind's UID from returnMap.newKind when there is no entityUid", async () => {
    const newKind = kind(NEW_KIND, 'office', [QuintessentialTypes.PHYSICAL_OBJECT]);
    const { sdk } = setup({
      pullData: { [NEW_KIND]: newKind },
      invokeMethodResults: {
        createKind: {
          createdFacts: ['99001'],
          returnMap: { newKind: { uid: NEW_KIND, quintType: 'physicalObject', nature: 'kind', model: newKind } },
        },
      },
    });

    await expect(sdk.physicalObjectOps.createKind({ name: 'office' })).resolves.toEqual(newKind);
  });
});
