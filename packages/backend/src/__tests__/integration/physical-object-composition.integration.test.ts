import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Physical Object Composition Operations
 *
 * Tests addPart/removePart operations with REAL Portal database. removePart
 * takes the whole and the part, never a fact UID, and answers what it removed
 * (systema-relica#1305, #1319).
 * Uses the actual SDK's physicalObjectOps methods to verify end-to-end flow.
 */

import { EntityCommandType, EntityEvent, EntityEventType } from '@corpus-relica/sdk-protocol';
import { IBackendSDK } from '../../core/backend-sdk';
import {
  PortalAPITestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
  TestEntitySpec,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Physical Object Composition Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let pubsub: ReturnType<typeof createIntegrationTestSdk>['pubsub'];
  let testEntityUids: Uid[] = [];
  let engineUid: Uid;
  let pistonUid: Uid;
  let crankshaftUid: Uid;
  let cylinderUid: Uid;

  beforeAll(async () => {
    // 1. Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());

    expect(loginResponse.success).toBe(true);
    expect(loginResponse.access_token).toBeDefined();

    // 2. Create SDK instance with the token
    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;
    pubsub = testSdk.pubsub;

    // 3. Create test entities (engine and components)
    const entitySpecs: TestEntitySpec[] = [
      { kind: '730044', name: 'test-engine-001' },
      { kind: '730044', name: 'test-piston-001' },
      { kind: '730044', name: 'test-crankshaft-001' },
      { kind: '730044', name: 'test-cylinder-001' },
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
      expect(isUid(result.factUid)).toBe(true);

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

    test('should remove part from whole and answer the removed fact', async () => {
      const { removed } = await sdk.physicalObjectOps.removePart(engineUid, pistonUid);

      expect(removed).toHaveLength(1);
      expect(removed[0].lh._uid).toBe(pistonUid);
      expect(removed[0].rel._uid).toBe('1190');
      expect(removed[0].rh._uid).toBe(engineUid);

      // Verify relationship no longer exists
      const isPartOfResult = await sdk.physicalObjectOps.isPartOf(pistonUid, engineUid);
      expect(isPartOfResult.isPartOf).toBe(false);
    });

    test('removing something that is not a part answers removed: []', async () => {
      expect(await sdk.physicalObjectOps.removePart(engineUid, pistonUid)).toEqual({ removed: [] });
    });

    test('should support makePartOf (alternative API)', async () => {
      // makePartOf takes (partUid, wholeUid) - part first
      const result = await sdk.physicalObjectOps.makePartOf(crankshaftUid, engineUid);

      expect(result).toBeDefined();
      expect(isUid(result.factUid)).toBe(true);

      // Verify relationship
      const isPartOfResult = await sdk.physicalObjectOps.isPartOf(crankshaftUid, engineUid);
      expect(isPartOfResult.isPartOf).toBe(true);

      // Clean up
      await sdk.physicalObjectOps.removePart(engineUid, crankshaftUid);
    });
  });

  describe('Hierarchical Composition', () => {
    beforeAll(async () => {
      // Create hierarchy: engine → piston → cylinder (cylinder is part of piston)
      await sdk.physicalObjectOps.addPart(engineUid, pistonUid);
      await sdk.physicalObjectOps.addPart(pistonUid, cylinderUid);
    });

    afterAll(async () => {
      // A remove with nothing to remove is a quiet no-op
      await sdk.physicalObjectOps.removePart(pistonUid, cylinderUid);
      await sdk.physicalObjectOps.removePart(engineUid, pistonUid);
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

    test.skip('should get all parts recursively at depth 2 (depth > 1 not yet supported)', async () => {
      // TODO: Re-enable when method runtime supports recursive queries
    });

    test('should traverse wholes upward', async () => {
      // From cylinder's perspective, get containing wholes
      const wholes = await sdk.physicalObjectOps.getWholes(cylinderUid);

      expect(wholes).toBeDefined();
      // Should find piston (direct whole)
      const pistonWhole = wholes.find(w => w._uid === pistonUid);
      expect(pistonWhole).toBeDefined();
    });

    test.skip('should traverse wholes at depth 2 (depth > 1 not yet supported)', async () => {
      // TODO: Re-enable when method runtime supports recursive queries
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
        kindUid: '730044', // PHYSICAL_OBJECT
      });

      expect(parts).toBeDefined();
      expect(Array.isArray(parts)).toBe(true);

      // All our entities are PHYSICAL_OBJECT, so crankshaft should be included
      const crankshaftPart = parts.find(p => p._uid === crankshaftUid);
      expect(crankshaftPart).toBeDefined();

      // Clean up
      await sdk.physicalObjectOps.removePart(engineUid, crankshaftUid);
    });
  });

  describe('Through commands (execute)', () => {
    // execute() publishes each event on the entity's channel and on entity:all
    let engineEvents: EntityEvent[];
    let unsubscribe: () => void;

    beforeEach(() => {
      engineEvents = [];
      unsubscribe = pubsub.subscribe(`entity:${engineUid}`, (event) => engineEvents.push(event));
    });

    afterEach(() => unsubscribe());

    test('ADD_PART adds the part and publishes UPDATED for the whole', async () => {
      const result = await sdk.execute({
        type: EntityCommandType.ADD_PART,
        entityUid: engineUid,
        args: { partUid: cylinderUid },
      });

      expect(result.success).toBe(true);
      expect((await sdk.physicalObjectOps.isPartOf(cylinderUid, engineUid)).isPartOf).toBe(true);
      expect(engineEvents).toHaveLength(1);
      expect(engineEvents[0].type).toBe(EntityEventType.UPDATED);
    });

    test('REMOVE_PART answers the removed fact and publishes UPDATED for the whole', async () => {
      const result = await sdk.execute({
        type: EntityCommandType.REMOVE_PART,
        entityUid: engineUid,
        args: { partUid: cylinderUid },
      });

      expect(result.success).toBe(true);
      expect(result.data?.removed).toHaveLength(1);
      expect(result.data?.removed[0].lh._uid).toBe(cylinderUid);
      expect(engineEvents).toHaveLength(1);
      expect(engineEvents[0].type).toBe(EntityEventType.UPDATED);
    });
  });

  describe('Entity Creation Validation', () => {
    test('entities should exist in Portal', () => {
      expect(isUid(engineUid)).toBe(true);
      expect(isUid(pistonUid)).toBe(true);
      expect(isUid(crankshaftUid)).toBe(true);
      expect(isUid(cylinderUid)).toBe(true);
    });

    test('test entities should have unique UIDs', () => {
      const uniqueUids = new Set(testEntityUids);
      expect(uniqueUids.size).toBe(testEntityUids.length);
    });
  });
});
