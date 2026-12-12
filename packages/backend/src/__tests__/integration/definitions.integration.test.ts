import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: definition edits (#185 §6)
 *
 * rename, addAlias, reclassify and getSubtypes against a real Portal, on
 * physical objects made for the test and deleted afterwards.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { EntityCommandType, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  IntegrationTestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

const COOLING_TOWER = '100029';
const SYNONYM = '1981';

describeIntegration('Definitions integration (#185)', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const testEntityUids: Uid[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;
  }, 10000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  async function makeThing(name: string): Promise<Uid> {
    const [thing] = await createTestEntities(portalClient, [{ kind: QuintessentialTypes.PHYSICAL_OBJECT, name }]);
    testEntityUids.push(thing.uid);
    return thing.uid;
  }

  test('rename, then the setName command, change the name', async () => {
    const suffix = Date.now();
    const uid = await makeThing(`test-rename-${suffix}`);

    await sdk.definitions.rename(uid, `test-renamed-${suffix}`);
    expect(JSON.stringify(await sdk.get(uid))).toContain(`test-renamed-${suffix}`);

    const result = await sdk.execute({ type: EntityCommandType.SET_NAME, entityUid: uid, args: { name: `test-set-${suffix}` } });
    expect(result.success).toBe(true);
    expect(JSON.stringify(await sdk.get(uid))).toContain(`test-set-${suffix}`);
  }, 60000);

  test('addAlias adds a synonym', async () => {
    const suffix = Date.now();
    const uid = await makeThing(`test-alias-${suffix}`);

    const added = await sdk.definitions.addAlias(uid, `test-synonym-${suffix}`, SYNONYM);

    expect(added.factUids.length).toBeGreaterThan(0);
  }, 30000);

  test('reclassify moves an individual to another kind', async () => {
    const uid = await makeThing(`test-reclassify-${Date.now()}`);

    const moved = await sdk.definitions.reclassify(uid, QuintessentialTypes.PHYSICAL_OBJECT, COOLING_TOWER);

    expect(moved.factUids.length).toBeGreaterThan(0);
    const thing = await sdk.get(uid);
    expect(thing._taxonomy).toContain(COOLING_TOWER);
  }, 30000);

  test('getSubtypes answers a kind\'s direct subtypes', async () => {
    const subtypes = await sdk.definitions.getSubtypes(COOLING_TOWER);

    expect(subtypes.length).toBeGreaterThan(0);
    expect(subtypes.every((s) => s._uid !== COOLING_TOWER)).toBe(true);
  }, 15000);
});
