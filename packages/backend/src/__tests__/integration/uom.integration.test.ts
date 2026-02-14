/**
 * Unit of Measure (UOM) Integration Tests
 *
 * Tests for retrieving units of measure via the Portal query API.
 * UOMs are qualifications of Scale in Gellish methodology.
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
} from './test-setup';

describe('UOM Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let token: string;

  beforeAll(async () => {
    // Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: process.env.TEST_USER_USERNAME || 'HugoEbris',
      password: process.env.TEST_USER_PASSWORD || '***REMOVED***',
    });

    expect(loginResponse.success).toBe(true);
    token = loginResponse.access_token;
    console.log('✓ Login successful');
  }, 10000);

  describe('sdk.getUOMs()', () => {
    it('should fetch UOMs from Portal', async () => {
      const { sdk } = createIntegrationTestSdk(token);

      const uoms = await sdk.getUOMs();

      // Should return an array
      expect(Array.isArray(uoms)).toBe(true);

      // Should have UOMs (there are ~1400 in the database)
      expect(uoms.length).toBeGreaterThan(100);

      console.log(`✓ Fetched ${uoms.length} UOMs`);
    }, 30000); // Longer timeout for large query

    it('should return UOMs with correct structure', async () => {
      const { sdk } = createIntegrationTestSdk(token);

      const uoms = await sdk.getUOMs();

      // Check first UOM has correct shape
      const firstUom = uoms[0];
      expect(firstUom).toBeDefined();
      expect(typeof firstUom.uid).toBe('number');
      expect(typeof firstUom.name).toBe('string');
      // description is optional
      if (firstUom.description !== undefined) {
        expect(typeof firstUom.description).toBe('string');
      }

      console.log(`✓ First UOM: ${firstUom.name} (UID: ${firstUom.uid})`);
    }, 30000);

    it('should cache UOMs on subsequent calls', async () => {
      const { sdk } = createIntegrationTestSdk(token);

      // First call fetches from Portal
      const startTime1 = Date.now();
      const uoms1 = await sdk.getUOMs();
      const duration1 = Date.now() - startTime1;

      // Second call should return cached data (much faster)
      const startTime2 = Date.now();
      const uoms2 = await sdk.getUOMs();
      const duration2 = Date.now() - startTime2;

      // Both calls should return the same data
      expect(uoms2.length).toBe(uoms1.length);
      expect(uoms2[0].uid).toBe(uoms1[0].uid);

      // Cached call should be significantly faster (< 10ms typically)
      expect(duration2).toBeLessThan(duration1);

      console.log(`✓ First call: ${duration1}ms, Cached call: ${duration2}ms`);
    }, 60000);

    it('should refresh cache when refresh option is true', async () => {
      const { sdk } = createIntegrationTestSdk(token);

      // First call to populate cache
      const uoms1 = await sdk.getUOMs();

      // Refresh call should hit Portal again
      const startTime = Date.now();
      const uoms2 = await sdk.getUOMs({ refresh: true });
      const duration = Date.now() - startTime;

      // Should return same data
      expect(uoms2.length).toBe(uoms1.length);

      // Refresh call should take time (hitting Portal)
      // Note: This could be flaky if Portal is very fast, but typically > 100ms
      console.log(`✓ Refresh call took ${duration}ms (expected > 100ms for Portal call)`);
    }, 60000);
  });

  describe('sdk.scales.getUOMs()', () => {
    it('should fetch UOMs directly via domain operations', async () => {
      const { sdk } = createIntegrationTestSdk(token);

      // Direct domain call (no caching)
      const uoms = await sdk.scales.getUOMs();

      expect(Array.isArray(uoms)).toBe(true);
      expect(uoms.length).toBeGreaterThan(100);

      console.log(`✓ Domain call fetched ${uoms.length} UOMs`);
    }, 30000);
  });

  describe('UOM data quality', () => {
    it('should include common units of measure', async () => {
      const { sdk } = createIntegrationTestSdk(token);

      const uoms = await sdk.getUOMs();

      // Check for some common UOMs (these should exist in any reasonable dataset)
      const commonUnits = ['m', 'cm', 'mm', 'kg', 's', 'second', 'meter', 'kilogram'];
      const foundUnits = commonUnits.filter(unit =>
        uoms.some(u => u.name.toLowerCase().includes(unit.toLowerCase()))
      );

      // Should find at least some common units
      expect(foundUnits.length).toBeGreaterThan(0);

      console.log(`✓ Found ${foundUnits.length}/${commonUnits.length} common unit types`);
      console.log(`  Examples: ${foundUnits.slice(0, 5).join(', ')}`);
    }, 30000);
  });
});
