import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: owned collections (#185 §5)
 *
 * Creates a throwaway collection, writes a thing into it through a script,
 * checks references, empties it and drops it. Everything it makes is gone
 * at the end.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { PortalRequestError, ScriptStep } from '@corpus-relica/sdk-protocol';
import { IntegrationTestClient, createPortalTestClient, createIntegrationTestSdk, describeIntegration, testCredentials } from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

const PHYSICAL_OBJECT = '730044';

async function login(portalClient: IntegrationTestClient): Promise<IBackendSDK> {
  const loginResponse = await portalClient.login(testCredentials());
  expect(loginResponse.success).toBe(true);
  return createIntegrationTestSdk(loginResponse.access_token).sdk;
}

describeIntegration('Collections integration (#185)', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  let collectionUid: Uid | undefined;

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    sdk = await login(portalClient);
  }, 10000);

  afterAll(async () => {
    if (collectionUid != null) {
      await sdk.collections.drop(collectionUid, { confirmReferences: true }).catch(() => undefined);
    }
  }, 30000);

  test('lists the caller\'s collections with their marks', async () => {
    const collections = await sdk.collections.list();

    expect(collections.length).toBeGreaterThan(0);
    expect(collections.filter((c) => c.isDefault)).toHaveLength(1);
    for (const c of collections) {
      expect(c).toEqual(
        expect.objectContaining({
          uid: expect.any(String),
          isOwned: expect.any(Boolean),
          isDefault: expect.any(Boolean),
          isPublic: expect.any(Boolean),
          writable: expect.any(Boolean),
        })
      );
    }
  }, 15000);

  test('create, write into it, read references, empty, drop', async () => {
    const created = await sdk.collections.create(`test-collection-${Date.now()}`, 'SDK #185 integration test');
    collectionUid = created.uid;
    expect(isUid(created.uid)).toBe(true);

    // Owned at once, under the token that created it
    const listed = (await sdk.collections.list()).find((c) => c.uid === created.uid);
    expect(listed).toEqual(expect.objectContaining({ isOwned: true, isDefault: false }));

    const steps: ScriptStep[] = [
      { target: PHYSICAL_OBJECT, method: 'create', args: { name: `test-in-collection-${Date.now()}`, kindUid: PHYSICAL_OBJECT } },
    ];
    const run = await sdk.methods.dryRunScript(steps, { collectionUid: created.uid });
    expect(run.ok).toBe(true);
    const commit = await sdk.methods.commitScript(steps, run.key!, { collectionUid: created.uid });
    expect(commit.outcome).toBe('committed');
    if (commit.outcome === 'committed') {
      expect(commit.created.every((f) => f.collection_uid === created.uid)).toBe(true);
    }

    const references = await sdk.collections.references(created.uid);
    expect(references).toEqual(expect.objectContaining({ uid: created.uid, count: expect.any(Number) }));

    const emptied = await sdk.collections.empty(created.uid, { confirmReferences: true });
    expect(emptied.deletedFactCount).toBeGreaterThan(0);

    const dropped = await sdk.collections.drop(created.uid);
    expect(dropped.deletedCollection.uid).toBe(created.uid);
    collectionUid = undefined;
  }, 120000);

  test('a collection that does not exist cannot be dropped', async () => {
    const failure = await sdk.collections.drop('999999999').catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect([403, 404]).toContain(failure.statusCode);
  }, 15000);
});
