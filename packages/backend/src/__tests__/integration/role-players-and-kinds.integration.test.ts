import type { Uid } from '@corpus-relica/sdk-protocol';
import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: role players and kinds under a supertype (#202)
 *
 * Reads the kinds that can play reference location and place, makes a
 * physical object kind under area, refuses one under aspect, and makes an
 * individual of a new kind as one script. Writes to the caller's default
 * collection and deletes what it made.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  PortalAPITestClient,
  createPortalTestClient,
  cleanupTestEntities,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';

const PLACE = '551215';
const REFERENCE_LOCATION = '5137';
const MATERIAL = '160177';
const AREA = '730020';

describeIntegration('Role players and kinds under a supertype integration (#202)', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  const made: Uid[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;
  }, 30000);

  afterAll(async () => {
    // Individuals before the kinds they are classified as
    await cleanupTestEntities(portalClient, [...made].reverse());
  }, 30000);

  test("reference location's players: its own and its subtype roles', each once", async () => {
    const players = await sdk.roles.getPossiblePlayers(REFERENCE_LOCATION);

    const uids = players.map((p) => p.uid);
    expect(uids).toEqual(expect.arrayContaining([QuintessentialTypes.PHYSICAL_OBJECT, MATERIAL]));
    expect(new Set(uids).size).toBe(uids.length);
    expect(players.every((p) => p.roleUid === REFERENCE_LOCATION)).toBe(true);
    expect(players.find((p) => p.uid === MATERIAL)).toMatchObject({ name: 'material', category: 'physicalObject' });
  }, 30000);

  test('place with its supertype roles adds material through reference location, and no kind above every category', async () => {
    const players = await sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true });

    expect(players.find((p) => p.uid === MATERIAL)).toMatchObject({ roleUid: REFERENCE_LOCATION, category: 'physicalObject' });
    // Declared on individual relator and relator, but above every category
    expect(players.map((p) => p.uid)).not.toContain('730067');
    expect(players.map((p) => p.uid)).not.toContain(QuintessentialTypes.ANYTHING);
    // The asked role's own players come first
    const firstSupertypePlayer = players.findIndex((p) => p.roleUid !== PLACE);
    expect(players.slice(firstSupertypePlayer).every((p) => p.roleUid !== PLACE)).toBe(true);
  }, 30000);

  test('createKind under area reads back with area in its taxonomy', async () => {
    const kind = await sdk.physicalObjectOps.createKind({ name: `test-office-kind-${Date.now()}`, supertypeUid: AREA });
    made.push(kind._uid);

    expect(kind._taxonomy).toEqual(expect.arrayContaining([kind._uid, AREA, QuintessentialTypes.PHYSICAL_OBJECT]));
  }, 30000);

  test('createKind under a supertype outside the category is refused, and nothing is written', async () => {
    const name = `test-refused-kind-${Date.now()}`;

    await expect(
      sdk.physicalObjectOps.createKind({ name, supertypeUid: QuintessentialTypes.ASPECT })
    ).rejects.toThrow(`is not a kind of physical object (${QuintessentialTypes.PHYSICAL_OBJECT})`);

    const found = await sdk.portal.queryExecute(sdk._resolveAuthContext().token, `? > 1146 > ${QuintessentialTypes.ASPECT}`, {
      page: 1,
      pageSize: 10,
      filterOptions: { search: { field: 'lh_object_name', term: name, mode: 'contains' } },
    });
    expect(found.data?.facts ?? []).toEqual([]);
  }, 30000);

  test('createWithNewKind makes the kind under area and an individual of it, as one script', async () => {
    const suffix = Date.now();
    const { kindUid, uid } = await sdk.physicalObjectOps.createWithNewKind({
      name: `test my office ${suffix}`,
      kind: { name: `test-office-${suffix}`, supertypeUid: AREA },
    });
    made.push(kindUid, uid);

    const kind = await sdk.get(kindUid);
    expect(kind._taxonomy).toEqual(expect.arrayContaining([kindUid, AREA]));
    const office = await sdk.get(uid);
    expect(office._taxonomy).toEqual(expect.arrayContaining([kindUid, AREA, QuintessentialTypes.PHYSICAL_OBJECT]));
  }, 60000);
});
