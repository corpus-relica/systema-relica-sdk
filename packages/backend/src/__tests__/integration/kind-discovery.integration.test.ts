import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: kind-discovery umbrella (#172) + createKind (#174)
 *
 * Verifies `getKinds()` + `searchKinds()` on all four domains added in
 * #172 — states, occurrences, roles, relations — against a live portal.
 *
 * Also verifies `createKind()` on the three domains added in #174
 * (states, roles, relations) — creates one fresh kind per domain,
 * verifies readback shape, cleans up on teardown.
 *
 * Requires a running Portal instance (PORTAL_API_URL).
 */

import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { IBackendSDK } from '../../core/backend-sdk';
import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Kind-discovery umbrella integration (#172, #174)', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const createdKindUids: Uid[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);

    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;
  }, 15000);

  afterAll(async () => {
    if (createdKindUids.length > 0 && portalClient) {
      try {
        await portalClient.deleteEntities({ uids: createdKindUids });
        console.log(`Cleaned up ${createdKindUids.length} test kind(s): ${createdKindUids.join(', ')}`);
      } catch (error) {
        console.error('Cleanup failed:', error);
      }
    }
  }, 15000);

  describe('sdk.states', () => {
    it('getKinds() returns an array of STATE subtypes', async () => {
      const kinds = await sdk.states.getKinds();
      expect(Array.isArray(kinds)).toBe(true);
      console.log(`✓ sdk.states.getKinds returned ${kinds.length} kinds`);
    }, 20000);

    it('searchKinds() returns matching facts or empty array', async () => {
      const results = await sdk.states.searchKinds('state');
      expect(Array.isArray(results)).toBe(true);
      console.log(`✓ sdk.states.searchKinds('state') returned ${results.length} result(s)`);
    }, 20000);

    it('searchKinds() with nonsense term returns empty array', async () => {
      const results = await sdk.states.searchKinds('zzz_nonexistent_xyz_999');
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBe(0);
    }, 20000);

    describe('createKind() (#174)', () => {
      it('creates a new STATE kind and returns it with STATE in taxonomy', async () => {
        const name = `test-state-kind-${Date.now()}`;
        const description = 'Integration-test state kind (auto-cleaned)';

        const kind = await sdk.states.createKind({ name, description });
        createdKindUids.push(kind._uid);

        expect(kind).toBeDefined();
        expect(isUid(kind._uid)).toBe(true);
        expect(kind._taxonomy).toBeDefined();
        expect(kind._taxonomy).toContain(QuintessentialTypes.STATE);

        console.log(`✓ sdk.states.createKind created kind ${kind._uid} (${name})`);
      }, 20000);

      it('throws when name is empty', async () => {
        await expect(sdk.states.createKind({ name: '' })).rejects.toThrow(/name is required/i);
      }, 10000);
    });
  });

  describe('sdk.occurrences', () => {
    it('getKinds() returns an array of OCCURRENCE subtypes (raw facts after #172 BREAKING)', async () => {
      const kinds = await sdk.occurrences.getKinds();
      expect(Array.isArray(kinds)).toBe(true);
      // Post-#172 shape: raw subtype facts with lh_object_uid / lh_object_name
      if (kinds.length > 0) {
        const first = kinds[0];
        expect(first.lh_object_uid ?? first.uid).toBeDefined();
      }
      console.log(`✓ sdk.occurrences.getKinds returned ${kinds.length} kinds`);
    }, 20000);

    it('searchKinds() returns matching facts or empty array', async () => {
      const results = await sdk.occurrences.searchKinds('event');
      expect(Array.isArray(results)).toBe(true);
      console.log(`✓ sdk.occurrences.searchKinds('event') returned ${results.length} result(s)`);
    }, 20000);
  });

  describe('sdk.roles', () => {
    it('getKinds() returns an array of ROLE subtypes', async () => {
      const kinds = await sdk.roles.getKinds();
      expect(Array.isArray(kinds)).toBe(true);
      console.log(`✓ sdk.roles.getKinds returned ${kinds.length} kinds`);
    }, 20000);

    it('searchKinds() returns matching facts or empty array', async () => {
      const results = await sdk.roles.searchKinds('role');
      expect(Array.isArray(results)).toBe(true);
      console.log(`✓ sdk.roles.searchKinds('role') returned ${results.length} result(s)`);
    }, 20000);

    describe('createKind() (#174)', () => {
      it('creates a new ROLE kind and returns it with ROLE in taxonomy', async () => {
        const name = `test-role-kind-${Date.now()}`;
        const description = 'Integration-test role kind (auto-cleaned)';

        const kind = await sdk.roles.createKind({ name, description });
        createdKindUids.push(kind._uid);

        expect(kind).toBeDefined();
        expect(isUid(kind._uid)).toBe(true);
        expect(kind._taxonomy).toBeDefined();
        expect(kind._taxonomy).toContain(QuintessentialTypes.ROLE);

        console.log(`✓ sdk.roles.createKind created kind ${kind._uid} (${name})`);
      }, 20000);

      it('throws when name is empty', async () => {
        await expect(sdk.roles.createKind({ name: '' })).rejects.toThrow(/name is required/i);
      }, 10000);
    });
  });

  describe('sdk.relations', () => {
    it('getKinds() returns an array of RELATION subtypes', async () => {
      const kinds = await sdk.relations.getKinds();
      expect(Array.isArray(kinds)).toBe(true);
      console.log(`✓ sdk.relations.getKinds returned ${kinds.length} kinds`);
    }, 20000);

    it('searchKinds() returns matching facts or empty array', async () => {
      const results = await sdk.relations.searchKinds('relation');
      expect(Array.isArray(results)).toBe(true);
      console.log(`✓ sdk.relations.searchKinds('relation') returned ${results.length} result(s)`);
    }, 20000);

    describe('createKind() (#174)', () => {
      it('creates a new RELATION kind and returns it with RELATION in taxonomy', async () => {
        const name = `test-relation-kind-${Date.now()}`;
        const description = 'Integration-test relation kind (auto-cleaned)';

        const kind = await sdk.relations.createKind({ name, description });
        createdKindUids.push(kind._uid);

        expect(kind).toBeDefined();
        expect(isUid(kind._uid)).toBe(true);
        expect(kind._taxonomy).toBeDefined();
        expect(kind._taxonomy).toContain(QuintessentialTypes.RELATION);

        console.log(`✓ sdk.relations.createKind created kind ${kind._uid} (${name})`);
      }, 20000);

      it('throws when name is empty', async () => {
        await expect(sdk.relations.createKind({ name: '' })).rejects.toThrow(/name is required/i);
      }, 10000);
    });
  });
});
