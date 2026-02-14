/**
 * Aspect Qualifications Integration Tests
 *
 * Integration tests for Aspect qualification operations.
 * Tests run against real Portal API.
 *
 * Methods tested:
 * - sdk.aspects.getQualificationsForKind(aspectKindUid) - get qualifications for aspect kind
 * - sdk.aspects.isQualifiedAspect(aspectKindUid) - check if aspect kind is qualified
 *
 * Issue: #93
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
} from './test-setup';
import { RelicaBackendSDK } from '../../core/backend-sdk';
import { Qualification } from '@corpus-relica/sdk-protocol';

// Known aspect kind UIDs from Gellish database
const COLOUR_KIND_UID = 550003;  // "colour" - qualified aspect (has qualifications like red, blue, green)
const MASS_KIND_UID = 550117;    // "mass" - quantified aspect (uses numeric values with UOMs)

describe('Aspect Qualifications Integration Tests', () => {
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

  describe('getQualificationsForKind()', () => {
    it('should return qualifications for a qualified aspect kind (colour)', async () => {
      const qualifications = await sdk.aspects.getQualificationsForKind(COLOUR_KIND_UID);

      expect(Array.isArray(qualifications)).toBe(true);
      expect(qualifications.length).toBeGreaterThan(0);

      console.log(`✓ getQualificationsForKind(${COLOUR_KIND_UID}) returned ${qualifications.length} qualifications`);

      // Log first few qualifications for debugging
      const sample = qualifications.slice(0, 5);
      console.log('  Sample qualifications:', sample.map(q => `${q.uid}: ${q.name}`).join(', '));
    }, 15000);

    it('should return qualifications with expected structure', async () => {
      const qualifications = await sdk.aspects.getQualificationsForKind(COLOUR_KIND_UID);

      expect(qualifications.length).toBeGreaterThan(0);

      const firstQualification = qualifications[0];
      expect(firstQualification).toBeDefined();
      expect(typeof firstQualification.uid).toBe('number');
      expect(typeof firstQualification.name).toBe('string');
      // description is optional
      if (firstQualification.description !== undefined) {
        expect(typeof firstQualification.description).toBe('string');
      }

      console.log(`✓ Qualification structure validated: uid=${firstQualification.uid}, name="${firstQualification.name}"`);
    }, 15000);

    it('should return empty array for a quantified aspect kind (mass)', async () => {
      const qualifications = await sdk.aspects.getQualificationsForKind(MASS_KIND_UID);

      expect(Array.isArray(qualifications)).toBe(true);
      expect(qualifications.length).toBe(0);

      console.log(`✓ getQualificationsForKind(${MASS_KIND_UID}) returned empty array (mass is quantified)`);
    }, 15000);

    it('should return empty array for non-existent aspect kind', async () => {
      const nonExistentUid = 999999999;
      const qualifications = await sdk.aspects.getQualificationsForKind(nonExistentUid);

      expect(Array.isArray(qualifications)).toBe(true);
      expect(qualifications.length).toBe(0);

      console.log('✓ Non-existent aspect kind returns empty array');
    }, 15000);
  });

  describe('isQualifiedAspect()', () => {
    it('should return true for a qualified aspect kind (colour)', async () => {
      const isQualified = await sdk.aspects.isQualifiedAspect(COLOUR_KIND_UID);

      expect(isQualified).toBe(true);

      console.log(`✓ isQualifiedAspect(${COLOUR_KIND_UID}) = true (colour is qualified)`);
    }, 15000);

    it('should return false for a quantified aspect kind (mass)', async () => {
      const isQualified = await sdk.aspects.isQualifiedAspect(MASS_KIND_UID);

      expect(isQualified).toBe(false);

      console.log(`✓ isQualifiedAspect(${MASS_KIND_UID}) = false (mass is quantified)`);
    }, 15000);

    it('should return false for non-existent aspect kind', async () => {
      const nonExistentUid = 999999999;
      const isQualified = await sdk.aspects.isQualifiedAspect(nonExistentUid);

      expect(isQualified).toBe(false);

      console.log('✓ Non-existent aspect kind returns false');
    }, 15000);
  });

  describe('Integration: Qualified vs Quantified Aspect Workflow', () => {
    it('should correctly distinguish between qualified and quantified aspects', async () => {
      // Check colour (should be qualified)
      const colourQualifications = await sdk.aspects.getQualificationsForKind(COLOUR_KIND_UID);
      const isColourQualified = await sdk.aspects.isQualifiedAspect(COLOUR_KIND_UID);

      expect(colourQualifications.length).toBeGreaterThan(0);
      expect(isColourQualified).toBe(true);

      // Check mass (should be quantified)
      const massQualifications = await sdk.aspects.getQualificationsForKind(MASS_KIND_UID);
      const isMassQualified = await sdk.aspects.isQualifiedAspect(MASS_KIND_UID);

      expect(massQualifications.length).toBe(0);
      expect(isMassQualified).toBe(false);

      console.log('✓ Workflow correctly distinguishes:');
      console.log(`  - Colour (${COLOUR_KIND_UID}): ${colourQualifications.length} qualifications, isQualified=${isColourQualified}`);
      console.log(`  - Mass (${MASS_KIND_UID}): ${massQualifications.length} qualifications, isQualified=${isMassQualified}`);
    }, 20000);
  });
});
