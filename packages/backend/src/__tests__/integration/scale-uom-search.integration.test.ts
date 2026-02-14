/**
 * Scale UoM Search Integration Tests
 *
 * Integration tests for UoM search operations.
 * Tests run against real Portal API.
 *
 * Methods tested:
 * - sdk.scales.searchUOMs(term, options?) - search UOMs by name
 *
 * Issue: #88
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
} from './test-setup';
import { RelicaBackendSDK } from '../../core/backend-sdk';

describe('Scale UoM Search Integration Tests', () => {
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

  describe('searchUOMs()', () => {
    it('should search UOMs by term (contains mode - default)', async () => {
      // Search for "cm" - should find cm, cm2, cm3, etc.
      const results = await sdk.scales.searchUOMs('cm');

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);

      // Results should have UnitOfMeasure structure
      const firstResult = results[0];
      expect(firstResult.uid).toBeDefined();
      expect(firstResult.name).toBeDefined();

      console.log(`✓ searchUOMs (contains) found ${results.length} result(s) for "cm"`);
    }, 15000);

    it('should search UOMs with prefix mode', async () => {
      // Search for UOMs starting with "kg"
      const results = await sdk.scales.searchUOMs('kg', { mode: 'prefix' });

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);

      // All results should start with "kg" (case-insensitive)
      results.forEach((uom) => {
        expect(uom.name.toLowerCase().startsWith('kg')).toBe(true);
      });

      console.log(`✓ searchUOMs (prefix) found ${results.length} result(s) for "kg"`);
    }, 15000);

    it('should return empty array for non-matching search', async () => {
      const results = await sdk.scales.searchUOMs('zzz_nonexistent_uom_xyz_999');

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBe(0);

      console.log('✓ searchUOMs returns empty array for non-matching term');
    }, 15000);

    it('should handle fuzzy mode search', async () => {
      // Fuzzy search - might find results even with slight variation
      const results = await sdk.scales.searchUOMs('cal', { mode: 'fuzzy' });

      expect(Array.isArray(results)).toBe(true);
      // Fuzzy behavior is implementation-dependent

      console.log(`✓ searchUOMs (fuzzy) returned ${results.length} result(s) for "cal"`);
    }, 15000);

    it('should find specific known UOMs', async () => {
      // Search for common UOM abbreviations that should exist
      const cmResults = await sdk.scales.searchUOMs('cm');
      const kgResults = await sdk.scales.searchUOMs('kg');
      const calResults = await sdk.scales.searchUOMs('cal');

      // At least one result for each common unit
      expect(cmResults.length).toBeGreaterThan(0);
      expect(kgResults.length).toBeGreaterThan(0);
      expect(calResults.length).toBeGreaterThan(0);

      console.log(`✓ Found known UOMs: cm(${cmResults.length}), kg(${kgResults.length}), cal(${calResults.length})`);
    }, 20000);

    it('should return UnitOfMeasure format with uid, name, and optional description', async () => {
      const results = await sdk.scales.searchUOMs('cm');

      expect(results.length).toBeGreaterThan(0);

      const uom = results[0];
      // Required fields
      expect(typeof uom.uid).toBe('number');
      expect(typeof uom.name).toBe('string');
      // Description is optional
      if (uom.description !== undefined) {
        expect(typeof uom.description).toBe('string');
      }

      console.log(`✓ UOM format validated: { uid: ${uom.uid}, name: "${uom.name}", description: ${uom.description ? `"${uom.description}"` : 'undefined'} }`);
    }, 15000);
  });
});
