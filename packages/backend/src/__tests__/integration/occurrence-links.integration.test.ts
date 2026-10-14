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
} from './test-setup';

const CREATION_OR_TERMINATION = 1341;

describe('Occurrence links integration (#185)', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const testEntityUids: number[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({ username: 'HugoEbris', password: '***REMOVED***' });
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;
  }, 10000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  async function occurrence(name: string, kindUid?: number): Promise<number> {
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
});
