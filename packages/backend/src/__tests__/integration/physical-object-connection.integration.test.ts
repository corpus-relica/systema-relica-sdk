import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Physical Object Connection Operations
 *
 * Tests connect/disconnect against the REAL Portal database.
 *
 * Role 1 of 1487 ("connecting assembly") is played only by connection
 * assemblies (340022), so physical objects are never connected directly:
 * a flange connects to the pump and to the pipe (systema-relica#1302).
 * connect and getConnected run on the assembly; getConnections runs on any
 * physical object and answers its assemblies; disconnect works from either
 * end and answers what it removed (systema-relica#1305, #1319).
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

const CONNECTION_ASSEMBLY = '340022';
const PHYSICAL_OBJECT = '730044';
const CONNECTION = '1487';

describeIntegration('Physical Object Connection Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let pubsub: ReturnType<typeof createIntegrationTestSdk>['pubsub'];
  let testEntityUids: Uid[] = [];
  let flangeUid: Uid;
  let pumpUid: Uid;
  let pipeUid: Uid;
  let tankUid: Uid;

  const uidsOf = (entities: Array<{ _uid: unknown }>) => entities.map((e) => e._uid as Uid);

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);

    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;
    pubsub = testSdk.pubsub;

    const entitySpecs: TestEntitySpec[] = [
      { kind: CONNECTION_ASSEMBLY, name: 'test-flange-001' },
      { kind: PHYSICAL_OBJECT, name: 'test-pump-001' },
      { kind: PHYSICAL_OBJECT, name: 'test-pipe-001' },
      { kind: PHYSICAL_OBJECT, name: 'test-tank-001' },
    ];
    const entities = await createTestEntities(portalClient, entitySpecs);
    testEntityUids = entities.map((e) => e.uid);
    [flangeUid, pumpUid, pipeUid, tankUid] = testEntityUids;
  }, 30000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Connecting through an assembly', () => {
    test('an assembly connects to two objects', async () => {
      await sdk.physicalObjectOps.connect(flangeUid, pumpUid);
      await sdk.physicalObjectOps.connect(flangeUid, pipeUid);

      const joined = await sdk.physicalObjectOps.getConnected(flangeUid);
      expect(uidsOf(joined)).toEqual(expect.arrayContaining([pumpUid, pipeUid]));
    });

    test("an object's connections are its assemblies", async () => {
      expect(uidsOf(await sdk.physicalObjectOps.getConnections(pumpUid))).toEqual([flangeUid]);
      expect(uidsOf(await sdk.physicalObjectOps.getConnections(pipeUid))).toEqual([flangeUid]);
      expect(await sdk.physicalObjectOps.getConnections(tankUid)).toEqual([]);
    });

    test('a plain physical object cannot connect', async () => {
      await expect(sdk.physicalObjectOps.connect(pumpUid, tankUid)).rejects.toThrow();
    });
  });

  describe('Disconnecting', () => {
    test('disconnect from the other end removes the connection and answers it', async () => {
      const { removed } = await sdk.physicalObjectOps.disconnect(pumpUid, flangeUid);

      expect(removed).toHaveLength(1);
      expect(removed[0].lh._uid).toBe(flangeUid);
      expect(removed[0].rel._uid).toBe(CONNECTION);
      expect(removed[0].rh._uid).toBe(pumpUid);

      expect(uidsOf(await sdk.physicalObjectOps.getConnected(flangeUid))).toEqual([pipeUid]);
      expect(await sdk.physicalObjectOps.getConnections(pumpUid)).toEqual([]);
    });

    test('disconnecting things that are not connected answers removed: []', async () => {
      expect(await sdk.physicalObjectOps.disconnect(pumpUid, flangeUid)).toEqual({ removed: [] });
    });
  });

  describe('Through commands (execute)', () => {
    // execute() publishes each event on the entity's channel and on entity:all
    let flangeEvents: EntityEvent[];
    let unsubscribe: () => void;

    beforeEach(() => {
      flangeEvents = [];
      unsubscribe = pubsub.subscribe(`entity:${flangeUid}`, (event) => flangeEvents.push(event));
    });

    afterEach(() => unsubscribe());

    test('CONNECT connects the assembly and publishes UPDATED for it', async () => {
      const result = await sdk.execute({
        type: EntityCommandType.CONNECT,
        entityUid: flangeUid,
        args: { targetUid: tankUid },
      });

      expect(result.success).toBe(true);
      expect(isUid(result.data?.factUid)).toBe(true);
      expect(uidsOf(await sdk.physicalObjectOps.getConnected(flangeUid))).toContain(tankUid);
      expect(flangeEvents).toHaveLength(1);
      expect(flangeEvents[0].type).toBe(EntityEventType.UPDATED);
      expect(flangeEvents[0].entityUid).toBe(flangeUid);
    });

    test('DISCONNECT answers the removed fact and publishes UPDATED', async () => {
      const result = await sdk.execute({
        type: EntityCommandType.DISCONNECT,
        entityUid: flangeUid,
        args: { targetUid: tankUid },
      });

      expect(result.success).toBe(true);
      expect(result.data?.removed).toHaveLength(1);
      expect(result.data?.removed[0].rh._uid).toBe(tankUid);
      expect(flangeEvents).toHaveLength(1);
      expect(flangeEvents[0].type).toBe(EntityEventType.UPDATED);
      expect(flangeEvents[0].entityUid).toBe(flangeUid);
    });
  });
});
