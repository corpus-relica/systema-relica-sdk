/**
 * Integration Tests: hybrid search (#185 §4)
 *
 * Read-only, against a real Portal.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { PortalRequestError } from '@corpus-relica/sdk-protocol';
import { createPortalTestClient, createIntegrationTestSdk, describeIntegration, testCredentials } from './test-setup';

const PHYSICAL_OBJECT = '730044';

describeIntegration('Search integration (#185)', () => {
  let sdk: IBackendSDK;

  beforeAll(async () => {
    const portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;
  }, 10000);

  test('finds things by name, one hit per thing, best first', async () => {
    const { hits, retrieval } = await sdk.search('pump', { limit: 5, vectors: false });

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(5);
    expect(new Set(hits.map((h) => h.uid)).size).toBe(hits.length);
    expect(hits[0]).toEqual(
      expect.objectContaining({ uid: expect.any(String), matchedName: expect.any(String), parents: expect.any(Array) })
    );
    expect(retrieval.vectors).toBe('skipped');
  }, 30000);

  test('tolerates a typo', async () => {
    const { hits } = await sdk.search('centrifgal pump', { limit: 5, vectors: false });

    expect(hits.some((h) => /centrifugal pump/i.test(h.name))).toBe(true);
  }, 30000);

  test('a constraint filter keeps only kinds under the given kind', async () => {
    const { hits } = await sdk.search('pump', {
      filter: { type: 'constraint', uid: PHYSICAL_OBJECT },
      limit: 10,
      vectors: false,
    });

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.nature === 'kind')).toBe(true);
    expect(hits.every((h) => h.category === 'physical-object')).toBe(true);
  }, 30000);

  test('a collection that is not one of the caller\'s is refused', async () => {
    const failure = await sdk.search('pump', { collectionUid: '999999999' }).catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.message).toContain('not one of your collections');
  }, 30000);
});
