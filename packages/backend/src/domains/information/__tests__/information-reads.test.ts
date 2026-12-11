/**
 * InformationOperations — reading pieces of information (#200)
 *
 * `getPiece` flattens the model `get(uid)` answers for a piece of
 * information (systema-relica#1360). `getAbout` is one GEL query whose
 * result is its last statement: the aboutness facts to pieces of
 * information.
 */

import { EntityData } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
  makeGetEntityResponse,
} from '../../../__tests__/utils/test-helpers';
import { MockPortalConfig } from '../../../adapters/__mocks__/portal-adapter.mock';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const NOTE_UID = '1000007014';
const PERSON = '1000000087';

/** The model getEntity answers for a note since systema-relica#1360 (trimmed from dev). */
const NOTE_MODEL: EntityData = {
  _uid: NOTE_UID,
  _factUid: '2000008704',
  _taxonomy: ['490217', '910003', '970002', '790229', '730000'],
  name: { _factUid: '2000008704', value: 'Demo runthrough feedback' },
  text: { _factUid: '2000008704', value: 'the runthrough went well, but Mike prefers morning meetings' },
  kinds: [
    {
      _uid: '490217',
      _factUid: '2000008704',
      uid: { _factUid: '2000008704', value: '490217' },
      name: { _factUid: '2000008704', value: 'note' },
    },
  ],
  subjects: [
    {
      _uid: PERSON,
      _factUid: '2000008706',
      uid: { _factUid: '2000008706', value: PERSON },
      name: { _factUid: '2000008706', value: 'Theo Hale' },
      relationUid: { _factUid: '2000008706', value: '5046' },
      relation: { _factUid: '2000008706', value: 'is described in' },
    },
  ],
  carriers: [],
};

function setup(config: MockPortalConfig = {}) {
  const portal = createTestPortalClient(config);
  const sdk = new RelicaBackendSDK(portal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { portal, sdk };
}

describe('InformationOperations — read pieces of information', () => {
  describe('getPiece()', () => {
    it('flattens the piece-of-information model get(uid) answers', async () => {
      const { sdk } = setup({ invokeMethodResults: { getEntity: makeGetEntityResponse(NOTE_MODEL) } });

      await expect(sdk.information.getPiece(NOTE_UID)).resolves.toEqual({
        uid: NOTE_UID,
        name: 'Demo runthrough feedback',
        text: 'the runthrough went well, but Mike prefers morning meetings',
        kinds: [{ uid: '490217', name: 'note' }],
        subjects: [{ uid: PERSON, name: 'Theo Hale', relationUid: '5046', relation: 'is described in' }],
        carriers: [],
      });
    });

    it('answers an empty text when the piece has none', async () => {
      const { text: _text, ...withoutText } = NOTE_MODEL;
      const { sdk } = setup({
        invokeMethodResults: { getEntity: makeGetEntityResponse(withoutText as EntityData) },
      });

      await expect(sdk.information.getPiece(NOTE_UID)).resolves.toMatchObject({ text: '' });
    });

    it('throws for a thing that is not a piece of information', async () => {
      const pump: EntityData = { _uid: '42', _taxonomy: ['730044'], name: { value: 'pump' } };
      const { sdk } = setup({ invokeMethodResults: { getEntity: makeGetEntityResponse(pump) } });

      await expect(sdk.information.getPiece('42')).rejects.toThrow('42 is not a piece of information');
    });
  });

  describe('getAbout()', () => {
    const QUERY = `?1.info > 1726 > ?2\n${PERSON} > 1273 > ?1.info`;

    it('runs one GEL query with the 1726 filter first, answering each piece with its relation', async () => {
      const aboutFact = {
        fact_uid: '2000008706',
        lh_object_uid: PERSON,
        lh_object_name: 'Theo Hale',
        rel_type_uid: '5046',
        rel_type_name: 'is described in',
        rh_object_uid: NOTE_UID,
        rh_object_name: 'Demo runthrough feedback',
      };
      const { portal, sdk } = setup({
        // A piece of two kinds comes back once per kind
        queryExecuteResults: { [QUERY]: { success: true, data: { facts: [aboutFact, aboutFact], totalCount: 2 } } },
      });

      const result = await sdk.information.getAbout(PERSON);

      expect(result).toEqual([
        { uid: NOTE_UID, name: 'Demo runthrough feedback', relationUid: '5046', relation: 'is described in' },
      ]);
      const [call] = portal.getCallsTo('queryExecute');
      expect(call.args[1]).toBe(QUERY);
      expect(call.args[2]).toEqual({ page: 1, pageSize: 100 });
    });

    it('passes the page and page size', async () => {
      const { portal, sdk } = setup();

      await sdk.information.getAbout(PERSON, { page: 3, pageSize: 10 });

      expect(portal.getCallsTo('queryExecute')[0].args[2]).toEqual({ page: 3, pageSize: 10 });
    });

    it('throws when the query is refused, rather than answering an empty list', async () => {
      const { sdk } = setup({
        queryExecuteResults: { [QUERY]: { success: false, error: 'Invalid query syntax', statusCode: 400 } },
      });

      await expect(sdk.information.getAbout(PERSON)).rejects.toThrow(`getAbout(${PERSON}): Invalid query syntax`);
    });
  });
});
