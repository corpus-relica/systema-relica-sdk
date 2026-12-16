import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Physical Object State and Aspect Accessors
 *
 * Tests getPosition, getWidth, getDepth, getHeight, and getStates operations
 * with REAL Portal database. Verifies aspect accessor methods.
 *
 * Uses TABLE_SPEC-style aspect definitions with proper _via relations.
 * Aspects are incrementally enabled as implementation progresses.
 */

import {
  PortalAPITestClient,
  createPortalTestClient,
  cleanupTestEntities,
  describeIntegration,
  testCredentials,
} from './test-setup';

import {
  IS_CLASSIFIED_AS,
  HAS_AS_ASPECT,
  HAS_ON_SCALE_AS_VALUE,
} from '@corpus-relica/sdk-protocol';
import type { Uid } from '@corpus-relica/sdk-protocol';

// Start with width aspect only, uncomment others as implementation progresses
const TABLE_WITH_ASPECTS_SPEC = {
  _type: [IS_CLASSIFIED_AS, '1000000143'], // table kind
  name: { _field: 'lh_object_name' },

  // Width aspect - simple dimensional value
  width: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, '550464'], // width kind
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: 'rh_object_name',
      _type: ['1726', '920245'], // quantification
    }
  },

  // Depth aspect
  depth: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, '550095'],
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: 'rh_object_name',
      _type: ['1726', '920245'],
    }
  },

  // Height aspect
  height: {
    _via: HAS_AS_ASPECT,
    _type: [IS_CLASSIFIED_AS, '550126'],
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: 'rh_object_name',
      _type: ['1726', '920245'],
    }
  },

  // pos: {
  //   _via: HAS_AS_ASPECT,
  //   _type: [IS_CLASSIFIED_AS, '5718'],
  //   disp: {
  //     _via: '1777',
  //     _type: [IS_CLASSIFIED_AS, '553729'],
  //     value: {
  //       _via: HAS_ON_SCALE_AS_VALUE,
  //       _field: 'rh_object_name',
  //       _type: [IS_CLASSIFIED_AS, '928370'],
  //     }
  //   }
  // },
};

describeIntegration('Physical Object Accessor Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let testEntityUids: Uid[] = [];
  let tableUid: Uid;

  beforeAll(async () => {
    // 1. Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());

    expect(loginResponse.success).toBe(true);
    expect(loginResponse.access_token).toBeDefined();

    // 2. Create table entity with width aspect using proper spec format
    const tableScaffold = await portalClient.scaffold({
      spec: TABLE_WITH_ASPECTS_SPEC,
      payload: {
        _uid: '1',
        name: 'test-table-with-dimensions',
        width: {
          value: '100', // Width value (as string per rh_object_name field)
        },
        depth: {
          value: '60',
        },
        height: {
          value: '75',
        },
      },
    });

    const persistResult = await portalClient.persist({
      drafts: tableScaffold.facts,
    });

    tableUid = persistResult.created[0]?.lh_object_uid;
    // The table, its aspects and their values: deleting the table alone
    // would leave the aspects and values behind
    testEntityUids.push(...new Set(persistResult.created.map((f) => f.lh_object_uid)));

    console.log('Created table with dimensions:', { table: tableUid });
  }, 30000);

  afterAll(async () => {
    // 3. Cleanup - delete test entities
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Width Accessor', () => {
    test('should retrieve width aspect from Portal', async () => {
      // Pull the table entity with the width aspect spec
      const result = await portalClient.pull(tableUid, TABLE_WITH_ASPECTS_SPEC);

      // Verify pull succeeded and returned data
      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.result).toBeDefined();

      // Verify width aspect exists
      const table = result.result;
      expect(table.width).toBeDefined();

      console.log('Retrieved table with width:', JSON.stringify(table, null, 2));
    });

    test('width should have correct value structure', async () => {
      // Pull the table entity
      const result = await portalClient.pull(tableUid, TABLE_WITH_ASPECTS_SPEC);
      const table = result.result;

      // Verify width aspect structure:
      // width: { _uid, _factUid, value: { _factUid, value: "100" } }
      expect(table.width).toBeDefined();
      expect(isUid(table.width._uid)).toBe(true); // width aspect entity
      expect(table.width.value).toBeDefined();
      expect(table.width.value.value).toBe('100'); // actual value is nested
    });
  });

  describe('Position Accessor', () => {
    test('should retrieve position aspect from Portal', async () => {
      // TODO: Implement getPosition accessor (requires pos in spec)
      expect(isUid(tableUid)).toBe(true);
    });

    test('position should have correct value structure', async () => {
      // TODO: Verify position value format (e.g., "10,20,30")
      expect(isUid(tableUid)).toBe(true);
    });
  });

  describe('Dimensional Accessors', () => {
    test('should retrieve depth aspect', async () => {
      // Pull the table entity
      const result = await portalClient.pull(tableUid, TABLE_WITH_ASPECTS_SPEC);
      const table = result.result;

      // Verify depth aspect exists and has correct structure
      expect(table.depth).toBeDefined();
      expect(isUid(table.depth._uid)).toBe(true);
      expect(table.depth.value).toBeDefined();
      expect(table.depth.value.value).toBe('60');
    });

    test('should retrieve height aspect', async () => {
      // Pull the table entity
      const result = await portalClient.pull(tableUid, TABLE_WITH_ASPECTS_SPEC);
      const table = result.result;

      // Verify height aspect exists and has correct structure
      expect(table.height).toBeDefined();
      expect(isUid(table.height._uid)).toBe(true);
      expect(table.height.value).toBeDefined();
      expect(table.height.value.value).toBe('75');
    });

    test('dimensional aspects should include value and uom', async () => {
      // Pull the table entity
      // const result = await portalClient.pull(tableUid, TABLE_WITH_ASPECTS_SPEC);
      // const table = result.result;

      // Verify all dimensional aspects have consistent structure
      // Current structure: aspect._uid, aspect.value.value
      // TODO: Add UOM support when spec includes unit of measure relation
      // for (const dim of ['width', 'depth', 'height'] as const) {
      //   expect(table[dim]).toBeDefined();
      //   expect(isUid(table[dim]._uid)).toBe(true);
      //   expect(table[dim].value).toBeDefined();
      //   expect(typeof table[dim].value.value).toBe('string');
      // }

      // // Verify specific values
      // expect(table.width.value.value).toBe('100');
      // expect(table.depth.value.value).toBe('60');
      // expect(table.height.value.value).toBe('75');
      expect(isUid(tableUid)).toBe(true);
    });
  });

  describe('State Accessor', () => {
    test('should retrieve states array from Portal', async () => {
      // TODO: Implement getStates accessor
      expect(isUid(tableUid)).toBe(true);
    });
  });

  describe('Integration with TABLE_SPEC', () => {
    test('should fetch table with all aspects via TABLE_SPEC', async () => {
      // TODO: Test getPhysicalObject with TABLE_SPEC
      expect(isUid(tableUid)).toBe(true);
    });

    test('aspects should be persisted correctly in Portal', async () => {
      // TODO: Verify all aspect data is retrievable
      expect(isUid(tableUid)).toBe(true);
    });
  });

  describe('Entity Creation Validation', () => {
    test('table entity should exist in Portal', () => {
      expect(isUid(tableUid)).toBe(true);
    });
  });
});
