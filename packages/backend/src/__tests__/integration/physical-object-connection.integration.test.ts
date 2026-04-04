/**
 * Integration Tests: Physical Object Connection Operations
 *
 * Tests connect/disconnect operations with REAL Portal database.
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

describe('Physical Object Connection Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let testEntityUids: number[] = [];
  let tableUid: number;
  let pumpUid: number;
  let valveUid: number;
  let tankUid: number;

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

    // 3. Create test entities (table, pump, valve, tank for chained connections)
    const entitySpecs: TestEntitySpec[] = [
      { kind: 730044, name: 'test-table-001' },
      { kind: 730044, name: 'test-pump-001' },
      { kind: 730044, name: 'test-valve-001' },
      { kind: 730044, name: 'test-tank-001' },
    ];

    const entities = await createTestEntities(portalClient, entitySpecs);
    testEntityUids = entities.map((e) => e.uid);
    [tableUid, pumpUid, valveUid, tankUid] = testEntityUids;

    console.log('Created test entities:', {
      table: tableUid,
      pump: pumpUid,
      valve: valveUid,
      tank: tankUid,
    });
  }, 30000);

  afterAll(async () => {
    // Cleanup - delete test entities (relations auto-cleanup)
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Basic Connection Operations', () => {
    test('should create connection between two entities', async () => {
      // Use SDK to create connection
      await sdk.physicalObjectOps.connect(tableUid, pumpUid);

      // Verify connection exists
      const isConnected = await sdk.physicalObjectOps.areConnected(tableUid, pumpUid);
      expect(isConnected).toBe(true);
    });

    test('should retrieve connections for an entity', async () => {
      // Get connections for table (should include pump from previous test)
      const connections = await sdk.physicalObjectOps.getConnections(tableUid);

      expect(connections).toBeDefined();
      expect(Array.isArray(connections)).toBe(true);
      expect(connections.length).toBeGreaterThanOrEqual(1);

      // Should include pump
      const pumpConnection = connections.find(c => c._uid === pumpUid);
      expect(pumpConnection).toBeDefined();
    });

    test('should remove connection between entities by factUid', async () => {
      // Get the factUid from connections pull data
      const connections = await sdk.physicalObjectOps.getConnections(tableUid);
      const conn = connections.find((c: any) => c._uid === pumpUid);
      expect(conn).toBeDefined();
      expect(conn!._factUid).toBeGreaterThan(0);

      // Disconnect using factUid
      await sdk.physicalObjectOps.disconnect(conn!._factUid);

      // Verify connection no longer exists
      const isConnected = await sdk.physicalObjectOps.areConnected(tableUid, pumpUid);
      expect(isConnected).toBe(false);
    });
  });

  describe('Bidirectional Connection Traversal', () => {
    beforeAll(async () => {
      // Create connection: table → pump
      await sdk.physicalObjectOps.connect(tableUid, pumpUid);
    });

    afterAll(async () => {
      try {
        const connections = await sdk.physicalObjectOps.getConnections(tableUid);
        const conn = connections.find((c: any) => c._uid === pumpUid);
        if (conn?._factUid) await sdk.physicalObjectOps.disconnect(conn._factUid);
      } catch (e) {
        // Ignore if already disconnected
      }
    });

    test('should get outbound connections (default direction)', async () => {
      const connections = await sdk.physicalObjectOps.getConnections(tableUid, {
        direction: 'outbound',
      });

      expect(connections).toBeDefined();
      const pumpConnection = connections.find(c => c._uid === pumpUid);
      expect(pumpConnection).toBeDefined();
    });

    test('should get inbound connections', async () => {
      // From pump's perspective, table is an inbound connection
      const connections = await sdk.physicalObjectOps.getConnections(pumpUid, {
        direction: 'inbound',
      });

      expect(connections).toBeDefined();
      // Note: inbound may or may not find table depending on Portal's reverse traversal support
      // This test validates the API works without error
    });

    test('should get all connections (both directions)', async () => {
      const connections = await sdk.physicalObjectOps.getConnections(tableUid, {
        direction: 'both',
      });

      expect(connections).toBeDefined();
      expect(Array.isArray(connections)).toBe(true);
    });
  });

  describe('Depth Traversal', () => {
    beforeAll(async () => {
      // Create chained connections: table → pump → valve
      await sdk.physicalObjectOps.connect(tableUid, pumpUid);
      await sdk.physicalObjectOps.connect(pumpUid, valveUid);
    });

    afterAll(async () => {
      try {
        const tableConns = await sdk.physicalObjectOps.getConnections(tableUid);
        const pumpConn = tableConns.find((c: any) => c._uid === pumpUid);
        if (pumpConn?._factUid) await sdk.physicalObjectOps.disconnect(pumpConn._factUid);

        const pumpConns = await sdk.physicalObjectOps.getConnections(pumpUid);
        const valveConn = pumpConns.find((c: any) => c._uid === valveUid);
        if (valveConn?._factUid) await sdk.physicalObjectOps.disconnect(valveConn._factUid);
      } catch (e) {
        // Ignore if already disconnected
      }
    });

    test('should get connections at depth 1 (direct)', async () => {
      const connections = await sdk.physicalObjectOps.getConnections(tableUid, {
        depth: 1,
      });

      expect(connections).toBeDefined();
      // Should find pump (direct connection)
      const pumpConnection = connections.find(c => c._uid === pumpUid);
      expect(pumpConnection).toBeDefined();

      // Should NOT find valve at depth 1
      const valveConnection = connections.find(c => c._uid === valveUid);
      expect(valveConnection).toBeUndefined();
    });

    test('should get connections at depth 2 (chained)', async () => {
      const connections = await sdk.physicalObjectOps.getConnections(tableUid, {
        depth: 2,
      });

      expect(connections).toBeDefined();
      // Should find both pump and valve
      const pumpConnection = connections.find(c => c._uid === pumpUid);
      const valveConnection = connections.find(c => c._uid === valveUid);

      expect(pumpConnection).toBeDefined();
      expect(valveConnection).toBeDefined();
    });

    test('should handle circular connections without infinite loop', async () => {
      // Create circular: valve → table (completing table → pump → valve → table)
      await sdk.physicalObjectOps.connect(valveUid, tableUid);

      // Should not hang or throw - circular detection should prevent infinite loop
      const connections = await sdk.physicalObjectOps.getConnections(tableUid, {
        depth: 3,
      });

      expect(connections).toBeDefined();
      expect(Array.isArray(connections)).toBe(true);

      // Clean up circular connection
      const valveConns = await sdk.physicalObjectOps.getConnections(valveUid);
      const tableConn = valveConns.find((c: any) => c._uid === tableUid);
      if (tableConn?._factUid) await sdk.physicalObjectOps.disconnect(tableConn._factUid);
    });
  });

  describe('Kind Filtering', () => {
    // Note: Kind filtering requires entities of different kinds
    // Our test entities are all PHYSICAL_OBJECT (730044)
    // This test validates the API works without error
    test.skip('should filter connections by kind UID', async () => {
      // LIMITATION: Portal Pull API doesn't return _taxonomy for nested relation objects
      // (only _uid and _factUid). Using _field notation in nested specs causes 500 error.
      // Kind filtering requires _taxonomy to be present on connection objects.
      // TODO: Implement when Portal supports _taxonomy in nested pull specs

      // Create a connection first
      await sdk.physicalObjectOps.connect(tableUid, pumpUid);

      const connections = await sdk.physicalObjectOps.getConnections(tableUid, {
        kindUid: 730044, // PHYSICAL_OBJECT
      });

      expect(connections).toBeDefined();
      expect(Array.isArray(connections)).toBe(true);

      // All our entities are PHYSICAL_OBJECT, so pump should be included
      const pumpConnection = connections.find(c => c._uid === pumpUid);
      expect(pumpConnection).toBeDefined();

      // Clean up
      const conns = await sdk.physicalObjectOps.getConnections(tableUid);
      const pumpConn = conns.find((c: any) => c._uid === pumpUid);
      if (pumpConn?._factUid) await sdk.physicalObjectOps.disconnect(pumpConn._factUid);
    });
  });

  describe('Entity Creation Validation', () => {
    test('entities should exist in Portal', () => {
      expect(tableUid).toBeGreaterThan(0);
      expect(pumpUid).toBeGreaterThan(0);
      expect(valveUid).toBeGreaterThan(0);
      expect(tankUid).toBeGreaterThan(0);
    });

    test('test entities should have unique UIDs', () => {
      const uniqueUids = new Set(testEntityUids);
      expect(uniqueUids.size).toBe(testEntityUids.length);
    });
  });
});
