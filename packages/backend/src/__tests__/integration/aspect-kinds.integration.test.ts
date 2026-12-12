import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Aspect Kinds Integration Tests
 *
 * Integration tests for Aspect kind operations (creating user-defined subtypes).
 * Tests run against real Portal API.
 *
 * Methods tested:
 * - sdk.aspects.getKinds() - list all aspect subtypes
 * - sdk.aspects.getKind(kindUid) - fetch single aspect kind
 * - sdk.aspects.createKind({ name, description? }) - create new aspect subtype
 * - sdk.aspects.searchKinds(term, options?) - search aspect kinds by name
 *
 * Issue: #28
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { IBackendSDK } from '../../core/backend-sdk';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Aspect Kinds Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const createdKindUids: Uid[] = [];

  beforeAll(async () => {
    // Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());

    expect(loginResponse.success).toBe(true);

    // Create SDK instance
    const { sdk: testSdk } = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk;
  }, 10000);

  afterAll(async () => {
    // Cleanup: Delete any kinds we created during tests
    if (createdKindUids.length > 0 && portalClient) {
      try {
        await portalClient.deleteEntities({ uids: createdKindUids });
        console.log(`Cleaned up ${createdKindUids.length} test kind(s): ${createdKindUids.join(', ')}`);
      } catch (error) {
        console.error('Cleanup failed:', error);
      }
    }
  }, 15000);

  describe('getKinds()', () => {
    it('should return an array of aspect subtypes', async () => {
      const kinds = await sdk.aspects.getKinds();

      expect(Array.isArray(kinds)).toBe(true);
      // ASPECT should have existing subtypes in the database
      expect(kinds.length).toBeGreaterThan(0);

      console.log(`✓ getKinds returned ${kinds.length} aspect kinds`);
    }, 10000);

    it('should return kinds with expected structure', async () => {
      const kinds = await sdk.aspects.getKinds();

      // Each kind should have at minimum a UID and name
      const firstKind = kinds[0];
      expect(firstKind).toBeDefined();
      expect(firstKind.lh_object_uid || firstKind.uid).toBeDefined();
      expect(firstKind.lh_object_name || firstKind.name).toBeDefined();

      console.log(`✓ First kind structure validated: ${JSON.stringify(firstKind).slice(0, 100)}...`);
    }, 10000);
  });

  describe('getKind()', () => {
    let testKindUid: Uid;

    beforeAll(async () => {
      // Create a test kind to fetch
      const createResult = await sdk.aspects.createKind({
        name: `test-aspect-kind-${Date.now()}`,
        description: 'Test aspect kind for getKind test',
      });
      testKindUid = createResult._uid;
      createdKindUids.push(testKindUid);
    }, 10000);

    it('should fetch a single aspect kind by UID', async () => {
      const kind = await sdk.aspects.getKind(testKindUid);

      expect(kind).toBeDefined();
      expect(kind._uid).toBe(testKindUid);

      console.log(`✓ getKind fetched kind: ${kind.name?.value || kind.name}`);
    }, 10000);

    it('should return kind with taxonomy including ASPECT', async () => {
      const kind = await sdk.aspects.getKind(testKindUid);

      expect(kind._taxonomy).toBeDefined();
      expect(Array.isArray(kind._taxonomy)).toBe(true);
      expect(kind._taxonomy).toContain(QuintessentialTypes.ASPECT);

      console.log(`✓ Kind taxonomy validated: ${kind._taxonomy.join(', ')}`);
    }, 10000);

    it('should throw error for non-existent kind', async () => {
      const nonExistentUid = '999999999';

      await expect(sdk.aspects.getKind(nonExistentUid)).rejects.toThrow();

      console.log('✓ Non-existent kind throws error as expected');
    }, 10000);

    it('should throw error for non-Aspect kind', async () => {
      // Use a known physical object kind UID (not an aspect)
      const physicalObjectKindUid = QuintessentialTypes.PHYSICAL_OBJECT;

      await expect(sdk.aspects.getKind(physicalObjectKindUid)).rejects.toThrow(
        /not an Aspect kind/i
      );

      console.log('✓ Non-Aspect kind throws appropriate error');
    }, 10000);
  });

  describe('createKind()', () => {
    it('should create a new aspect kind with name only', async () => {
      const name = `test-aspect-${Date.now()}-a`;

      const kind = await sdk.aspects.createKind({ name });
      createdKindUids.push(kind._uid);

      expect(kind).toBeDefined();
      expect(isUid(kind._uid)).toBe(true);
      expect(kind.name?.value || kind.name).toBe(name);

      console.log(`✓ Created kind with name only: UID ${kind._uid}`);
    }, 15000);

    it('should create a new aspect kind with name and description', async () => {
      const name = `test-aspect-${Date.now()}-b`;
      const description = 'A test aspect kind with description';

      const kind = await sdk.aspects.createKind({ name, description });
      createdKindUids.push(kind._uid);

      expect(kind).toBeDefined();
      expect(isUid(kind._uid)).toBe(true);

      console.log(`✓ Created kind with description: UID ${kind._uid}`);
    }, 15000);

    it('should create kind that is specialization of ASPECT', async () => {
      const name = `test-aspect-${Date.now()}-c`;

      const kind = await sdk.aspects.createKind({ name });
      createdKindUids.push(kind._uid);

      // Verify taxonomy includes ASPECT
      expect(kind._taxonomy).toBeDefined();
      expect(kind._taxonomy).toContain(QuintessentialTypes.ASPECT);

      console.log(`✓ Created kind is specialization of ASPECT (taxonomy: ${kind._taxonomy.join(', ')})`);
    }, 15000);

    it('should throw error when name is empty', async () => {
      await expect(sdk.aspects.createKind({ name: '' })).rejects.toThrow(/name is required/i);

      console.log('✓ Empty name throws error as expected');
    }, 10000);

    it('should throw error when name is whitespace only', async () => {
      await expect(sdk.aspects.createKind({ name: '   ' })).rejects.toThrow(/name is required/i);

      console.log('✓ Whitespace-only name throws error as expected');
    }, 10000);
  });

  describe('searchKinds()', () => {
    let searchableKindUid: Uid;
    const uniqueSearchTerm = `uniqueaspect${Date.now()}`;

    beforeAll(async () => {
      // Create a kind with a unique searchable name
      const kind = await sdk.aspects.createKind({
        name: `${uniqueSearchTerm}-searchtest`,
        description: 'Kind created for search testing',
      });
      searchableKindUid = kind._uid;
      createdKindUids.push(searchableKindUid);

      // Small delay to allow Portal to index
      await new Promise(resolve => setTimeout(resolve, 500));
    }, 15000);

    it('should search kinds by term (contains mode - default)', async () => {
      const results = await sdk.aspects.searchKinds(uniqueSearchTerm);

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);

      // Should find our test kind
      const foundKind = results.find(
        (k: any) => (k.lh_object_uid || k.uid || k._uid) === searchableKindUid
      );
      expect(foundKind).toBeDefined();

      console.log(`✓ searchKinds (contains) found ${results.length} result(s)`);
    }, 15000);

    it('should search kinds with prefix mode', async () => {
      const results = await sdk.aspects.searchKinds(uniqueSearchTerm, { mode: 'prefix' });

      expect(Array.isArray(results)).toBe(true);
      // Should find our test kind that starts with the unique term
      expect(results.length).toBeGreaterThan(0);

      console.log(`✓ searchKinds (prefix) found ${results.length} result(s)`);
    }, 15000);

    it('should return empty array for non-matching search', async () => {
      const results = await sdk.aspects.searchKinds('zzz_nonexistent_aspect_xyz_999');

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBe(0);

      console.log('✓ searchKinds returns empty array for non-matching term');
    }, 15000);

    it('should handle fuzzy mode search', async () => {
      // Fuzzy search with slight variation
      const fuzzyTerm = uniqueSearchTerm.slice(0, -2); // Remove last 2 chars

      const results = await sdk.aspects.searchKinds(fuzzyTerm, { mode: 'fuzzy' });

      expect(Array.isArray(results)).toBe(true);
      // Fuzzy should still find results (implementation dependent)

      console.log(`✓ searchKinds (fuzzy) returned ${results.length} result(s)`);
    }, 15000);
  });

  describe('Integration: Full Kind Lifecycle', () => {
    it('should create, retrieve, and delete an aspect kind', async () => {
      const name = `lifecycle-test-aspect-${Date.now()}`;

      // Create
      const created = await sdk.aspects.createKind({
        name,
        description: 'Full lifecycle test',
      });
      const kindUid = created._uid;

      expect(isUid(kindUid)).toBe(true);
      console.log(`✓ Created: ${kindUid}`);

      // Retrieve via getKind
      const retrieved = await sdk.aspects.getKind(kindUid);
      expect(retrieved._uid).toBe(kindUid);
      console.log(`✓ Retrieved: ${retrieved._uid}`);

      // Verify in getKinds list
      const allKinds = await sdk.aspects.getKinds();
      const foundInList = allKinds.find(
        (k: any) => (k.lh_object_uid || k.uid || k._uid) === kindUid
      );
      expect(foundInList).toBeDefined();
      console.log('✓ Found in getKinds list');

      // Search for it
      const searchResults = await sdk.aspects.searchKinds(name.slice(0, 20));
      const foundInSearch = searchResults.find(
        (k: any) => (k.lh_object_uid || k.uid || k._uid) === kindUid
      );
      expect(foundInSearch).toBeDefined();
      console.log('✓ Found via searchKinds');

      // Cleanup
      await portalClient.deleteEntities({ uids: [kindUid] });
      console.log(`✓ Deleted: ${kindUid}`);

      // Don't add to createdKindUids since we already deleted it
    }, 30000);
  });
});
