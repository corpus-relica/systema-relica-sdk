/**
 * GoalOperations — reads (#204)
 *
 * `getGoal` adds the status and subjects `get(uid)` doesn't answer.
 * `getGoalsAbout` finds the relation "intended being in state" by name,
 * then answers the goals about a thing with their statuses in two queries.
 */

import { INTENTION } from '@corpus-relica/sdk-protocol';
import {
  GOAL,
  INTENDED_BEING_IN_STATE,
  INTENTION_UID,
  RELATION_QUERY,
  STATE_KIND,
  SUBJECT,
  facts,
  intentionQuery,
  intentionWith,
  setup,
} from './goal-fixtures';

const about = `${SUBJECT} > =${INTENDED_BEING_IN_STATE} > ?1.goal`;
const GOALS_QUERY = `${about}\n?2.intention > 1225 > ${INTENTION}\n?1.goal > 1727 > ?2.intention`;
const VALUES_QUERY = `${about}\n?1.goal > 1727 > ?2.intention\n?2.intention > 1225 > ${INTENTION}\n?2.intention > 5020 > ?3.value`;

const RELATION = facts(
  { fact_uid: '5', lh_object_uid: '1900000901', lh_object_name: 'intended being in state (old)', rh_object_uid: '4658' },
  { fact_uid: '4', lh_object_uid: INTENDED_BEING_IN_STATE, lh_object_name: 'intended being in state', rh_object_uid: '4658' }
);

const OTHER_GOAL = '1900000511';
const OTHER_INTENTION = '1900000512';

describe('GoalOperations — getGoal()', () => {
  it('answers the goal with its state kind, status and subjects', async () => {
    const { portal, sdk } = setup({
      queryExecuteResults: { [intentionQuery(GOAL)]: intentionWith('active') },
      pullData: {
        [GOAL]: { _uid: GOAL, name: { value: 'Be debt-free' }, description: { value: 'by spring' }, _taxonomy: [STATE_KIND, '790123', '730000'] },
      },
      invokeMethodResults: {
        getIntendedSubject: {
          returnMap: {
            subjects: [{ uid: SUBJECT, quintType: 'physicalObject', nature: 'individual', model: { _uid: SUBJECT, name: { _factUid: '1', value: 'Hugo' } } }],
          },
        },
      },
    });

    await expect(sdk.goals.getGoal(GOAL)).resolves.toEqual({
      uid: GOAL,
      name: 'Be debt-free',
      description: 'by spring',
      stateKindUid: STATE_KIND,
      intentionUid: INTENTION_UID,
      status: 'active',
      subjects: [{ uid: SUBJECT, name: 'Hugo' }],
    });
    const invoked = portal.getCallsTo('invokeMethod').map((c) => [c.args[1], c.args[2]]);
    expect(invoked).toEqual(expect.arrayContaining([[GOAL, 'getIntendedSubject']]));
  });

  it('answers no subjects for a goal about nothing, and an empty description', async () => {
    const { sdk } = setup({
      queryExecuteResults: { [intentionQuery(GOAL)]: intentionWith('abandoned') },
      pullData: { [GOAL]: { _uid: GOAL, name: { value: 'Be fit' }, _taxonomy: [STATE_KIND, '790123'] } },
      invokeMethodResults: { getIntendedSubject: { returnMap: { subjects: [] } } },
    });

    await expect(sdk.goals.getGoal(GOAL)).resolves.toMatchObject({ status: 'abandoned', description: '', subjects: [] });
  });

  it("throws for a thing that isn't a goal, before reading it", async () => {
    const { portal, sdk } = setup();

    await expect(sdk.goals.getGoal('42')).rejects.toThrow('42 is not a goal');
    expect(portal.getCallsTo('invokeMethod')).toHaveLength(0);
  });
});

describe('GoalOperations — getGoalsAbout()', () => {
  const answers = {
    [RELATION_QUERY]: RELATION,
    [GOALS_QUERY]: facts(
      { fact_uid: '21', lh_object_uid: OTHER_GOAL, lh_object_name: 'Roof fixed', rel_type_uid: '1727', rh_object_uid: OTHER_INTENTION },
      { fact_uid: '20', lh_object_uid: GOAL, lh_object_name: 'Be debt-free', rel_type_uid: '1727', rh_object_uid: INTENTION_UID }
    ),
    [VALUES_QUERY]: facts(
      { fact_uid: '30', lh_object_uid: INTENTION_UID, rel_type_uid: '5020', rh_object_name: 'active' },
      { fact_uid: '31', lh_object_uid: OTHER_INTENTION, rel_type_uid: '5020', rh_object_name: 'fulfilled' }
    ),
  };

  it('answers the goals about a thing with their statuses, oldest first', async () => {
    const { portal, sdk } = setup({ queryExecuteResults: answers });

    await expect(sdk.goals.getGoalsAbout(SUBJECT)).resolves.toEqual([
      { uid: GOAL, name: 'Be debt-free', intentionUid: INTENTION_UID, status: 'active' },
      { uid: OTHER_GOAL, name: 'Roof fixed', intentionUid: OTHER_INTENTION, status: 'fulfilled' },
    ]);

    const [relation, ...rest] = portal.getCallsTo('queryExecute');
    expect(relation.args[1]).toBe(RELATION_QUERY);
    expect(relation.args[2]).toEqual({
      page: 1,
      pageSize: 50,
      filterOptions: { search: { field: 'lh_object_name', term: 'intended being in state', mode: 'contains' } },
    });
    expect(rest.map((c) => c.args[1]).sort()).toEqual([GOALS_QUERY, VALUES_QUERY].sort());
  });

  it('filters by status, and finds the relation once per SDK', async () => {
    const { portal, sdk } = setup({ queryExecuteResults: answers });

    await expect(sdk.goals.getGoalsAbout(SUBJECT, { status: 'fulfilled' })).resolves.toEqual([
      { uid: OTHER_GOAL, name: 'Roof fixed', intentionUid: OTHER_INTENTION, status: 'fulfilled' },
    ]);
    await sdk.goals.getGoalsAbout(SUBJECT);

    expect(portal.getCallsTo('queryExecute').filter((c) => c.args[1] === RELATION_QUERY)).toHaveLength(1);
  });

  it('answers [] for a thing no goal is about', async () => {
    const { sdk } = setup({ queryExecuteResults: { [RELATION_QUERY]: RELATION } });

    await expect(sdk.goals.getGoalsAbout(SUBJECT)).resolves.toEqual([]);
  });

  it("throws when the relation isn't found, and looks again next time", async () => {
    const { portal, sdk } = setup();

    await expect(sdk.goals.getGoalsAbout(SUBJECT)).rejects.toThrow(
      "Goals need the relation 'intended being in state' under 4658; none found"
    );
    await expect(sdk.goals.getGoalsAbout(SUBJECT)).rejects.toThrow('none found');
    expect(portal.getCallsTo('queryExecute').filter((c) => c.args[1] === RELATION_QUERY)).toHaveLength(2);
  });

  it('throws when a query is refused', async () => {
    const { sdk } = setup({
      queryExecuteResults: { [RELATION_QUERY]: RELATION, [GOALS_QUERY]: { success: false, error: 'Invalid query syntax', statusCode: 400 } },
    });

    await expect(sdk.goals.getGoalsAbout(SUBJECT)).rejects.toThrow('getGoalsAbout: Invalid query syntax');
  });
});
