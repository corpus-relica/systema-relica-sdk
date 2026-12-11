/**
 * GoalOperations — fulfil, abandon, reactivate (#204)
 *
 * Each requalifies the goal's intention. A goal already in that status is
 * left as it is; a `requalify` that writes nothing (its guard skipped) throws.
 */

import { MethodInvokeError } from '@corpus-relica/sdk-protocol';
import { ABANDONED, ACTIVE, FULFILLED, GOAL, INTENTION_UID, facts, intentionQuery, intentionWith, setup } from './goal-fixtures';

const REQUALIFIED = { createdFacts: ['99001'], deletedFacts: ['99000'] };

describe('GoalOperations — status changes', () => {
  it.each([
    ['fulfill', 'active', 'fulfilled', FULFILLED],
    ['abandon', 'active', 'abandoned', ABANDONED],
    ['reactivate', 'fulfilled', 'active', ACTIVE],
    ['reactivate', 'abandoned', 'active', ACTIVE],
    ['abandon', 'fulfilled', 'abandoned', ABANDONED],
  ] as const)('%s on a %s goal requalifies its intention %s', async (method, from, to, qualificationUid) => {
    const { portal, sdk, invalidate } = setup({
      queryExecuteResults: { [intentionQuery(GOAL)]: intentionWith(from) },
      invokeMethodResults: { requalify: REQUALIFIED },
    });

    await expect(sdk.goals[method](GOAL)).resolves.toEqual({ goalUid: GOAL, status: to, changed: true });

    const [call] = portal.getCallsTo('invokeMethod');
    expect([call.args[1], call.args[2], call.args[3]]).toEqual([INTENTION_UID, 'requalify', { qualificationUid }]);
    expect(call.args[5]).toEqual({ collectionUid: '100' });
    expect(invalidate).toHaveBeenCalledWith(INTENTION_UID);
    expect(invalidate).toHaveBeenCalledWith(GOAL);
  });

  it('writes nothing for a goal that already has the status', async () => {
    const { portal, sdk } = setup({ queryExecuteResults: { [intentionQuery(GOAL)]: intentionWith('fulfilled') } });

    await expect(sdk.goals.fulfill(GOAL)).resolves.toEqual({ goalUid: GOAL, status: 'fulfilled', changed: false });
    expect(portal.getCallsTo('invokeMethod')).toHaveLength(0);
  });

  it('throws when requalify wrote nothing', async () => {
    const { sdk } = setup({
      queryExecuteResults: { [intentionQuery(GOAL)]: intentionWith('active') },
      invokeMethodResults: { requalify: { createdFacts: [], deletedFacts: [] } },
    });

    await expect(sdk.goals.abandon(GOAL)).rejects.toThrow(`Goal ${GOAL} was not marked abandoned: requalify wrote nothing`);
  });

  it('passes on a refused requalify', async () => {
    const { sdk } = setup({
      queryExecuteResults: { [intentionQuery(GOAL)]: intentionWith('active') },
      invokeMethodResults: { requalify: new MethodInvokeError('Not allowed', 'requalify', INTENTION_UID, 403) },
    });

    await expect(sdk.goals.fulfill(GOAL)).rejects.toBeInstanceOf(MethodInvokeError);
  });

  it('throws for a thing with no intention', async () => {
    const { portal, sdk } = setup();

    await expect(sdk.goals.fulfill('42')).rejects.toThrow('42 is not a goal: it has no intention (790700) with a value');
    expect(portal.getCallsTo('invokeMethod')).toHaveLength(0);
  });

  it('throws for an intention whose value is not a status', async () => {
    const { sdk } = setup({
      queryExecuteResults: { [intentionQuery(GOAL)]: facts({ fact_uid: '1', lh_object_uid: INTENTION_UID, rh_object_name: 'postponed' }) },
    });

    await expect(sdk.goals.fulfill(GOAL)).rejects.toThrow(
      `Goal ${GOAL}'s intention has the value 'postponed', not active, fulfilled or abandoned`
    );
  });
});
