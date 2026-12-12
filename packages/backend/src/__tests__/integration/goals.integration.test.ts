import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: goals (#204)
 *
 * Sets a goal with a new state kind and a subject, reads it back, moves it
 * through fulfilled, abandoned and active, sets one whose subject Submit
 * refuses, and refuses a state kind that isn't one. Writes to the caller's
 * default collection and deletes what it made.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { INTENTION, QuintessentialTypes, ScriptRefusedError } from '@corpus-relica/sdk-protocol';
import {
  PortalAPITestClient,
  createPortalTestClient,
  cleanupTestEntities,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Goals integration (#204)', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  const made: Uid[] = [];
  const suffix = Date.now();
  let subjectUid: Uid;
  let stateKindUid: Uid;
  let goalUid: Uid;

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;

    const subject = await sdk.physicalObjectOps.createWithNewKind({
      name: `test goal subject ${suffix}`,
      kind: { name: `test-goal-subject-kind-${suffix}` },
    });
    subjectUid = subject.uid;
    made.push(subject.kindUid, subject.uid);
  }, 60000);

  afterAll(async () => {
    // Intentions and goals before their kinds, individuals before theirs
    await cleanupTestEntities(portalClient, [...made].reverse());
  }, 30000);

  test('set makes a new state kind, a goal nothing is in, its active intention and its subject', async () => {
    const result = await sdk.goals.set({
      name: `test be debt-free ${suffix}`,
      newStateKind: { name: `test-debt-free-${suffix}` },
      description: 'by spring',
      subjectUid,
    });
    made.push(result.stateKindUid, result.goalUid, result.intentionUid);
    stateKindUid = result.stateKindUid;
    goalUid = result.goalUid;

    expect(result.subjectLinked).toBe(true);
    const goal = await sdk.goals.getGoal(goalUid);
    expect(goal).toMatchObject({
      uid: goalUid,
      name: `test be debt-free ${suffix}`,
      stateKindUid,
      intentionUid: result.intentionUid,
      status: 'active',
      subjects: [{ uid: subjectUid, name: `test goal subject ${suffix}` }],
    });

    const kind = await sdk.get(stateKindUid);
    expect(kind._taxonomy).toEqual(expect.arrayContaining([stateKindUid, QuintessentialTypes.STATE]));
    // Wanted, not the case: nothing is in the goal
    const occupants = await sdk.portal.queryExecute(sdk._resolveAuthContext().token, `? > 5448 > ${goalUid}`, { page: 1, pageSize: 5 });
    expect(occupants.data?.facts ?? []).toEqual([]);
  }, 60000);

  test('getGoalsAbout answers the goal with its status', async () => {
    const goals = await sdk.goals.getGoalsAbout(subjectUid);

    expect(goals).toEqual([{ uid: goalUid, name: `test be debt-free ${suffix}`, intentionUid: expect.any(String), status: 'active' }]);
  }, 30000);

  test('fulfill, abandon and reactivate move the status, and a repeat writes nothing', async () => {
    await expect(sdk.goals.fulfill(goalUid)).resolves.toEqual({ goalUid, status: 'fulfilled', changed: true });
    expect((await sdk.goals.getGoal(goalUid)).status).toBe('fulfilled');
    await expect(sdk.goals.fulfill(goalUid)).resolves.toEqual({ goalUid, status: 'fulfilled', changed: false });

    await expect(sdk.goals.abandon(goalUid)).resolves.toMatchObject({ status: 'abandoned', changed: true });
    expect(await sdk.goals.getGoalsAbout(subjectUid, { status: 'abandoned' })).toHaveLength(1);
    expect(await sdk.goals.getGoalsAbout(subjectUid, { status: 'active' })).toEqual([]);

    await expect(sdk.goals.reactivate(goalUid)).resolves.toMatchObject({ status: 'active', changed: true });
    expect((await sdk.goals.getGoal(goalUid)).status).toBe('active');
  }, 60000);

  test('a subject that cannot be adopter of state drops only the subject', async () => {
    const result = await sdk.goals.set({ name: `test unlinked goal ${suffix}`, stateKindUid, subjectUid: INTENTION });
    made.push(result.goalUid, result.intentionUid);

    expect(result).toMatchObject({ stateKindUid, subjectLinked: false });
    expect(result.subjectError).toContain('adopter of state');
    await expect(sdk.goals.getGoal(result.goalUid)).resolves.toMatchObject({ status: 'active', subjects: [] });
  }, 60000);

  test("a state kind that isn't one is refused, and a thing that isn't a goal can't be read as one", async () => {
    await expect(sdk.goals.set({ name: `test refused goal ${suffix}`, stateKindUid: QuintessentialTypes.OCCURRENCE })).rejects.toBeInstanceOf(
      ScriptRefusedError
    );
    await expect(sdk.goals.getGoal(subjectUid)).rejects.toThrow(`${subjectUid} is not a goal`);
  }, 30000);
});
