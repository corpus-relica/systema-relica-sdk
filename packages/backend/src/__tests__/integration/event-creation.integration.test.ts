import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Event Creation Integration Tests
 *
 * Integration tests for createEvent via invokeMethod() method runtime.
 *
 * Methods tested:
 * - sdk.occurrences.createEvent({ name, kindUid?, startMs?, endMs?, participants? })
 *
 * Issue: #145
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
  createTestEntities,
  cleanupTestEntities,
  describeIntegration,
  testCredentials,
} from './test-setup';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { IBackendSDK } from '../../core/backend-sdk';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Event Creation Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const testEntityUids: Uid[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);

    const { sdk: testSdk } = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk;
  }, 10000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 15000);

  describe('Basic Event Creation', () => {
    test('should create a simple event with just a name', async () => {
      const event = await sdk.occurrences.createEvent({
        name: 'test-simple-event-001',
      });

      expect(event).toBeDefined();
      expect(isUid(event._uid)).toBe(true);
      testEntityUids.push(event._uid as Uid);

      console.log('Created simple event:', { uid: event._uid });
    }, 15000);

    test('should create an event with time period', async () => {
      const startMs = Date.now();
      const endMs = startMs + 3600000; // 1 hour later

      const event = await sdk.occurrences.createEvent({
        name: 'test-timed-event-001',
        startMs,
        endMs,
      });

      expect(event).toBeDefined();
      expect(isUid(event._uid)).toBe(true);
      testEntityUids.push(event._uid as Uid);

      console.log('Created timed event:', { uid: event._uid, startMs, endMs });
    }, 15000);

    test('should create an event with participants', async () => {
      // Create participant entities first
      const entities = await createTestEntities(portalClient, [
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: 'test-participant-001' },
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: 'test-participant-002' },
      ]);
      for (const e of entities) testEntityUids.push(e.uid);

      const participantUids = entities.map(e => e.uid);

      const event = await sdk.occurrences.createEvent({
        name: 'test-event-with-participants-001',
        participants: participantUids,
      });

      expect(event).toBeDefined();
      expect(isUid(event._uid)).toBe(true);
      testEntityUids.push(event._uid as Uid);

      console.log('Created event with participants:', {
        uid: event._uid,
        participants: participantUids,
      });
    }, 20000);

    test('should create a full event with time and participants', async () => {
      const entities = await createTestEntities(portalClient, [
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: 'test-full-participant-001' },
      ]);
      for (const e of entities) testEntityUids.push(e.uid);

      const startMs = Date.now();
      const endMs = startMs + 1800000; // 30 min

      const event = await sdk.occurrences.createEvent({
        name: 'test-full-event-001',
        startMs,
        endMs,
        participants: [entities[0].uid],
      });

      expect(event).toBeDefined();
      expect(isUid(event._uid)).toBe(true);
      testEntityUids.push(event._uid as Uid);

      console.log('Created full event:', { uid: event._uid });
    }, 20000);
  });

  describe('Event with custom kindUid', () => {
    test('should create an event with explicit kindUid', async () => {
      // First create an occurrence kind
      const kindResult = await sdk.occurrences.createKind({
        name: 'test-meeting-kind-001',
      });
      testEntityUids.push(kindResult._uid as Uid);

      const event = await sdk.occurrences.createEvent({
        name: 'test-typed-event-001',
        kindUid: kindResult._uid as Uid,
      });

      expect(event).toBeDefined();
      expect(isUid(event._uid)).toBe(true);
      testEntityUids.push(event._uid as Uid);

      console.log('Created typed event:', {
        uid: event._uid,
        kindUid: kindResult._uid,
      });
    }, 20000);
  });
});
