/**
 * Integration Tests: Physical Object Containment Operations
 *
 * Tests putIn/takeOut operations with REAL Portal database.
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

describe('Physical Object Containment Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let testEntityUids: number[] = [];
  let boxUid: number;
  let item1Uid: number;
  let item2Uid: number;
  let item3Uid: number;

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

    // 3. Create test entities (box and multiple items)
    const entitySpecs: TestEntitySpec[] = [
      { kind: 730044, name: 'test-box-001' },
      { kind: 730044, name: 'test-item-001' },
      { kind: 730044, name: 'test-item-002' },
      { kind: 730044, name: 'test-item-003' },
    ];

    const entities = await createTestEntities(portalClient, entitySpecs);
    testEntityUids = entities.map((e) => e.uid);
    [boxUid, item1Uid, item2Uid, item3Uid] = testEntityUids;

    console.log('Created test entities:', {
      box: boxUid,
      item1: item1Uid,
      item2: item2Uid,
      item3: item3Uid,
    });
  }, 30000);

  afterAll(async () => {
    // Cleanup - delete test entities (relations auto-cleanup)
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Basic Containment Operations', () => {
    test('should put item into container', async () => {
      // Use SDK to put item1 into box
      const result = await sdk.physicalObjectOps.putIn(boxUid, item1Uid);

      expect(result).toBeDefined();
      expect(result.factUid).toBeGreaterThan(0);

      // Verify containment relationship exists
      const containsResult = await sdk.physicalObjectOps.contains(boxUid, item1Uid);
      expect(containsResult.contains).toBe(true);
    });

    test('should retrieve contents of container', async () => {
      // Get contents of box (should include item1 from previous test)
      const contents = await sdk.physicalObjectOps.getContents(boxUid);

      expect(contents).toBeDefined();
      expect(Array.isArray(contents)).toBe(true);
      expect(contents.length).toBeGreaterThanOrEqual(1);

      // Should include item1
      const item1Content = contents.find(c => c._uid === item1Uid);
      expect(item1Content).toBeDefined();
    });

    test('should retrieve containers of item', async () => {
      // Get containers that contain item1 (should include box)
      const containers = await sdk.physicalObjectOps.getContainers(item1Uid);

      expect(containers).toBeDefined();
      expect(Array.isArray(containers)).toBe(true);
      expect(containers.length).toBeGreaterThanOrEqual(1);

      // Should include box
      const boxContainer = containers.find(c => c._uid === boxUid);
      expect(boxContainer).toBeDefined();
    });

    test('should take item out of container by factUid', async () => {
      // Get the factUid from contents pull data
      const contents = await sdk.physicalObjectOps.getContents(boxUid);
      const item1Content = contents.find((c: any) => c._uid === item1Uid);
      expect(item1Content).toBeDefined();
      expect(item1Content!._factUid).toBeGreaterThan(0);

      // Take item1 out of box using factUid
      await sdk.physicalObjectOps.takeOut(item1Content!._factUid);

      // Verify relationship no longer exists
      const containsResult = await sdk.physicalObjectOps.contains(boxUid, item1Uid);
      expect(containsResult.contains).toBe(false);
    });

    test('should support putInto (reversed argument order)', async () => {
      // putInto takes (itemUid, containerUid) - item first
      const result = await sdk.physicalObjectOps.putInto(item2Uid, boxUid);

      expect(result).toBeDefined();
      expect(result.factUid).toBeGreaterThan(0);

      // Verify relationship
      const containsResult = await sdk.physicalObjectOps.contains(boxUid, item2Uid);
      expect(containsResult.contains).toBe(true);

      // Clean up
      const contents2 = await sdk.physicalObjectOps.getContents(boxUid);
      const item2Content = contents2.find((c: any) => c._uid === item2Uid);
      if (item2Content?._factUid) await sdk.physicalObjectOps.takeOut(item2Content._factUid);
    });
  });

  describe('Nested Containment', () => {
    beforeAll(async () => {
      // Create nested: box → item1 → item2 (item2 is contained by item1)
      await sdk.physicalObjectOps.putIn(boxUid, item1Uid);
      await sdk.physicalObjectOps.putIn(item1Uid, item2Uid);
    });

    afterAll(async () => {
      try {
        const item1Contents = await sdk.physicalObjectOps.getContents(item1Uid);
        const item2C = item1Contents.find((c: any) => c._uid === item2Uid);
        if (item2C?._factUid) await sdk.physicalObjectOps.takeOut(item2C._factUid);

        const boxContents = await sdk.physicalObjectOps.getContents(boxUid);
        const item1C = boxContents.find((c: any) => c._uid === item1Uid);
        if (item1C?._factUid) await sdk.physicalObjectOps.takeOut(item1C._factUid);
      } catch (e) {
        // Ignore if already removed
      }
    });

    test('should get contents at depth 1 (direct)', async () => {
      const contents = await sdk.physicalObjectOps.getContents(boxUid, {
        depth: 1,
      });

      expect(contents).toBeDefined();
      // Should find item1 (direct content)
      const item1Content = contents.find(c => c._uid === item1Uid);
      expect(item1Content).toBeDefined();

      // Should NOT find item2 at depth 1 (it's inside item1, not directly in box)
      const item2Content = contents.find(c => c._uid === item2Uid);
      expect(item2Content).toBeUndefined();
    });

    test('should get all contents recursively at depth 2', async () => {
      const contents = await sdk.physicalObjectOps.getContents(boxUid, {
        depth: 2,
      });

      expect(contents).toBeDefined();
      // Should find both item1 and item2
      const item1Content = contents.find(c => c._uid === item1Uid);
      const item2Content = contents.find(c => c._uid === item2Uid);

      expect(item1Content).toBeDefined();
      expect(item2Content).toBeDefined();
    });

    test('should traverse containers upward', async () => {
      // From item2's perspective, get containing containers
      const containers = await sdk.physicalObjectOps.getContainers(item2Uid);

      expect(containers).toBeDefined();
      // Should find item1 (direct container)
      const item1Container = containers.find(c => c._uid === item1Uid);
      expect(item1Container).toBeDefined();
    });

    test('should traverse containers at depth 2', async () => {
      // From item2, get all containing containers 2 levels up
      const containers = await sdk.physicalObjectOps.getContainers(item2Uid, {
        depth: 2,
      });

      expect(containers).toBeDefined();
      // Should find both item1 and box
      const item1Container = containers.find(c => c._uid === item1Uid);
      const boxContainer = containers.find(c => c._uid === boxUid);

      expect(item1Container).toBeDefined();
      expect(boxContainer).toBeDefined();
    });
  });

  describe('Multiple Items in Container', () => {
    beforeAll(async () => {
      // Put multiple items in box
      await sdk.physicalObjectOps.putIn(boxUid, item1Uid);
      await sdk.physicalObjectOps.putIn(boxUid, item2Uid);
      await sdk.physicalObjectOps.putIn(boxUid, item3Uid);
    });

    afterAll(async () => {
      try {
        const contents = await sdk.physicalObjectOps.getContents(boxUid);
        for (const c of contents) {
          if ((c as any)._factUid) await sdk.physicalObjectOps.takeOut((c as any)._factUid);
        }
      } catch (e) {
        // Ignore if already removed
      }
    });

    test('should contain multiple items', async () => {
      const contents = await sdk.physicalObjectOps.getContents(boxUid);

      expect(contents).toBeDefined();
      expect(contents.length).toBe(3);

      // All three items should be in box
      const item1 = contents.find(c => c._uid === item1Uid);
      const item2 = contents.find(c => c._uid === item2Uid);
      const item3 = contents.find(c => c._uid === item3Uid);

      expect(item1).toBeDefined();
      expect(item2).toBeDefined();
      expect(item3).toBeDefined();
    });
  });

  describe('Kind Filtering', () => {
    test.skip('should filter contents by kind UID', async () => {
      // LIMITATION: Portal Pull API doesn't return _taxonomy for nested relation objects
      // Kind filtering requires _taxonomy to be present on content objects.
      // TODO: Implement when Portal supports _taxonomy in nested pull specs

      // Setup: put item3 in box
      await sdk.physicalObjectOps.putIn(boxUid, item3Uid);

      const contents = await sdk.physicalObjectOps.getContents(boxUid, {
        kindUid: 730044, // PHYSICAL_OBJECT
      });

      expect(contents).toBeDefined();
      expect(Array.isArray(contents)).toBe(true);

      // All our entities are PHYSICAL_OBJECT, so item3 should be included
      const item3Content = contents.find(c => c._uid === item3Uid);
      expect(item3Content).toBeDefined();

      // Clean up
      const contents3 = await sdk.physicalObjectOps.getContents(boxUid);
      const item3C = contents3.find((c: any) => c._uid === item3Uid);
      if (item3C?._factUid) await sdk.physicalObjectOps.takeOut(item3C._factUid);
    });
  });

  describe('Entity Creation Validation', () => {
    test('entities should exist in Portal', () => {
      expect(boxUid).toBeGreaterThan(0);
      expect(item1Uid).toBeGreaterThan(0);
      expect(item2Uid).toBeGreaterThan(0);
      expect(item3Uid).toBeGreaterThan(0);
    });

    test('test entities should have unique UIDs', () => {
      const uniqueUids = new Set(testEntityUids);
      expect(uniqueUids.size).toBe(testEntityUids.length);
    });
  });
});
