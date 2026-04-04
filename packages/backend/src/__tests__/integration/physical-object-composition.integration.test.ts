/**
 * Integration Tests: Physical Object Composition Operations
 *
 * Tests addPart/removePart operations with REAL Portal database.
 * Uses the actual SDK's physicalObjectOps methods to verify end-to-end flow.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import {
  PortalAPITestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
  TestEntitySpec,
} from './test-setup';

describe('Physical Object Composition Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let testEntityUids: number[] = [];
  let engineUid: number;
  let pistonUid: number;
  let crankshaftUid: number;
  let cylinderUid: number;

  beforeAll(async () => {
    // 1. Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: 'HugoEbris',
      password: '***REMOVED***',
    });

    expect(loginResponse.success).toBe(true);
    expect(loginResponse.access_token).toBeDefined();

    // 2. Create SDK instance with the token
    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;

    // 3. Create test entities (engine and components)
    const entitySpecs: TestEntitySpec[] = [
      { kind: 730044, name: 'test-engine-001' },
      { kind: 730044, name: 'test-piston-001' },
      { kind: 730044, name: 'test-crankshaft-001' },
      { kind: 730044, name: 'test-cylinder-001' },
    ];

    const entities = await createTestEntities(portalClient, entitySpecs);
    testEntityUids = entities.map((e) => e.uid);
    [engineUid, pistonUid, crankshaftUid, cylinderUid] = testEntityUids;

    console.log('Created test entities:', {
      engine: engineUid,
      piston: pistonUid,
      crankshaft: crankshaftUid,
      cylinder: cylinderUid,
    });
  }, 30000);

  afterAll(async () => {
    // Cleanup - delete test entities (relations auto-cleanup)
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Basic Composition Operations', () => {
    test('should add part to whole', async () => {
      // Use SDK to add piston as part of engine
      const result = await sdk.physicalObjectOps.addPart(engineUid, pistonUid);

      expect(result).toBeDefined();
      expect(result.factUid).toBeGreaterThan(0);

      // Verify part-whole relationship exists
      const isPartOfResult = await sdk.physicalObjectOps.isPartOf(pistonUid, engineUid);
      expect(isPartOfResult.isPartOf).toBe(true);
    });

    test('should retrieve parts of whole', async () => {
      // Get parts of engine (should include piston from previous test)
      const parts = await sdk.physicalObjectOps.getParts(engineUid);

      expect(parts).toBeDefined();
      expect(Array.isArray(parts)).toBe(true);
      expect(parts.length).toBeGreaterThanOrEqual(1);

      // Should include piston
      const pistonPart = parts.find(p => p._uid === pistonUid);
      expect(pistonPart).toBeDefined();
    });

    test('should retrieve wholes containing part', async () => {
      // Get wholes that contain piston (should include engine)
      const wholes = await sdk.physicalObjectOps.getWholes(pistonUid);

      expect(wholes).toBeDefined();
      expect(Array.isArray(wholes)).toBe(true);
      expect(wholes.length).toBeGreaterThanOrEqual(1);

      // Should include engine
      const engineWhole = wholes.find(w => w._uid === engineUid);
      expect(engineWhole).toBeDefined();
    });

    test('should remove part from whole by factUid', async () => {
      // Get the factUid from parts pull data
      const parts = await sdk.physicalObjectOps.getParts(engineUid);
      const pistonPart = parts.find((p: any) => p._uid === pistonUid);
      expect(pistonPart).toBeDefined();
      expect(pistonPart!._factUid).toBeGreaterThan(0);

      // Remove piston from engine using factUid
      await sdk.physicalObjectOps.removePart(pistonPart!._factUid);

      // Verify relationship no longer exists
      const isPartOfResult = await sdk.physicalObjectOps.isPartOf(pistonUid, engineUid);
      expect(isPartOfResult.isPartOf).toBe(false);
    });

    test('should support makePartOf (alternative API)', async () => {
      // makePartOf takes (partUid, wholeUid) - part first
      const result = await sdk.physicalObjectOps.makePartOf(crankshaftUid, engineUid);

      expect(result).toBeDefined();
      expect(result.factUid).toBeGreaterThan(0);

      // Verify relationship
      const isPartOfResult = await sdk.physicalObjectOps.isPartOf(crankshaftUid, engineUid);
      expect(isPartOfResult.isPartOf).toBe(true);

      // Clean up
      const parts2 = await sdk.physicalObjectOps.getParts(engineUid);
      const crankPart = parts2.find((p: any) => p._uid === crankshaftUid);
      if (crankPart?._factUid) await sdk.physicalObjectOps.removePart(crankPart._factUid);
    });
  });

  describe('Hierarchical Composition', () => {
    beforeAll(async () => {
      // Create hierarchy: engine → piston → cylinder (cylinder is part of piston)
      await sdk.physicalObjectOps.addPart(engineUid, pistonUid);
      await sdk.physicalObjectOps.addPart(pistonUid, cylinderUid);
    });

    afterAll(async () => {
      try {
        const pistonParts = await sdk.physicalObjectOps.getParts(pistonUid);
        const cylPart = pistonParts.find((p: any) => p._uid === cylinderUid);
        if (cylPart?._factUid) await sdk.physicalObjectOps.removePart(cylPart._factUid);

        const engineParts = await sdk.physicalObjectOps.getParts(engineUid);
        const pistPart = engineParts.find((p: any) => p._uid === pistonUid);
        if (pistPart?._factUid) await sdk.physicalObjectOps.removePart(pistPart._factUid);
      } catch (e) {
        // Ignore if already removed
      }
    });

    test('should get parts at depth 1 (direct)', async () => {
      const parts = await sdk.physicalObjectOps.getParts(engineUid, {
        depth: 1,
      });

      expect(parts).toBeDefined();
      // Should find piston (direct part)
      const pistonPart = parts.find(p => p._uid === pistonUid);
      expect(pistonPart).toBeDefined();

      // Should NOT find cylinder at depth 1 (it's part of piston, not engine)
      const cylinderPart = parts.find(p => p._uid === cylinderUid);
      expect(cylinderPart).toBeUndefined();
    });

    test('should get all parts recursively at depth 2', async () => {
      const parts = await sdk.physicalObjectOps.getParts(engineUid, {
        depth: 2,
      });

      expect(parts).toBeDefined();
      // Should find both piston and cylinder
      const pistonPart = parts.find(p => p._uid === pistonUid);
      const cylinderPart = parts.find(p => p._uid === cylinderUid);

      expect(pistonPart).toBeDefined();
      expect(cylinderPart).toBeDefined();
    });

    test('should traverse wholes upward', async () => {
      // From cylinder's perspective, get containing wholes
      const wholes = await sdk.physicalObjectOps.getWholes(cylinderUid);

      expect(wholes).toBeDefined();
      // Should find piston (direct whole)
      const pistonWhole = wholes.find(w => w._uid === pistonUid);
      expect(pistonWhole).toBeDefined();
    });

    test('should traverse wholes at depth 2', async () => {
      // From cylinder, get all containing wholes 2 levels up
      const wholes = await sdk.physicalObjectOps.getWholes(cylinderUid, {
        depth: 2,
      });

      expect(wholes).toBeDefined();
      // Should find both piston and engine
      const pistonWhole = wholes.find(w => w._uid === pistonUid);
      const engineWhole = wholes.find(w => w._uid === engineUid);

      expect(pistonWhole).toBeDefined();
      expect(engineWhole).toBeDefined();
    });
  });

  describe('Kind Filtering', () => {
    test.skip('should filter parts by kind UID', async () => {
      // LIMITATION: Portal Pull API doesn't return _taxonomy for nested relation objects
      // Kind filtering requires _taxonomy to be present on part objects.
      // TODO: Implement when Portal supports _taxonomy in nested pull specs

      // Setup: add crankshaft as part of engine
      await sdk.physicalObjectOps.addPart(engineUid, crankshaftUid);

      const parts = await sdk.physicalObjectOps.getParts(engineUid, {
        kindUid: 730044, // PHYSICAL_OBJECT
      });

      expect(parts).toBeDefined();
      expect(Array.isArray(parts)).toBe(true);

      // All our entities are PHYSICAL_OBJECT, so crankshaft should be included
      const crankshaftPart = parts.find(p => p._uid === crankshaftUid);
      expect(crankshaftPart).toBeDefined();

      // Clean up
      const parts3 = await sdk.physicalObjectOps.getParts(engineUid);
      const crankPart2 = parts3.find((p: any) => p._uid === crankshaftUid);
      if (crankPart2?._factUid) await sdk.physicalObjectOps.removePart(crankPart2._factUid);
    });
  });

  describe('Entity Creation Validation', () => {
    test('entities should exist in Portal', () => {
      expect(engineUid).toBeGreaterThan(0);
      expect(pistonUid).toBeGreaterThan(0);
      expect(crankshaftUid).toBeGreaterThan(0);
      expect(cylinderUid).toBeGreaterThan(0);
    });

    test('test entities should have unique UIDs', () => {
      const uniqueUids = new Set(testEntityUids);
      expect(uniqueUids.size).toBe(testEntityUids.length);
    });
  });
});
