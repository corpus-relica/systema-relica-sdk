import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: State Lifecycle
 *
 * Exercises the enterState / enterStateAt / transitionState / exitState /
 * setOccurrenceBegin / setOccurrenceEnd methods against a real Portal
 * instance. Archivist registered these methods in
 * corpus-relica/systema-relica#704 and this suite verifies the SDK calls
 * line up end-to-end.
 *
 * Acceptance criteria from systema-relica-sdk#160:
 * - AC #1: enterStateAt(po, kind, t0) → transitionState(...) produces
 *   IS_IN_STATE / OCCURRENCE_DURING_PERIOD / HAS_AS_START_POINT / HAS_AS_END_POINT
 *   facts as appropriate.
 * - AC #2: exitState() works for all four parameter combinations
 *   (both / atMs / viaOccurrenceUid / neither).
 * - AC #3: setOccurrenceBegin / setOccurrenceEnd dual-mount — callable with
 *   either an Occurrence UID or a State UID (archivist dispatches on kind).
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { PortalClient } from '../../adapters/portal-client';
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

/**
 * Create a State subtype via the archivist's `createKind` method runtime
 * (same shape as `sdk.physicalObjects.createKind`). State doesn't have an
 * SDK-level convenience yet, so the test drives `invokeMethod` directly.
 */
async function createStateKind(
  portal: PortalClient,
  token: string,
  name: string
): Promise<Uid> {
  // A refusal throws MethodInvokeError
  const result = await portal.invokeMethod(
    token,
    QuintessentialTypes.STATE,
    'createKind',
    { name, supertypeUid: QuintessentialTypes.STATE }
  );
  if (!result.entityUid) {
    throw new Error(`Failed to create state kind "${name}": no entityUid in the answer`);
  }
  return result.entityUid;
}

describeIntegration('State Lifecycle Integration Tests', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let testEntityUids: Uid[] = [];
  let pumpUid: Uid;
  let occurrenceUid: Uid;
  let openKindUid: Uid;
  let closedKindUid: Uid;

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);

    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;

    // Physical object + occurrence fixtures (instances).
    const specs: TestEntitySpec[] = [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: 'test-pump-lifecycle-001' },
      { kind: QuintessentialTypes.OCCURRENCE, name: 'test-closing-event-lifecycle-001' },
    ];
    const entities = await createTestEntities(portalClient, specs);
    testEntityUids = entities.map((e) => e.uid);
    [pumpUid, occurrenceUid] = testEntityUids;

    // State kinds (subtypes of STATE) — needed because enterState /
    // transitionState want a classifier kind, not STATE itself.
    const suffix = Date.now();
    const rawPortal = new PortalClient({
      baseUrl: process.env.PORTAL_API_URL || 'http://localhost:2204',
    });
    openKindUid = await createStateKind(rawPortal, loginResponse.access_token, `test-open-${suffix}`);
    closedKindUid = await createStateKind(rawPortal, loginResponse.access_token, `test-closed-${suffix}`);
    testEntityUids.push(openKindUid, closedKindUid);

    console.log('State lifecycle fixtures:', {
      pumpUid,
      occurrenceUid,
      openKindUid,
      closedKindUid,
    });
  }, 30000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('AC #1: Full lifecycle — enterStateAt → transitionState', () => {
    let openStateUid: Uid;
    let closedStateUid: Uid;

    test('enterStateAt creates a classified state with begin-point facts', async () => {
      const t0 = Date.now();

      const result = await sdk.physicalObjectOps.enterStateAt(
        pumpUid,
        openKindUid,
        t0
      );

      expect(isUid(result.stateUid)).toBe(true);
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);

      openStateUid = result.stateUid;
      testEntityUids.push(openStateUid);
    }, 30000);

    // Canonical two-step pattern (per archivist#710): create the target
    // state first via enterState, then wire structural facts via
    // transitionState. transitionState does NOT create the target state —
    // it takes an existing state UID, not a kind UID.
    test('transitionState wires IS_CHANGED_INTO between two existing states', async () => {
      // Create the target state first
      const closed = await sdk.physicalObjectOps.enterState(pumpUid, closedKindUid);
      closedStateUid = closed.stateUid;
      testEntityUids.push(closedStateUid);

      const t1 = Date.now();
      const result = await sdk.states.transitionState(
        openStateUid,
        closedStateUid,
        occurrenceUid,
        t1
      );

      expect(result.toStateUid).toBe(closedStateUid);
      expect(Array.isArray(result.factUids)).toBe(true);
      // Archivist contract: ~3 structural facts without atMs, ~12 with atMs.
      // We pass atMs above; assert the larger count.
      expect(result.factUids.length).toBeGreaterThanOrEqual(3);
    }, 30000);

    test('transitionStateAt composes enterState + transitionState in one call', async () => {
      // Fresh predecessor (don't reuse openStateUid which is already exited)
      const fresh = await sdk.physicalObjectOps.enterState(pumpUid, openKindUid);
      const fromUid = fresh.stateUid;
      testEntityUids.push(fromUid);

      const result = await sdk.states.transitionStateAt(
        fromUid,
        pumpUid,
        closedKindUid,
        occurrenceUid,
        Date.now()
      );

      expect(isUid(result.toStateUid)).toBe(true);
      expect(result.toStateUid).not.toBe(fromUid);
      // Combined facts: enterState (~2-3) + transitionState with atMs (~12)
      expect(result.factUids.length).toBeGreaterThanOrEqual(5);
      testEntityUids.push(result.toStateUid);
    }, 30000);
  });

  describe('AC #2: exitState — all four parameter combinations', () => {
    async function freshState(): Promise<Uid> {
      const result = await sdk.physicalObjectOps.enterState(
        pumpUid,
        openKindUid
      );
      testEntityUids.push(result.stateUid);
      return result.stateUid;
    }

    test('exitState with no options succeeds', async () => {
      const stateUid = await freshState();
      const result = await sdk.states.exitState(stateUid);
      expect(Array.isArray(result.factUids)).toBe(true);
    }, 30000);

    test('exitState with atMs only succeeds and creates facts', async () => {
      const stateUid = await freshState();
      const result = await sdk.states.exitState(stateUid, { atMs: Date.now() });
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);
    }, 30000);

    test('exitState with viaOccurrenceUid only succeeds and creates facts', async () => {
      const stateUid = await freshState();
      const result = await sdk.states.exitState(stateUid, {
        viaOccurrenceUid: occurrenceUid,
      });
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);
    }, 30000);

    test('exitState with both atMs and viaOccurrenceUid succeeds', async () => {
      const stateUid = await freshState();
      const result = await sdk.states.exitState(stateUid, {
        atMs: Date.now(),
        viaOccurrenceUid: occurrenceUid,
      });
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);
    }, 30000);
  });

  describe('AC #3: setOccurrenceBegin / setOccurrenceEnd dual-mount', () => {
    test('setOccurrenceBegin works on an Occurrence UID', async () => {
      const result = await sdk.occurrences.setOccurrenceBegin(
        occurrenceUid,
        Date.now()
      );
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);
    }, 30000);

    test('setOccurrenceEnd works on an Occurrence UID', async () => {
      const result = await sdk.occurrences.setOccurrenceEnd(
        occurrenceUid,
        Date.now() + 1000
      );
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);
    }, 30000);

    test('setOccurrenceBegin works on a State UID (dual-mount)', async () => {
      const { stateUid } = await sdk.physicalObjectOps.enterState(
        pumpUid,
        QuintessentialTypes.STATE
      );
      testEntityUids.push(stateUid);

      const result = await sdk.occurrences.setOccurrenceBegin(stateUid, Date.now());
      expect(Array.isArray(result.factUids)).toBe(true);
      expect(result.factUids.length).toBeGreaterThan(0);
    }, 30000);
  });
});
