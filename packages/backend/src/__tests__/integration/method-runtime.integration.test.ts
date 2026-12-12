import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: method list, dry runs and scripts (#185 §2, §3)
 *
 * Against a real Portal. The dry runs write nothing; the one commit makes a
 * single physical object, which is deleted afterwards.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { ScriptStep } from '@corpus-relica/sdk-protocol';
import {
  IntegrationTestClient,
  createPortalTestClient,
  cleanupTestEntities,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

const PHYSICAL_OBJECT = '730044';

describeIntegration('Method runtime integration (#185)', () => {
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

  describe('listMethods', () => {
    test("a kind lists its own methods, and with forIndividuals its individuals'", async () => {
      const kindSide = await sdk.methods.listMethods(PHYSICAL_OBJECT);
      const individualSide = await sdk.methods.listMethods(PHYSICAL_OBJECT, { forIndividuals: true });

      expect(kindSide.map((m) => m.name)).toContain('create');
      expect(individualSide.map((m) => m.name)).toContain('rename');
      expect(individualSide.map((m) => m.name)).not.toContain('create');
      expect(kindSide.find((m) => m.name === 'create')?.returns).toEqual(
        expect.arrayContaining([expect.objectContaining({ key: 'newEntity' })])
      );
    }, 15000);
  });

  describe('dryRun', () => {
    test('shows what create would write, writing nothing', async () => {
      const result = await sdk.methods.dryRun(PHYSICAL_OBJECT, 'create', {
        name: `test-dry-run-${Date.now()}`,
        kindUid: PHYSICAL_OBJECT,
      });

      expect(result.wouldCreate.length).toBeGreaterThan(0);
      expect(result.wouldDelete).toEqual([]);
      expect(result.validation?.valid).toBe(true);
    }, 30000);
  });

  describe('scripts', () => {
    test('a failing step is data: ok false with the failed step, no key', async () => {
      const run = await sdk.methods.dryRunScript([
        { let: 'thing', target: PHYSICAL_OBJECT, method: 'create', args: { name: `test-fail-${Date.now()}`, kindUid: PHYSICAL_OBJECT } },
        { target: '$thing', method: 'noSuchMethod' },
      ]);

      expect(run.ok).toBe(false);
      expect(run.failedStep?.index).toBe(1);
      expect(run.key).toBeUndefined();
    }, 60000);

    test('dry-run then commit a two-step script, all or nothing', async () => {
      const name = `test-script-${Date.now()}`;
      const steps: ScriptStep[] = [
        { let: 'thing', target: PHYSICAL_OBJECT, method: 'create', args: { name, kindUid: PHYSICAL_OBJECT } },
        { target: '$thing', method: 'rename', args: { name: `${name}-renamed` } },
      ];

      const run = await sdk.methods.dryRunScript(steps);
      expect(run.ok).toBe(true);
      expect(run.steps).toHaveLength(2);
      expect(run.key).toBeDefined();

      const commit = await sdk.methods.commitScript(steps, run.key!);
      expect(commit.outcome).toBe('committed');
      if (commit.outcome !== 'committed') return;

      const thingUid = commit.steps[0].values?.newEntity ?? commit.steps[0].values?.thing;
      if (!isUid(thingUid)) throw new Error(`the step answered no UID: ${JSON.stringify(thingUid)}`);
      testEntityUids.push(thingUid);

      const thing = await sdk.get(thingUid);
      expect(JSON.stringify(thing)).toContain(`${name}-renamed`);
    }, 120000);

    test('a commit with a key from another script is refused: changed', async () => {
      const steps: ScriptStep[] = [
        { target: PHYSICAL_OBJECT, method: 'create', args: { name: `test-changed-${Date.now()}`, kindUid: PHYSICAL_OBJECT } },
      ];

      const commit = await sdk.methods.commitScript(steps, 'not-the-dry-run-key');

      expect(commit.outcome).toBe('refused');
      if (commit.outcome === 'refused') expect(commit.reason).toBe('changed');
    }, 60000);
  });
});
