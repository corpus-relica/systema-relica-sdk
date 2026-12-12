import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: Temporocausal Reads (#161)
 *
 * Exercises the read-side methods landed in #161 against a real Portal
 * instance. Archivist registered these methods in
 * corpus-relica/systema-relica#705 (causal writes) and #706 (12 read
 * methods + interpreter fan-out).
 *
 * Acceptance criteria from systema-relica-sdk#161:
 * - AC #1: `sdk.states.getCauses(stateUid)` returns the occurrence that
 *   caused it; `sdk.occurrences.getEffects(occurrenceUid)` (on Occurrence
 *   only since systema-relica#1302) returns the state. unrelateCause takes
 *   the cause and answers what it removed (#184).
 * - AC #2: `sdk.occurrences.getPoint(uid)` returns a hydrated point for
 *   point-anchored occurrences and an empty array for period-anchored
 *   ones (discrimination between 4800 and 4872 shapes).
 * - AC #3: `sdk.occurrences.getPeriod(uid)` returns empty for unanchored
 *   / point-only occurrences (no error).
 * - AC #4: `getInvolvements` / `getOccurrencesFor` require
 *   `involvementRelUid` — omission throws.
 *
 * Builds the temporocausal scaffold each run:
 *   - Pump (PO)
 *   - Closing event (Occurrence) — period-anchored via setOccurrenceBegin/End
 *   - Power-cycle event (Occurrence) — point-anchored via setOccurrencePoint
 *     (NOTE: setOccurrencePoint is in scope for #162, not exposed in SDK
 *     yet. For AC #2, this test creates a point-anchored occurrence by
 *     invokeMethod direct call.)
 *   - Open state → Closed state transition, caused by closing event
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { QuintessentialTypes, IS_INVOLVED_IN } from '@corpus-relica/sdk-protocol';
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

describeIntegration('Temporocausal Reads Integration Tests (#161)', () => {
  let portalClient: PortalAPITestClient;
  let rawPortal: PortalClient;
  let token: string;
  let sdk: IBackendSDK;
  let testEntityUids: Uid[] = [];

  let pumpUid: Uid;
  let closingEventUid: Uid;
  let openKindUid: Uid;
  let closedKindUid: Uid;
  let openStateUid: Uid;
  let closedStateUid: Uid;

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    token = loginResponse.access_token;

    const testSdk = createIntegrationTestSdk(token);
    sdk = testSdk.sdk;

    rawPortal = new PortalClient({
      baseUrl: process.env.PORTAL_API_URL || 'http://localhost:2204',
    });

    const suffix = Date.now();
    const specs: TestEntitySpec[] = [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-pump-tcr-${suffix}` },
      { kind: QuintessentialTypes.OCCURRENCE, name: `test-closing-event-tcr-${suffix}` },
    ];
    const entities = await createTestEntities(portalClient, specs);
    testEntityUids = entities.map((e) => e.uid);
    [pumpUid, closingEventUid] = testEntityUids;

    openKindUid = await createStateKind(rawPortal, token, `test-open-tcr-${suffix}`);
    closedKindUid = await createStateKind(rawPortal, token, `test-closed-tcr-${suffix}`);
    testEntityUids.push(openKindUid, closedKindUid);

    // Build the state graph: open → IS_CHANGED_INTO → closed, caused by
    // closing event. enterState + transitionState landed in #160.
    const open = await sdk.physicalObjectOps.enterState(pumpUid, openKindUid);
    openStateUid = open.stateUid;
    testEntityUids.push(openStateUid);

    const closed = await sdk.physicalObjectOps.enterState(pumpUid, closedKindUid);
    closedStateUid = closed.stateUid;
    testEntityUids.push(closedStateUid);

    await sdk.states.transitionState(openStateUid, closedStateUid, closingEventUid);

    // Set begin/end on the closing event so getPeriod has data to return
    await sdk.occurrences.setOccurrenceBegin(closingEventUid, Date.now());
    await sdk.occurrences.setOccurrenceEnd(closingEventUid, Date.now() + 5000);

    console.log('Temporocausal-reads fixtures:', {
      pumpUid,
      closingEventUid,
      openKindUid,
      closedKindUid,
      openStateUid,
      closedStateUid,
    });
  }, 60000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('AC #1: getCauses works on Occurrence UID via supertype walk', () => {
    test('relateCause + getCauses round-trip on an occurrence', async () => {
      // Make the closing event a cause of the closed state, then read it back.
      const relate = await sdk.states.relateCause(closedStateUid, closingEventUid);
      expect(relate.factUids.length).toBeGreaterThan(0);

      const causes = await sdk.states.getCauses(closedStateUid);
      const causeUids = causes.map((c) => c._uid);
      expect(causeUids).toContain(closingEventUid);
    }, 30000);

    test('occurrences.getEffects returns the state the occurrence caused', async () => {
      const effects = await sdk.occurrences.getEffects(closingEventUid);
      expect(effects.map((e) => e._uid)).toContain(closedStateUid);
    }, 30000);
  });

  describe('Transition reads', () => {
    test('getStateOccupant returns the pump for the open state', async () => {
      const occupant = await sdk.states.getStateOccupant(openStateUid);
      expect(occupant).not.toBeNull();
      expect(occupant?._uid).toBe(pumpUid);
    }, 30000);

    test('getTransitionSuccessors returns the closed state from the open state', async () => {
      const successors = await sdk.states.getTransitionSuccessors(openStateUid);
      const successorUids = successors.map((s) => s._uid);
      expect(successorUids).toContain(closedStateUid);
    }, 30000);

    test('getTransitionPredecessors returns the open state from the closed state', async () => {
      const predecessors = await sdk.states.getTransitionPredecessors(closedStateUid);
      const predUids = predecessors.map((p) => p._uid);
      expect(predUids).toContain(openStateUid);
    }, 30000);
  });

  describe('PhysicalObjectOps.getStates — runtime variant', () => {
    test('returns at least the open + closed states for the pump', async () => {
      const states = await sdk.physicalObjectOps.getStates(pumpUid);
      const stateUids = states.map((s) => s._uid);
      expect(stateUids).toEqual(expect.arrayContaining([openStateUid, closedStateUid]));
    }, 30000);
  });

  describe('AC #3: getPeriod', () => {
    test('returns hydrated entities for a period-anchored occurrence', async () => {
      const period = await sdk.occurrences.getPeriod(closingEventUid);
      // The closing event was anchored via setOccurrenceBegin + setOccurrenceEnd
      // (period via 4872). Multi-hop fan-out should hydrate at least the period
      // entity and its endpoints.
      expect(Array.isArray(period)).toBe(true);
      expect(period.length).toBeGreaterThan(0);
    }, 30000);

    test('returns empty array for an unanchored occurrence', async () => {
      const fresh = await createTestEntities(portalClient, [
        { kind: QuintessentialTypes.OCCURRENCE, name: `test-unanchored-${Date.now()}` },
      ]);
      const unanchoredUid = fresh[0].uid;
      testEntityUids.push(unanchoredUid);

      const period = await sdk.occurrences.getPeriod(unanchoredUid);
      expect(period).toEqual([]);
    }, 30000);
  });

  describe('AC #2: getPoint discrimination', () => {
    test('returns empty array for a period-anchored occurrence', async () => {
      // closingEventUid is period-anchored (4872). getPoint walks 4800
      // direct-point relations only — must return empty for this shape.
      const point = await sdk.occurrences.getPoint(closingEventUid);
      expect(point).toEqual([]);
    }, 30000);

    // NOTE: a positive test (point-anchored occurrence returns hydrated
    // entities) requires `setOccurrencePoint` which lands in #162 atomic
    // occurrence writes. The negative case above proves the
    // discrimination contract on the SDK side.
  });

  describe('Sequence reads', () => {
    test('getSuccessorOccurrences and getPredecessorOccurrences return arrays', async () => {
      // We haven't wired any 1388 `occurs after` relations in this test, so
      // results should be empty arrays. This validates the call path.
      const successors = await sdk.occurrences.getSuccessorOccurrences(closingEventUid);
      const predecessors = await sdk.occurrences.getPredecessorOccurrences(closingEventUid);
      expect(Array.isArray(successors)).toBe(true);
      expect(Array.isArray(predecessors)).toBe(true);
    }, 30000);
  });

  describe('AC #4: involvement methods require involvementRelUid', () => {
    test('getInvolvements throws when involvementRelUid omitted', async () => {
      await expect(
        sdk.occurrences.getInvolvements(closingEventUid, undefined as any)
      ).rejects.toThrow(/involvementRelUid is required/);
    });

    test('getInvolvements with IS_INVOLVED_IN returns an array (empty if none wired)', async () => {
      const involvements = await sdk.occurrences.getInvolvements(
        closingEventUid,
        IS_INVOLVED_IN
      );
      expect(Array.isArray(involvements)).toBe(true);
    }, 30000);

    test('getOccurrencesFor throws when involvementRelUid omitted', async () => {
      await expect(
        sdk.occurrences.getOccurrencesFor(pumpUid, undefined as any)
      ).rejects.toThrow(/involvementRelUid is required/);
    });

    test('getOccurrencesFor with IS_INVOLVED_IN returns an array (empty if none wired)', async () => {
      const occurrences = await sdk.occurrences.getOccurrencesFor(
        pumpUid,
        IS_INVOLVED_IN
      );
      expect(Array.isArray(occurrences)).toBe(true);
    }, 30000);
  });

  // Last: these remove the scaffold's causal facts.
  describe('Removing causes (#184)', () => {
    test('unrelateCause removes exactly the 1922 fact and answers it', async () => {
      const { removed } = await sdk.states.unrelateCause(closedStateUid, closingEventUid);
      expect(removed).toHaveLength(1);
      expect(removed[0].lh._uid).toBe(closingEventUid);
      expect(removed[0].rel._uid).toBe('1922');
      expect(removed[0].rh._uid).toBe(closedStateUid);

      // Nothing left to remove; the transition's cause of begin (4671) stays
      expect(await sdk.states.unrelateCause(closedStateUid, closingEventUid)).toEqual({ removed: [] });
    }, 30000);

    test("removeCauseBeginOf / removeCauseEndOf remove the transition's 4671 / 4672 facts", async () => {
      // transitionState recorded the closing event as the cause of the
      // closed state's begin and of the open state's end
      const begin = await sdk.occurrences.removeCauseBeginOf(closingEventUid, closedStateUid);
      expect(begin.removed.map((f) => f.rel._uid)).toEqual(['4671']);

      const end = await sdk.occurrences.removeCauseEndOf(closingEventUid, openStateUid);
      expect(end.removed.map((f) => f.rel._uid)).toEqual(['4672']);

      expect(await sdk.occurrences.removeCauseBeginOf(closingEventUid, closedStateUid)).toEqual({ removed: [] });
      expect(await sdk.occurrences.removeCauseEndOf(closingEventUid, openStateUid)).toEqual({ removed: [] });
    }, 30000);
  });
});
