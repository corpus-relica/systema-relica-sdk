import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: occurrence ordering, causes and triggering (#185 §6)
 *
 * Against a real Portal; everything made is deleted afterwards.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  IntegrationTestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

const CREATION_OR_TERMINATION = '1341';

describeIntegration('Occurrence links integration (#185)', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const testEntityUids: Uid[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;
  }, 10000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  async function occurrence(name: string, kindUid?: Uid): Promise<Uid> {
    const uid = await sdk.occurrences.createOccurrence(`${name}-${Date.now()}`, kindUid);
    testEntityUids.push(uid);
    return uid;
  }

  test('occursBefore and occursAfter read back predecessor first', async () => {
    const first = await occurrence('test-first');
    const second = await occurrence('test-second');
    const third = await occurrence('test-third');

    await sdk.occurrences.occursBefore(first, second);
    await sdk.occurrences.occursAfter(third, second);

    expect((await sdk.occurrences.getSuccessorOccurrences(first)).map((o) => o._uid)).toEqual([second]);
    expect((await sdk.occurrences.getSuccessorOccurrences(second)).map((o) => o._uid)).toEqual([third]);
    expect((await sdk.occurrences.getPredecessorOccurrences(second)).map((o) => o._uid)).toEqual([first]);
  }, 60000);

  test('causeBeginOf and causeEndOf, then their removes', async () => {
    const [pump] = await createTestEntities(portalClient, [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-pump-${Date.now()}` },
    ]);
    testEntityUids.push(pump.uid);
    const { stateUid } = await sdk.physicalObjectOps.enterState(pump.uid, QuintessentialTypes.STATE);
    testEntityUids.push(stateUid);
    const start = await occurrence('test-start');

    expect((await sdk.occurrences.causeBeginOf(start, stateUid)).factUids).toHaveLength(1);
    expect((await sdk.occurrences.causeEndOf(start, stateUid)).factUids).toHaveLength(1);

    expect((await sdk.occurrences.removeCauseBeginOf(start, stateUid)).removed).toHaveLength(1);
    expect((await sdk.occurrences.removeCauseEndOf(start, stateUid)).removed).toHaveLength(1);
  }, 60000);

  test('isTriggeringOf and isTriggeredBy on creations or terminations', async () => {
    const trigger = await occurrence('test-trigger', CREATION_OR_TERMINATION);
    const target = await occurrence('test-target', CREATION_OR_TERMINATION);
    const other = await occurrence('test-other', CREATION_OR_TERMINATION);

    expect((await sdk.occurrences.isTriggeringOf(trigger, target)).factUids).toHaveLength(1);
    expect((await sdk.occurrences.isTriggeredBy(other, trigger)).factUids).toHaveLength(1);
  }, 60000);

  test('setDate, findOrCreateDate, and a period opened then closed', async () => {
    const occ = await occurrence('test-dated');

    // The first time may also classify the date itself
    expect((await sdk.occurrences.setDate(occ, 2026, 10, 13)).factUids.length).toBeGreaterThan(0);
    expect((await sdk.occurrences.setDate(occ, 2026, 10, 13)).factUids).toEqual([]);
    expect(await sdk.occurrences.findOrCreateDate(2026, 10, 13)).toBe('20261013');

    const period = await sdk.occurrences.openPeriod(1791950000000);
    testEntityUids.push(period);
    expect(isUid(period)).toBe(true);
    expect((await sdk.occurrences.closePeriod(period, 1791953600000)).factUids.length).toBeGreaterThan(0);
    // A second end is refused, and the first one stays (the platform's #1349)
    await expect(sdk.occurrences.closePeriod(period, 1791957200000)).rejects.toThrow(/already ends at/);
  }, 60000);

  test('reanchorBegin moves a state\'s begin; a state without one is left alone', async () => {
    const [pump] = await createTestEntities(portalClient, [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-reanchor-${Date.now()}` },
    ]);
    testEntityUids.push(pump.uid);
    const timed = await sdk.physicalObjectOps.enterStateAt(pump.uid, QuintessentialTypes.STATE, 1791950000000);
    testEntityUids.push(timed.stateUid);
    const untimed = await sdk.physicalObjectOps.enterState(pump.uid, QuintessentialTypes.STATE);
    testEntityUids.push(untimed.stateUid);

    const moved = await sdk.states.reanchorBegin(timed.stateUid, 1791946400000);
    expect(isUid(moved.pointUid)).toBe(true);
    expect(moved.factUids.length).toBeGreaterThan(0);

    const skipped = await sdk.states.reanchorBegin(untimed.stateUid, 1791946400000);
    expect(skipped).toEqual({ factUids: [], pointUid: undefined });
  }, 60000);

  test('getCurrentStates lists a state not yet ended; getDeadline is empty without one', async () => {
    const [pump] = await createTestEntities(portalClient, [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-current-${Date.now()}` },
    ]);
    testEntityUids.push(pump.uid);
    const { stateUid } = await sdk.physicalObjectOps.enterState(pump.uid, QuintessentialTypes.STATE);
    testEntityUids.push(stateUid);

    expect((await sdk.physicalObjectOps.getCurrentStates(pump.uid)).map((s) => s._uid)).toContain(stateUid);
    expect(await sdk.states.getDeadline(stateUid)).toEqual({ periods: [], duePoints: [], dueValues: [] });
  }, 60000);
});
