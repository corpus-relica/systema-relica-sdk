/**
 * Integration Tests: model preview and submit (#185 §7)
 *
 * Previews and submits an Individual Physical Object payload into a
 * throwaway collection, then drops the collection, taking the facts with it.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { ModellingPayload } from '@corpus-relica/sdk-protocol';
import { createPortalTestClient, createIntegrationTestSdk, describeIntegration, testCredentials } from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

const PHYSICAL_OBJECT = '730044';

describeIntegration('Modelling integration (#185)', () => {
  let sdk: IBackendSDK;
  let collectionUid: Uid | undefined;

  beforeAll(async () => {
    const portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;
  }, 10000);

  afterAll(async () => {
    if (collectionUid != null) {
      await sdk.collections.drop(collectionUid, { confirmReferences: true }).catch(() => undefined);
    }
  }, 30000);

  test('preview, then submit with its key: written; a stale key is refused', async () => {
    const collection = await sdk.collections.create(`test-modelling-${Date.now()}`);
    collectionUid = collection.uid;

    const payload: ModellingPayload = {
      modelType: 'individual-physical-object',
      uid: '1',
      name: `test-modelled-${Date.now()}`,
      nature: 'individual',
      category: 'physical-object',
      kinds: [PHYSICAL_OBJECT],
      description: 'made by the SDK #185 integration test',
      alt_names: { synonyms: [], abbrevs: [], codes: [] },
      aspects: [],
      involvements: [],
      wholes: [],
      meta: { collection: { uid: collection.uid, name: collection.name } },
    };

    const preview = await sdk.modelling.preview(payload);
    expect(preview.facts.length).toBeGreaterThan(0);
    expect(preview.key).toBeDefined();

    const stale = await sdk.modelling.submit(payload, 'not-the-preview-key');
    expect(stale.outcome).toBe('refused');

    const submit = await sdk.modelling.submit(payload, preview.key);
    expect(submit.outcome).toBe('written');
    if (submit.outcome === 'written') expect(submit.factIds.length).toBeGreaterThan(0);
  }, 120000);
});
