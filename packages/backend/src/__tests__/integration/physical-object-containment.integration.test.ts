import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Physical Object Containment Operations
 *
 * Tests putIn/takeOut operations with REAL Portal database.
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

describeIntegration('Physical Object Containment Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let pubsub: ReturnType<typeof createIntegrationTestSdk>['pubsub'];
  let testEntityUids: Uid[] = [];
  let boxUid: Uid;
  let item1Uid: Uid;
  let item2Uid: Uid;
  let item3Uid: Uid;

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

    // 3. Create test entities (box and multiple items)
    const entitySpecs: TestEntitySpec[] = [
      { kind: '730044', name: 'test-box-001' },
      { kind: '730044', name: 'test-item-001' },
      { kind: '730044', name: 'test-item-002' },
      { kind: '730044', name: 'test-item-003' },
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
      expect(isUid(result.factUid)).toBe(true);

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

    test('should take item out of container and answer the removed fact', async () => {
      const { removed } = await sdk.physicalObjectOps.takeOut(boxUid, item1Uid);

      expect(removed).toHaveLength(1);
      expect(removed[0].lh._uid).toBe(item1Uid);
      expect(removed[0].rel._uid).toBe('4692');
      expect(removed[0].rh._uid).toBe(boxUid);

      // Verify relationship no longer exists
      const containsResult = await sdk.physicalObjectOps.contains(boxUid, item1Uid);
      expect(containsResult.contains).toBe(false);
    });

    test('taking out something that is not in there answers removed: []', async () => {
      expect(await sdk.physicalObjectOps.takeOut(boxUid, item1Uid)).toEqual({ removed: [] });
    });

    test('should support putInto (reversed argument order)', async () => {
      // putInto takes (itemUid, containerUid) - item first
      const result = await sdk.physicalObjectOps.putInto(item2Uid, boxUid);

      expect(result).toBeDefined();
      expect(isUid(result.factUid)).toBe(true);

      // Verify relationship
      const containsResult = await sdk.physicalObjectOps.contains(boxUid, item2Uid);
      expect(containsResult.contains).toBe(true);

      // Clean up
      await sdk.physicalObjectOps.takeOut(boxUid, item2Uid);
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
        await sdk.physicalObjectOps.takeOut(item1Uid, item2Uid);
        await sdk.physicalObjectOps.takeOut(boxUid, item1Uid);
      } catch (e) {
        // Ignore if already removed
      }
    });

    test('should get direct contents (depth 1)', async () => {
      const contents = await sdk.physicalObjectOps.getContents(boxUid);

      expect(contents).toBeDefined();
      // Should find item1 (direct content)
      const item1Content = contents.find(c => c._uid === item1Uid);
      expect(item1Content).toBeDefined();
    });

    test.skip('should get all contents recursively at depth 2 (depth > 1 not yet supported)', async () => {
      // TODO: Re-enable when method runtime supports recursive queries
    });

    test('should traverse containers upward (depth 1)', async () => {
      // From item2's perspective, get containing containers
      const containers = await sdk.physicalObjectOps.getContainers(item2Uid);

      expect(containers).toBeDefined();
      // Should find item1 (direct container)
      const item1Container = containers.find(c => c._uid === item1Uid);
      expect(item1Container).toBeDefined();
    });

    test.skip('should traverse containers at depth 2 (depth > 1 not yet supported)', async () => {
      // TODO: Re-enable when method runtime supports recursive queries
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
          await sdk.physicalObjectOps.takeOut(boxUid, c._uid as Uid);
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
        kindUid: '730044', // PHYSICAL_OBJECT
      });

      expect(contents).toBeDefined();
      expect(Array.isArray(contents)).toBe(true);

      // All our entities are PHYSICAL_OBJECT, so item3 should be included
      const item3Content = contents.find(c => c._uid === item3Uid);
      expect(item3Content).toBeDefined();

      // Clean up
      await sdk.physicalObjectOps.takeOut(boxUid, item3Uid);
    });
  });

  describe('Through commands (execute)', () => {
    // execute() publishes each event on the entity's channel and on entity:all
    let boxEvents: EntityEvent[];
    let unsubscribe: () => void;

    beforeEach(() => {
      boxEvents = [];
      unsubscribe = pubsub.subscribe(`entity:${boxUid}`, (event) => boxEvents.push(event));
    });

    afterEach(() => unsubscribe());

    test('PUT_IN puts the item in and publishes UPDATED for the container', async () => {
      const result = await sdk.execute({
        type: EntityCommandType.PUT_IN,
        entityUid: boxUid,
        args: { itemUid: item3Uid, containerUid: boxUid },
      });

      expect(result.success).toBe(true);
      expect((await sdk.physicalObjectOps.contains(boxUid, item3Uid)).contains).toBe(true);
      expect(boxEvents).toHaveLength(1);
      expect(boxEvents[0].type).toBe(EntityEventType.UPDATED);
    });

    test('TAKE_OUT answers the removed fact and publishes UPDATED for the container', async () => {
      const result = await sdk.execute({
        type: EntityCommandType.TAKE_OUT,
        entityUid: boxUid,
        args: { itemUid: item3Uid, containerUid: boxUid },
      });

      expect(result.success).toBe(true);
      expect(result.data?.removed).toHaveLength(1);
      expect(result.data?.removed[0].lh._uid).toBe(item3Uid);
      expect(boxEvents).toHaveLength(1);
      expect(boxEvents[0].type).toBe(EntityEventType.UPDATED);
    });
  });

  describe('Entity Creation Validation', () => {
    test('entities should exist in Portal', () => {
      expect(isUid(boxUid)).toBe(true);
      expect(isUid(item1Uid)).toBe(true);
      expect(isUid(item2Uid)).toBe(true);
      expect(isUid(item3Uid)).toBe(true);
    });

    test('test entities should have unique UIDs', () => {
      const uniqueUids = new Set(testEntityUids);
      expect(uniqueUids.size).toBe(testEntityUids.length);
    });
  });
});
