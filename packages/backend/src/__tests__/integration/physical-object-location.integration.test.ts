import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Physical Object Location Operations
 *
 * Tests locate/unlocate operations with REAL Portal database.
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
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Physical Object Location Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let testEntityUids: Uid[] = [];
  let roomUid: Uid;
  let tableUid: Uid;
  let chairUid: Uid;
  let room2Uid: Uid;

  beforeAll(async () => {
    // 1. Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());

    expect(loginResponse.success).toBe(true);
    expect(loginResponse.access_token).toBeDefined();

    // 2. Create SDK instance with the token
    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;

    // 3. Create test entities (two places and furniture). On Gellish 2020 only
    //    a material (160177) may play "reference location", the place side of
    //    "is located in" (5138), so a bare physical object can't be one. A
    //    building (40018) is a material; a room (40165) isn't, so the places
    //    are buildings, kept under the names the tests use.
    const entitySpecs: TestEntitySpec[] = [
      { kind: '40018', name: 'test-room-001' },
      { kind: '730044', name: 'test-table-001' },
      { kind: '730044', name: 'test-chair-001' },
      { kind: '40018', name: 'test-room-002' },
    ];

    const entities = await createTestEntities(portalClient, entitySpecs);
    testEntityUids = entities.map((e) => e.uid);
    [roomUid, tableUid, chairUid, room2Uid] = testEntityUids;

    console.log('Created test entities:', {
      room: roomUid,
      table: tableUid,
      chair: chairUid,
      room2: room2Uid,
    });
  }, 30000);

  afterAll(async () => {
    // Cleanup - delete test entities (relations auto-cleanup)
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Basic Location Operations', () => {
    test('should locate object in location', async () => {
      // Use SDK to locate table in room
      const result = await sdk.physicalObjectOps.locate(tableUid, roomUid);

      expect(result).toBeDefined();
      expect(isUid(result.factUid)).toBe(true);

      // Verify location relationship exists
      const isLocatedResult = await sdk.physicalObjectOps.isLocatedIn(tableUid, roomUid);
      expect(isLocatedResult.located).toBe(true);
    });

    test('should retrieve location of object', async () => {
      // Get location of table (should be room from previous test)
      const location = await sdk.physicalObjectOps.getLocation(tableUid);

      expect(location).toBeDefined();
      expect(location?._uid).toBe(roomUid);
    });

    test('should retrieve objects located in location', async () => {
      // Get objects located in room (should include table)
      const locatedObjects = await sdk.physicalObjectOps.getLocatedIn(roomUid);

      expect(locatedObjects).toBeDefined();
      expect(Array.isArray(locatedObjects)).toBe(true);
      expect(locatedObjects.length).toBeGreaterThanOrEqual(1);

      // Should include table
      const tableObject = locatedObjects.find(o => o._uid === tableUid);
      expect(tableObject).toBeDefined();
    });

    test('should unlocate object from all locations', async () => {
      // Unlocate table from all locations: answers the location fact removed (#193)
      const { removed } = await sdk.physicalObjectOps.unlocate(tableUid);
      expect(removed.map((f) => [f.lh._uid, f.rh._uid])).toEqual([[tableUid, roomUid]]);

      // Verify relationship no longer exists
      const isLocatedResult = await sdk.physicalObjectOps.isLocatedIn(tableUid, roomUid);
      expect(isLocatedResult.located).toBe(false);
    });

    test('should check if object is located in specific location', async () => {
      // Locate table in room
      await sdk.physicalObjectOps.locate(tableUid, roomUid);

      // Check if table is in room
      const isInRoom = await sdk.physicalObjectOps.isLocatedIn(tableUid, roomUid);
      expect(isInRoom.located).toBe(true);

      // Check if table is in room2 (should be false)
      const isInRoom2 = await sdk.physicalObjectOps.isLocatedIn(tableUid, room2Uid);
      expect(isInRoom2.located).toBe(false);

      // Clean up
      await sdk.physicalObjectOps.unlocate(tableUid);
    });
  });

  describe('Multiple Locations', () => {
    test('should support object in multiple locations', async () => {
      // Locate table in both rooms (e.g., virtual locations or multi-presence)
      await sdk.physicalObjectOps.locate(tableUid, roomUid);
      await sdk.physicalObjectOps.locate(tableUid, room2Uid);

      // Verify table is in both rooms
      const isInRoom1 = await sdk.physicalObjectOps.isLocatedIn(tableUid, roomUid);
      const isInRoom2 = await sdk.physicalObjectOps.isLocatedIn(tableUid, room2Uid);

      expect(isInRoom1.located).toBe(true);
      expect(isInRoom2.located).toBe(true);

      // removeFromLocation removes one; unlocate the rest
      const one = await sdk.physicalObjectOps.removeFromLocation(tableUid, roomUid);
      expect(one.removed.map((f) => f.rh._uid)).toEqual([roomUid]);
      const rest = await sdk.physicalObjectOps.unlocate(tableUid);
      expect(rest.removed.map((f) => f.rh._uid)).toEqual([room2Uid]);

      // Nothing left: both answer nothing, without failing
      await expect(sdk.physicalObjectOps.unlocate(tableUid)).resolves.toEqual({ removed: [] });
      await expect(sdk.physicalObjectOps.removeFromLocation(tableUid, roomUid)).resolves.toEqual({ removed: [] });
    });
  });

  describe('Multiple Objects in Location', () => {
    beforeAll(async () => {
      // Locate both table and chair in room
      await sdk.physicalObjectOps.locate(tableUid, roomUid);
      await sdk.physicalObjectOps.locate(chairUid, roomUid);
    });

    afterAll(async () => {
      // Clean up
      try {
        await sdk.physicalObjectOps.unlocate(tableUid);
        await sdk.physicalObjectOps.unlocate(chairUid);
      } catch (e) {
        // Ignore if already removed
      }
    });

    test('should retrieve all objects in location', async () => {
      const locatedObjects = await sdk.physicalObjectOps.getLocatedIn(roomUid);

      expect(locatedObjects).toBeDefined();
      expect(locatedObjects.length).toBeGreaterThanOrEqual(2);

      // Both table and chair should be in room
      const tableObj = locatedObjects.find(o => o._uid === tableUid);
      const chairObj = locatedObjects.find(o => o._uid === chairUid);

      expect(tableObj).toBeDefined();
      expect(chairObj).toBeDefined();
    });
  });

  describe('Kind Filtering', () => {
    test.skip('should filter located objects by kind UID', async () => {
      // LIMITATION: Portal Pull API doesn't return _taxonomy for nested relation objects
      // Kind filtering requires _taxonomy to be present on located objects.
      // TODO: Implement when Portal supports _taxonomy in nested pull specs

      // Setup: locate chair in room
      await sdk.physicalObjectOps.locate(chairUid, roomUid);

      const locatedObjects = await sdk.physicalObjectOps.getLocatedIn(roomUid, {
        kindUid: '730044', // PHYSICAL_OBJECT
      });

      expect(locatedObjects).toBeDefined();
      expect(Array.isArray(locatedObjects)).toBe(true);

      // All our entities are PHYSICAL_OBJECT, so chair should be included
      const chairObj = locatedObjects.find(o => o._uid === chairUid);
      expect(chairObj).toBeDefined();

      // Clean up
      await sdk.physicalObjectOps.unlocate(chairUid);
    });
  });

  describe('Entity Creation Validation', () => {
    test('entities should exist in Portal', () => {
      expect(isUid(roomUid)).toBe(true);
      expect(isUid(tableUid)).toBe(true);
      expect(isUid(chairUid)).toBe(true);
      expect(isUid(room2Uid)).toBe(true);
    });

    test('test entities should have unique UIDs', () => {
      const uniqueUids = new Set(testEntityUids);
      expect(uniqueUids.size).toBe(testEntityUids.length);
    });
  });
});
