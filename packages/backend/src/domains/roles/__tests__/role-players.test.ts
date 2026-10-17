/**
 * RoleOperations — the kinds that can play a role (#202)
 *
 * `getPossiblePlayers` answers the platform method's players (the role and
 * its subtype roles), each once. `includeSupertypeRoles` adds the players
 * declared exactly on each role above it, nearest first, up to role 160170.
 */

import { EntityData, MethodInvokeError, MethodInvokeResult, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { MockPortalConfig } from '../../../adapters/__mocks__/portal-adapter.mock';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const PLACE = 551215;
const REFERENCE_LOCATION = 5137;
const INDIVIDUAL_RELATOR = 4823;
const ROLE = QuintessentialTypes.ROLE;

const GEOGRAPHICAL_AREA = 700073;
const MATERIAL = 160177;
const PHYSICAL_OBJECT = QuintessentialTypes.PHYSICAL_OBJECT;

const PLACE_ENTITY: EntityData = {
  _uid: PLACE,
  name: { value: 'place' },
  _taxonomy: [PLACE, REFERENCE_LOCATION, INDIVIDUAL_RELATOR, ROLE, 790229, 730000],
};

function hydrated(uid: number, name: string) {
  return {
    uid,
    quintType: 'physicalObject' as const,
    nature: 'kind' as const,
    model: { _uid: uid, name: { _factUid: 1, value: name }, _taxonomy: [uid, PHYSICAL_OBJECT, 730000] },
  };
}

/** What getPossiblePlayers answers on place: geographical area, twice. */
const PLACE_PLAYERS: MethodInvokeResult = {
  returnMap: { players: [hydrated(GEOGRAPHICAL_AREA, 'geographical area'), hydrated(GEOGRAPHICAL_AREA, 'geographical area')] },
};

function exactPlayers(roleUid: number, ...players: Array<[number, string]>) {
  return {
    [`? > 4714 > =${roleUid}`]: {
      success: true as const,
      data: {
        facts: players.map(([uid, name]) => ({ lh_object_uid: uid, lh_object_name: name, rel_type_uid: 4714, rh_object_uid: roleUid })),
        totalCount: players.length,
      },
    },
  };
}

function setup(config: MockPortalConfig = {}) {
  const portal = createTestPortalClient(config);
  const sdk = new RelicaBackendSDK(portal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { portal, sdk };
}

describe('RoleOperations — getPossiblePlayers()', () => {
  it("answers the platform's players each once, found through the asked role", async () => {
    const { portal, sdk } = setup({ invokeMethodResults: { getPossiblePlayers: PLACE_PLAYERS } });

    const players = await sdk.roles.getPossiblePlayers(PLACE);

    expect(players).toEqual([
      { uid: GEOGRAPHICAL_AREA, name: 'geographical area', category: 'physicalObject', roleUid: PLACE },
    ]);
    const calls = portal.getCallsTo('invokeMethod');
    expect(calls.map((c) => [c.args[1], c.args[2], c.args[3]])).toEqual([[PLACE, 'getPossiblePlayers', {}]]);
    expect(portal.getCallsTo('queryExecute')).toHaveLength(0);
  });

  it('answers [] for a role with no players', async () => {
    const { sdk } = setup({ invokeMethodResults: { getPossiblePlayers: { returnMap: { players: [] } } } });

    await expect(sdk.roles.getPossiblePlayers(PLACE)).resolves.toEqual([]);
  });

  it('adds the players declared on each role above it, nearest first, up to role 160170', async () => {
    const { portal, sdk } = setup({
      invokeMethodResults: { getPossiblePlayers: PLACE_PLAYERS },
      pullData: {
        [PLACE]: PLACE_ENTITY,
        [MATERIAL]: { _uid: MATERIAL, name: { value: 'material' }, _taxonomy: [MATERIAL, PHYSICAL_OBJECT, 730000] },
        [PHYSICAL_OBJECT]: { _uid: PHYSICAL_OBJECT, name: { value: 'physical object' }, _taxonomy: [PHYSICAL_OBJECT, 730000] },
      },
      queryExecuteResults: {
        ...exactPlayers(REFERENCE_LOCATION, [MATERIAL, 'material']),
        // Already listed through place: not added again
        ...exactPlayers(INDIVIDUAL_RELATOR, [PHYSICAL_OBJECT, 'physical object'], [GEOGRAPHICAL_AREA, 'geographical area']),
      },
    });

    const players = await sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true });

    expect(players.map((p) => [p.uid, p.name, p.roleUid])).toEqual([
      [GEOGRAPHICAL_AREA, 'geographical area', PLACE],
      [MATERIAL, 'material', REFERENCE_LOCATION],
      [PHYSICAL_OBJECT, 'physical object', INDIVIDUAL_RELATOR],
    ]);
    expect(players[1].category).toBe('physicalObject');

    // One exact query per role above place, ROLE included, nothing above it
    const queries = portal.getCallsTo('queryExecute').map((c) => c.args[1]);
    expect(queries).toEqual([`? > 4714 > =${REFERENCE_LOCATION}`, `? > 4714 > =${INDIVIDUAL_RELATOR}`, `? > 4714 > =${ROLE}`]);
    expect(portal.getCallsTo('queryExecute')[0].args[2]).toEqual({ page: 1, pageSize: 500 });

    // The already-listed player isn't read again
    const reads = portal.getCallsTo('invokeMethod').filter((c) => c.args[2] === 'getEntity').map((c) => c.args[1]);
    expect(reads).toEqual([PLACE, MATERIAL, PHYSICAL_OBJECT]);
  });

  it('leaves out kinds above every category, as the platform method does', async () => {
    const { portal, sdk } = setup({
      invokeMethodResults: { getPossiblePlayers: PLACE_PLAYERS },
      pullData: { [PLACE]: PLACE_ENTITY, [730067]: null },
      queryExecuteResults: {
        ...exactPlayers(INDIVIDUAL_RELATOR, [730067, 'individual object']),
        ...exactPlayers(ROLE, [730000, 'anything']),
      },
    });
    // getEntity answers no entity for individual object, and a 422 for anything
    const invoke = portal.invokeMethod.bind(portal);
    jest.spyOn(portal, 'invokeMethod').mockImplementation(async (token, uid, method, ...rest) => {
      if (uid === 730000 && method === 'getEntity') {
        throw new MethodInvokeError('Cannot determine quintessential type for UID 730000', 'getEntity', 730000, 422);
      }
      return invoke(token, uid, method, ...rest);
    });

    const players = await sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true });

    expect(players.map((p) => p.uid)).toEqual([GEOGRAPHICAL_AREA]);
  });

  it('rethrows other getEntity failures', async () => {
    const { portal, sdk } = setup({
      invokeMethodResults: { getPossiblePlayers: PLACE_PLAYERS },
      pullData: { [PLACE]: PLACE_ENTITY },
      queryExecuteResults: exactPlayers(REFERENCE_LOCATION, [MATERIAL, 'material']),
    });
    const invoke = portal.invokeMethod.bind(portal);
    jest.spyOn(portal, 'invokeMethod').mockImplementation(async (token, uid, method, ...rest) => {
      if (uid === MATERIAL) throw new MethodInvokeError('Not allowed', 'getEntity', MATERIAL, 403);
      return invoke(token, uid, method, ...rest);
    });

    await expect(sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true })).rejects.toThrow('Not allowed');
  });

  it('throws when a supertype role query is refused', async () => {
    const { sdk } = setup({
      invokeMethodResults: { getPossiblePlayers: PLACE_PLAYERS },
      pullData: { [PLACE]: PLACE_ENTITY },
      queryExecuteResults: {
        [`? > 4714 > =${REFERENCE_LOCATION}`]: { success: false, error: 'Invalid query syntax', statusCode: 400 },
      },
    });

    await expect(sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true })).rejects.toThrow(
      `getPossiblePlayers(${PLACE}): Invalid query syntax`
    );
  });

  it("throws for supertype roles of a thing that isn't a role", async () => {
    const { sdk } = setup({
      invokeMethodResults: { getPossiblePlayers: { returnMap: { players: [] } } },
      pullData: { 42: { _uid: 42, name: { value: 'pump' }, _taxonomy: [42, PHYSICAL_OBJECT, 730000] } },
    });

    await expect(sdk.roles.getPossiblePlayers(42, { includeSupertypeRoles: true })).rejects.toThrow('42 is not a role');
  });
});
