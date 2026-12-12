/**
 * Integration Tests: relateTo and the refusal reasons (#185 §1, §6)
 *
 * relateTo writes one fact; the same fact again is refused by Submit's
 * check (systema-relica#810, #1324) with a 422 naming the existing fact,
 * which the SDK parses into MethodInvokeError.duplicates.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { MethodInvokeError, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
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

const IS_CONTAINED_IN = '4692';

describeIntegration('Facts integration (#185)', () => {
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

  test('relateTo writes the fact; the same fact again is a 422 naming the existing one', async () => {
    const suffix = Date.now();
    const [item, box] = await createTestEntities(portalClient, [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-item-${suffix}` },
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-box-${suffix}` },
    ]);
    testEntityUids.push(item.uid, box.uid);

    const related = await sdk.facts.relateTo(item.uid, IS_CONTAINED_IN, box.uid);
    expect(related.factUids).toHaveLength(1);

    const failure = await sdk.facts.relateTo(item.uid, IS_CONTAINED_IN, box.uid).catch((e) => e);

    expect(failure).toBeInstanceOf(MethodInvokeError);
    expect(failure.statusCode).toBe(422);
    expect(failure.duplicates).toEqual([
      { description: expect.stringContaining(`test-item-${suffix}`), factUid: related.factUids[0] },
    ]);
  }, 60000);
});
