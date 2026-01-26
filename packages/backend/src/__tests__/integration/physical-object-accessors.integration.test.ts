/**
 * Integration Tests: Physical Object State and Aspect Accessors
 *
 * Tests getPosition, getWidth, getDepth, getHeight, and getStates operations
 * with REAL Portal database. Verifies aspect accessor methods.
 */

import {
  PortalAPITestClient,
  createPortalTestClient,
  cleanupTestEntities,
  TestEntitySpec,
} from './test-setup';

import {
  IS_CLASSIFIED_AS,
} from '@corpus-relica/sdk-protocol';

describe('Physical Object Accessor Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let testEntityUids: number[] = [];
  let tableUid: number;

  beforeAll(async () => {
    // 1. Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: 'HugoEbris',
      password: '***REMOVED***',
    });

    expect(loginResponse.success).toBe(true);
    expect(loginResponse.token).toBeDefined();

    // 2. Create table entity with position and dimensional aspects
    // Using scaffold with nested aspects
    const tableScaffold = await portalClient.scaffold({
      spec: {
        //_kind: 730044, // PHYSICAL_OBJECT
        _type: [IS_CLASSIFIED_AS, 1000000143],
        name: { _field: 'lh_object_name' },
        _aspects: {
          position: { _field: 'value' },
          width: { _field: 'value' },
          depth: { _field: 'value' },
          height: { _field: 'value' },
        },
      },
      payload: {
        _uid: 1, // Temp UID for scaffold
        name: 'test-table-with-aspects',
        _aspects: {
          position: { value: '10,20,30' },
          width: { value: 100, uom: 'cm' },
          depth: { value: 60, uom: 'cm' },
          height: { value: 75, uom: 'cm' },
        },
      },
    });

    const persistResult = await portalClient.persist({
      drafts: tableScaffold.facts,
    });

    tableUid = persistResult.data.created[0]?.lh_object_uid;
    testEntityUids.push(tableUid);

    console.log('Created table with aspects:', { table: tableUid });
  }, 30000);

  afterAll(async () => {
    // 3. Cleanup - delete test entities
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Position Accessor', () => {
    test('should retrieve position aspect from Portal', async () => {
      // TODO: Implement getPosition accessor
      expect(tableUid).toBeGreaterThan(0);
    });

    test('position should have correct value structure', async () => {
      // TODO: Verify position value format (e.g., "10,20,30")
      expect(tableUid).toBeGreaterThan(0);
    });
  });

  describe('Dimensional Accessors', () => {
    test('should retrieve width aspect', async () => {
      // TODO: Implement getWidth accessor
      expect(tableUid).toBeGreaterThan(0);
    });

    test('should retrieve depth aspect', async () => {
      // TODO: Implement getDepth accessor
      expect(tableUid).toBeGreaterThan(0);
    });

    test('should retrieve height aspect', async () => {
      // TODO: Implement getHeight accessor
      expect(tableUid).toBeGreaterThan(0);
    });

    test('dimensional aspects should include value and uom', async () => {
      // TODO: Verify aspect structure { value: number, uom: string }
      expect(tableUid).toBeGreaterThan(0);
    });
  });

  describe('State Accessor', () => {
    test('should retrieve states array from Portal', async () => {
      // TODO: Implement getStates accessor
      expect(tableUid).toBeGreaterThan(0);
    });
  });

  describe('Integration with PHYSICAL_OBJECT_SPEC', () => {
    test('should fetch table with all aspects via TABLE_SPEC', async () => {
      // TODO: Test getPhysicalObject with TABLE_SPEC
      expect(tableUid).toBeGreaterThan(0);
    });

    test('aspects should be persisted correctly in Portal', async () => {
      // TODO: Verify all aspect data is retrievable
      expect(tableUid).toBeGreaterThan(0);
    });
  });

  describe('Entity Creation Validation', () => {
    test('table entity should exist in Portal', () => {
      expect(tableUid).toBeGreaterThan(0);
    });
  });
});
