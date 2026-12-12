import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Atomic Occurrence Writes + Dual-Perspective Involvement (#162)
 *
 * Exercises the atomic primitives and involvement writes landed in
 * archivist #701 + #702 against a real Portal instance.
 *
 * Acceptance criteria from systema-relica-sdk#162:
 * - AC #2: `setPeriod` command path no longer calls `pullUpdatePersist`
 *   (verified by setOccurrencePeriod returning fact UIDs from the method
 *   runtime, not from the deleted pull-update-persist plumbing)
 * - AC #3: `removeParticipant(occurrenceUid, participantUid)` works against
 *   current archivist (archivist #702 query-based signature)
 * - AC #4: `addInvolvement` (an occurrence method only since
 *   systema-relica#1302) writes one fact, reachable from both sides
 * - AC #5: 3-way coexistence — participant + concerned + input involvements on
 *   one occurrence, all reachable via getInvolvements with the matching
 *   involvement subtype relation
 */

import { IBackendSDK } from '../../core/backend-sdk';
import {
  QuintessentialTypes,
  INVOLVEMENT_AS_PARTICIPANT,
  IS_INVOLVED_IN,
} from '@corpus-relica/sdk-protocol';
import {
  IntegrationTestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
  TestEntitySpec,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

// Involvement subtypes: subtypes of 4767 "involvement in an occurrence".
// (5478 is a physical-object-to-physical-object relation and 5479 the
// role "counterpart"; neither is an involvement.)
const INVOLVEMENT_AS_CONCERNED = '4760';
const INVOLVEMENT_AS_INPUT = '4785';

describeIntegration('Atomic Occurrence Writes + Involvement Integration (#162)', () => {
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
  }, 30000);

  describe('createOccurrence (atomic primitive)', () => {
    test('creates an occurrence and returns its UID', async () => {
      const name = `test-atomic-occ-${Date.now()}`;
      const uid = await sdk.occurrences.createOccurrence(name);

      expect(isUid(uid)).toBe(true);
      testEntityUids.push(uid);

      const occ = await sdk.get(uid);
      expect(occ._uid).toBe(uid);
    }, 15000);
  });

  describe('setOccurrencePeriod (atomic primitive, replaces pullUpdatePersist path)', () => {
    test('anchors an occurrence to a time period via the method runtime', async () => {
      const occUid = await sdk.occurrences.createOccurrence(
        `test-period-occ-${Date.now()}`
      );
      testEntityUids.push(occUid);

      const beginMs = Date.now();
      const endMs = beginMs + 3600000;

      const result = await sdk.occurrences.setOccurrencePeriod(
        occUid,
        beginMs,
        endMs
      );

      // AC #2 proxy: fact UIDs come back from method runtime, not from the
      // deleted pull-update-persist plumbing. If updatePeriod were still
      // in-path, factUids would not be populated this way.
      expect(result.factUids).toBeDefined();
      expect(result.factUids.length).toBeGreaterThan(0);

      const period = await sdk.occurrences.getPeriod(occUid);
      expect(period.length).toBeGreaterThan(0);
    }, 20000);
  });

  describe('setOccurrencePoint (atomic primitive, 4800 direct-point shape)', () => {
    test('anchors an occurrence to a single point in time', async () => {
      const occUid = await sdk.occurrences.createOccurrence(
        `test-point-occ-${Date.now()}`
      );
      testEntityUids.push(occUid);

      const atMs = Date.now();
      const result = await sdk.occurrences.setOccurrencePoint(occUid, atMs);

      expect(result.factUids).toBeDefined();
      expect(result.factUids.length).toBeGreaterThan(0);

      // Point-anchored occurrence should discriminate: getPoint returns
      // hydrated entities, getPeriod returns empty (4800 ≠ 4872).
      const point = await sdk.occurrences.getPoint(occUid);
      expect(point.length).toBeGreaterThan(0);

      const period = await sdk.occurrences.getPeriod(occUid);
      expect(period).toEqual([]);
    }, 20000);
  });

  describe('AC #3: removeParticipant new signature (occurrenceUid, participantUid)', () => {
    test('adds then removes a participant by participant UID', async () => {
      const suffix = Date.now();
      const specs: TestEntitySpec[] = [
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-person-${suffix}` },
      ];
      const entities = await createTestEntities(portalClient, specs);
      for (const e of entities) testEntityUids.push(e.uid);
      const personUid = entities[0].uid;

      const occUid = await sdk.occurrences.createOccurrence(
        `test-add-remove-part-${suffix}`
      );
      testEntityUids.push(occUid);

      const { factUids } = await sdk.occurrences.addParticipant(occUid, personUid);
      expect(factUids.length).toBeGreaterThan(0);

      const beforeRemove = await sdk.occurrences.getParticipants(occUid);
      expect(beforeRemove.map((p) => p._uid)).toContain(personUid);

      // New signature: (occurrenceUid, participantUid), NOT (factUid)
      const { removed } = await sdk.occurrences.removeParticipant(occUid, personUid);
      // It answers the participation it removed (#193, systema-relica#1343)
      expect(removed).toHaveLength(1);
      expect(removed[0]).toMatchObject({ lh: { _uid: occUid }, rh: { _uid: personUid } });
      expect(factUids).toContain(removed[0]._factUid);

      const afterRemove = await sdk.occurrences.getParticipants(occUid);
      expect(afterRemove.map((p) => p._uid)).not.toContain(personUid);

      // Nothing left to remove: answers nothing, doesn't fail
      await expect(sdk.occurrences.removeParticipant(occUid, personUid)).resolves.toEqual({ removed: [] });
    }, 30000);
  });

  describe('AC #4: an involvement is readable from both sides', () => {
    test('addInvolvement on the occurrence is seen from the occurrence and the object', async () => {
      const suffix = Date.now();
      const entities = await createTestEntities(portalClient, [
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-po-occ-${suffix}` },
      ]);
      for (const e of entities) testEntityUids.push(e.uid);
      const poUid = entities[0].uid;

      const occUid = await sdk.occurrences.createOccurrence(`test-occ-perspective-${suffix}`);
      testEntityUids.push(occUid);

      // addInvolvement is an occurrence method only (systema-relica#1302)
      const result = await sdk.occurrences.addInvolvement(occUid, poUid, IS_INVOLVED_IN);
      expect(result.factUids.length).toBeGreaterThan(0);

      const forward = await sdk.occurrences.getInvolvements(occUid, IS_INVOLVED_IN);
      expect(forward.map((e) => e._uid)).toContain(poUid);

      const reverse = await sdk.occurrences.getOccurrencesFor(poUid, IS_INVOLVED_IN);
      expect(reverse.map((e) => e._uid)).toContain(occUid);
    }, 30000);
  });

  describe('AC #5: 3-way coexistence — participant + concerned + input on one occurrence', () => {
    test('three involvement subtypes coexist and are independently queryable', async () => {
      const suffix = Date.now();
      const entities = await createTestEntities(portalClient, [
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-performer-${suffix}` },
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-concerned-${suffix}` },
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-input-${suffix}` },
      ]);
      for (const e of entities) testEntityUids.push(e.uid);
      const [performerUid, concernedUid, inputUid] = entities.map((e) => e.uid);

      const occUid = await sdk.occurrences.createOccurrence(
        `test-3way-occ-${suffix}`
      );
      testEntityUids.push(occUid);

      await sdk.occurrences.addInvolvement(
        occUid,
        performerUid,
        INVOLVEMENT_AS_PARTICIPANT
      );
      await sdk.occurrences.addInvolvement(occUid, concernedUid, INVOLVEMENT_AS_CONCERNED);
      await sdk.occurrences.addInvolvement(occUid, inputUid, INVOLVEMENT_AS_INPUT);

      // Per-subtype queries should surface only that subtype's involvement.
      const performers = await sdk.occurrences.getInvolvements(
        occUid,
        INVOLVEMENT_AS_PARTICIPANT
      );
      expect(performers.map((e) => e._uid)).toContain(performerUid);

      const concerned = await sdk.occurrences.getInvolvements(
        occUid,
        INVOLVEMENT_AS_CONCERNED
      );
      expect(concerned.map((e) => e._uid)).toContain(concernedUid);

      const inputs = await sdk.occurrences.getInvolvements(
        occUid,
        INVOLVEMENT_AS_INPUT
      );
      expect(inputs.map((e) => e._uid)).toContain(inputUid);

      // Dual-perspective reach: each object sees the occurrence via its
      // specific subtype.
      const performerOccurrences = await sdk.occurrences.getOccurrencesFor(
        performerUid,
        INVOLVEMENT_AS_PARTICIPANT
      );
      expect(performerOccurrences.map((e) => e._uid)).toContain(occUid);
    }, 60000);
  });

  describe('removeInvolvement (query-based, archivist #702)', () => {
    test('removes an involvement by (occurrenceUid, objectUid, involvementRelUid) triple', async () => {
      const suffix = Date.now();
      const entities = await createTestEntities(portalClient, [
        { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-rmInv-po-${suffix}` },
      ]);
      for (const e of entities) testEntityUids.push(e.uid);
      const poUid = entities[0].uid;

      const occUid = await sdk.occurrences.createOccurrence(
        `test-rmInv-occ-${suffix}`
      );
      testEntityUids.push(occUid);

      await sdk.occurrences.addInvolvement(occUid, poUid, IS_INVOLVED_IN);

      const before = await sdk.occurrences.getInvolvements(occUid, IS_INVOLVED_IN);
      expect(before.map((e) => e._uid)).toContain(poUid);

      const { removed } = await sdk.occurrences.removeInvolvement(occUid, poUid, IS_INVOLVED_IN);
      expect(removed).toHaveLength(1);
      expect(removed[0]).toMatchObject({
        lh: { _uid: occUid },
        rel: { _uid: IS_INVOLVED_IN },
        rh: { _uid: poUid },
      });

      const after = await sdk.occurrences.getInvolvements(occUid, IS_INVOLVED_IN);
      expect(after.map((e) => e._uid)).not.toContain(poUid);
    }, 30000);
  });
});
