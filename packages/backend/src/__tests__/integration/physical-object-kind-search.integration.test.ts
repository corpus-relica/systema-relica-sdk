/**
 * Physical Object Kind Search Integration Tests
 *
 * Integration tests for Physical Object kind search operations.
 * Tests run against real Portal API.
 *
 * Methods tested:
 * - sdk.physicalObjectOps.searchKinds(term, options?) - search kinds by name
 *
 * Issue: #90
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
} from './test-setup';
import { RelicaBackendSDK } from '../../core/backend-sdk';

describe('Physical Object Kind Search Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let sdk: RelicaBackendSDK;

  beforeAll(async () => {
    // Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: 'HugoEbris',
      password: '***REMOVED***',
    });

    expect(loginResponse.success).toBe(true);

    // Create SDK instance
    const { sdk: testSdk } = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk;
  }, 10000);

  describe('searchKinds()', () => {
    it('should search physical object kinds by term (contains mode - default)', async () => {
      // Search for "pump" - should find pump-related kinds
      const results = await sdk.physicalObjectOps.searchKinds('pump');

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);

      // Results should have fact structure with lh_object_uid and lh_object_name
      const firstResult = results[0];
      expect(firstResult.lh_object_uid).toBeDefined();
      expect(firstResult.lh_object_name).toBeDefined();

      console.log(`✓ searchKinds (contains) found ${results.length} result(s) for "pump"`);
    }, 15000);

    it('should search physical object kinds with prefix mode', async () => {
      // Search for kinds starting with "cent" (e.g., "centrifugal pump")
      const results = await sdk.physicalObjectOps.searchKinds('cent', { mode: 'prefix' });

      expect(Array.isArray(results)).toBe(true);
      // May or may not have results depending on database content

      if (results.length > 0) {
        // All results should start with "cent" (case-insensitive)
        results.forEach((kind) => {
          expect(kind.lh_object_name.toLowerCase().startsWith('cent')).toBe(true);
        });
      }

      console.log(`✓ searchKinds (prefix) found ${results.length} result(s) for "cent"`);
    }, 15000);

    it('should return empty array for non-matching search', async () => {
      const results = await sdk.physicalObjectOps.searchKinds('zzz_nonexistent_kind_xyz_999');

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBe(0);

      console.log('✓ searchKinds returns empty array for non-matching term');
    }, 15000);

    it('should handle fuzzy mode search', async () => {
      // Fuzzy search - might find results even with slight variation
      const results = await sdk.physicalObjectOps.searchKinds('valv', { mode: 'fuzzy' });

      expect(Array.isArray(results)).toBe(true);
      // Fuzzy behavior is implementation-dependent

      console.log(`✓ searchKinds (fuzzy) returned ${results.length} result(s) for "valv"`);
    }, 15000);

    it('should find specific known physical object kinds', async () => {
      // Search for common physical object kinds that should exist
      const pumpResults = await sdk.physicalObjectOps.searchKinds('pump');
      const valveResults = await sdk.physicalObjectOps.searchKinds('valve');
      const tankResults = await sdk.physicalObjectOps.searchKinds('tank');

      // At least one result for common industrial equipment types
      expect(pumpResults.length).toBeGreaterThan(0);
      expect(valveResults.length).toBeGreaterThan(0);
      expect(tankResults.length).toBeGreaterThan(0);

      console.log(`✓ Found known kinds: pump(${pumpResults.length}), valve(${valveResults.length}), tank(${tankResults.length})`);
    }, 20000);

    it('should return facts with expected structure', async () => {
      const results = await sdk.physicalObjectOps.searchKinds('pump');

      expect(results.length).toBeGreaterThan(0);

      const kind = results[0];
      // Standard Portal fact fields
      expect(typeof kind.lh_object_uid).toBe('number');
      expect(typeof kind.lh_object_name).toBe('string');

      console.log(`✓ Kind structure validated: { lh_object_uid: ${kind.lh_object_uid}, lh_object_name: "${kind.lh_object_name}" }`);
    }, 15000);
  });
});
