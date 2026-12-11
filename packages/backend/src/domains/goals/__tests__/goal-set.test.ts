/**
 * GoalOperations — set a goal (#204)
 *
 * `set` runs one script: `createKind` on state 790123 for a new state kind,
 * `createState`, `addQualifiedAspect` (intention, active) and
 * `setIntendedSubject`. A subject Submit refuses drops only the subject.
 */

import {
  CommitScriptResult,
  DryRunScriptResult,
  INTENTION,
  QuintessentialTypes,
  ScriptRefusedError,
  ScriptUncertainError,
} from '@corpus-relica/sdk-protocol';
import { ACTIVE, GOAL, INTENTION_UID, QUALIFICATIONS_QUERY, STATE_KIND, SUBJECT, facts, setup } from './goal-fixtures';
import type { Uid } from '@corpus-relica/sdk-protocol';

const STATE = QuintessentialTypes.STATE;
const NEW_KIND = '1900000601';

const VALID = { valid: true, validationErrors: [], checked: 6 };
const DRY_RUN_OK: DryRunScriptResult = { ok: true, steps: [], wouldCreate: [], wouldDelete: [], validation: VALID, key: 'dry-run-key' };

function committed(withKind: boolean): CommitScriptResult {
  const step = (index: number, name: string, method: string, values: Record<string, Uid>) => ({
    index,
    let: name,
    target: STATE,
    method,
    created: [],
    deleted: [],
    values,
  });
  const steps = [
    step(0, 'goal', 'createState', { newEntity: GOAL }),
    step(1, 'intention', 'addQualifiedAspect', { aspect: INTENTION_UID }),
  ];
  return {
    outcome: 'committed',
    steps: withKind ? [step(0, 'kind', 'createKind', { newKind: NEW_KIND }), ...steps] : steps,
    created: [],
    deleted: [],
    validation: VALID,
  };
}

const GOAL_STEPS = (kindUid: Uid) => [
  { let: 'goal', target: STATE, method: 'createState', args: { name: 'Be debt-free', kindUid } },
  { let: 'intention', target: '$goal', method: 'addQualifiedAspect', args: { aspectKindUid: INTENTION, qualificationUid: ACTIVE } },
];
const SUBJECT_STEP = { target: '$goal', method: 'setIntendedSubject', args: { subjectUid: SUBJECT } };

function subjectRefused(lhUid: Uid): DryRunScriptResult {
  return {
    ...DRY_RUN_OK,
    validation: {
      valid: false,
      checked: 6,
      validationErrors: [
        { index: 5, lh_object_uid: lhUid, rel_type_uid: '1900000900', field: 'role1', message: "(x) can't play role1 (adopter of state) of relation (intended being in state)" },
      ],
    },
  };
}

describe('GoalOperations — set()', () => {
  it('makes a new state kind, the goal, its active intention and its subject in one script', async () => {
    const { portal, sdk } = setup({ dryRunScriptResult: DRY_RUN_OK, commitScriptResult: committed(true) });

    const result = await sdk.goals.set({
      name: 'Be debt-free',
      newStateKind: { name: 'debt-free', description: 'that owes nothing' },
      subjectUid: SUBJECT,
    });

    expect(result).toEqual({ goalUid: GOAL, stateKindUid: NEW_KIND, intentionUid: INTENTION_UID, subjectLinked: true });
    const steps = [
      { let: 'kind', target: STATE, method: 'createKind', args: { name: 'debt-free', supertypeUid: STATE, description: 'that owes nothing' } },
      ...GOAL_STEPS('$kind'),
      SUBJECT_STEP,
    ];
    const [dryRun] = portal.getCallsTo('dryRunScript');
    expect(dryRun.args[1]).toEqual(steps);
    expect(dryRun.args[3]).toEqual({ collectionUid: '100' });
    const [commit] = portal.getCallsTo('commitScript');
    expect(commit.args[1]).toEqual(steps);
    expect(commit.args[2]).toBe('dry-run-key');
    // State is the top kind: no supertype read
    expect(portal.getCallsTo('invokeMethod')).toHaveLength(0);
  });

  it('uses an existing state kind, and answers subjectLinked: false without a subject', async () => {
    const { portal, sdk } = setup({ dryRunScriptResult: DRY_RUN_OK, commitScriptResult: committed(false) });

    const result = await sdk.goals.set({ name: 'Be debt-free', stateKindUid: STATE_KIND, description: 'by spring' });

    expect(result).toEqual({ goalUid: GOAL, stateKindUid: STATE_KIND, intentionUid: INTENTION_UID, subjectLinked: false });
    const [createState, addIntention] = portal.getCallsTo('dryRunScript')[0].args[1];
    expect(createState.args).toEqual({ name: 'Be debt-free', kindUid: STATE_KIND, description: 'by spring' });
    expect(addIntention.method).toBe('addQualifiedAspect');
  });

  it('puts a new state kind under a given state kind, after checking it is one', async () => {
    const SUPER = '1900000602';
    const { portal, sdk } = setup({
      dryRunScriptResult: DRY_RUN_OK,
      commitScriptResult: committed(true),
      pullData: { [SUPER]: { _uid: SUPER, name: { value: 'financial state' }, _taxonomy: [SUPER, STATE, '730000'] } },
    });

    await sdk.goals.set({ name: 'x', newStateKind: { name: 'debt-free', supertypeUid: SUPER } });

    expect(portal.getCallsTo('dryRunScript')[0].args[1][0].args).toEqual({ name: 'debt-free', supertypeUid: SUPER });
  });

  it("refuses a new state kind under a kind that isn't a state, before the dry run", async () => {
    const { portal, sdk } = setup({
      pullData: { 730044: { _uid: '730044', name: { value: 'physical object' }, _taxonomy: ['730044', '730000'] } },
    });

    await expect(sdk.goals.set({ name: 'x', newStateKind: { name: 'y', supertypeUid: '730044' } })).rejects.toThrow(
      `'physical object' (730044) is not a kind of state (${STATE})`
    );
    expect(portal.getCallsTo('dryRunScript')).toHaveLength(0);
  });

  it('refuses a missing name, or not exactly one state kind, before calling Portal', async () => {
    const { portal, sdk } = setup();

    await expect(sdk.goals.set({ name: ' ', stateKindUid: STATE_KIND })).rejects.toThrow('Name is required');
    await expect(sdk.goals.set({ name: 'x' })).rejects.toThrow('Give exactly one of stateKindUid and newStateKind');
    await expect(sdk.goals.set({ name: 'x', stateKindUid: STATE_KIND, newStateKind: { name: 'y' } })).rejects.toThrow(
      'Give exactly one of stateKindUid and newStateKind'
    );
    await expect(sdk.goals.set({ name: 'x', newStateKind: { name: '' } })).rejects.toThrow('State kind name is required');
    expect(portal.calls).toHaveLength(0);
  });

  it('passes names starting with $ as literals', async () => {
    const { portal, sdk } = setup({ dryRunScriptResult: DRY_RUN_OK, commitScriptResult: committed(true) });

    await sdk.goals.set({ name: '$0 owed', newStateKind: { name: '$-free' } });

    const [kindStep, goalStep] = portal.getCallsTo('dryRunScript')[0].args[1];
    expect(kindStep.args.name).toBe('$$-free');
    expect(goalStep.args.name).toBe('$$0 owed');
  });

  it("makes the goal without a subject Submit refuses, and says why", async () => {
    const { portal, sdk } = setup({ dryRunScriptResult: [subjectRefused(SUBJECT), DRY_RUN_OK], commitScriptResult: committed(false) });

    const result = await sdk.goals.set({ name: 'Be debt-free', stateKindUid: STATE_KIND, subjectUid: SUBJECT });

    expect(result).toEqual({
      goalUid: GOAL,
      stateKindUid: STATE_KIND,
      intentionUid: INTENTION_UID,
      subjectLinked: false,
      subjectError: "(x) can't play role1 (adopter of state) of relation (intended being in state)",
    });
    expect(portal.getCallsTo('dryRunScript').map((c) => c.args[1])).toEqual([[...GOAL_STEPS(STATE_KIND), SUBJECT_STEP], GOAL_STEPS(STATE_KIND)]);
    const commits = portal.getCallsTo('commitScript');
    expect(commits).toHaveLength(1);
    expect(commits[0].args[1]).toEqual(GOAL_STEPS(STATE_KIND));
  });

  it('makes the goal without the subject when the subject step itself fails', async () => {
    const failedStep = { index: 2, target: '$goal', method: 'setIntendedSubject', message: 'No entity 42' };
    const { portal, sdk } = setup({
      dryRunScriptResult: [{ ok: false, steps: [], wouldCreate: [], wouldDelete: [], failedStep }, DRY_RUN_OK],
      commitScriptResult: committed(false),
    });

    const result = await sdk.goals.set({ name: 'Be debt-free', stateKindUid: STATE_KIND, subjectUid: SUBJECT });

    expect(result).toMatchObject({ subjectLinked: false, subjectError: 'No entity 42' });
    expect(portal.getCallsTo('dryRunScript')[1].args[1]).toEqual(GOAL_STEPS(STATE_KIND));
    expect(portal.getCallsTo('commitScript')).toHaveLength(1);
  });

  it('refuses the whole goal when Submit refuses anything besides the subject', async () => {
    const { portal, sdk } = setup({ dryRunScriptResult: subjectRefused(GOAL), commitScriptResult: committed(false) });

    const error = await sdk.goals
      .set({ name: 'Be debt-free', stateKindUid: STATE_KIND, subjectUid: SUBJECT })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ScriptRefusedError);
    expect((error as ScriptRefusedError).reason).toBe('invalid');
    expect(portal.getCallsTo('dryRunScript')).toHaveLength(1);
    expect(portal.getCallsTo('commitScript')).toHaveLength(0);
  });

  it('refuses a state kind the dry run refuses, with no retry', async () => {
    const failedStep = { index: 0, target: STATE, method: 'createState', message: 'kindInCategoryOf failed' };
    const { portal, sdk } = setup({ dryRunScriptResult: { ok: false, steps: [], wouldCreate: [], wouldDelete: [], failedStep } });

    await expect(sdk.goals.set({ name: 'x', stateKindUid: '193671', subjectUid: SUBJECT })).rejects.toBeInstanceOf(ScriptRefusedError);
    expect(portal.getCallsTo('dryRunScript')).toHaveLength(1);
  });

  it('throws ScriptUncertainError when the commit may have been written', async () => {
    const { sdk } = setup({ dryRunScriptResult: DRY_RUN_OK, commitScriptResult: { outcome: 'uncertain', message: 'Lost in transit' } });

    await expect(sdk.goals.set({ name: 'x', stateKindUid: STATE_KIND })).rejects.toBeInstanceOf(ScriptUncertainError);
  });

  it("refuses to set a goal when the intention's values aren't found", async () => {
    const { portal, sdk } = setup({
      queryExecuteResults: { [QUALIFICATIONS_QUERY]: facts({ fact_uid: '1', lh_object_uid: ACTIVE, lh_object_name: 'active' }) },
    });

    await expect(sdk.goals.set({ name: 'x', stateKindUid: STATE_KIND })).rejects.toThrow('missing: fulfilled, abandoned');
    expect(portal.getCallsTo('dryRunScript')).toHaveLength(0);
  });

  it("finds the intention's values once per SDK, by name, the oldest of each", async () => {
    const { portal, sdk } = setup({
      dryRunScriptResult: DRY_RUN_OK,
      commitScriptResult: committed(false),
      queryExecuteResults: {
        [QUALIFICATIONS_QUERY]: facts(
          { fact_uid: '9', lh_object_uid: '1900000899', lh_object_name: 'active' },
          { fact_uid: '1', lh_object_uid: ACTIVE, lh_object_name: 'active' },
          { fact_uid: '2', lh_object_uid: '1900000802', lh_object_name: 'fulfilled' },
          { fact_uid: '3', lh_object_uid: '1900000803', lh_object_name: 'abandoned' }
        ),
      },
    });

    await sdk.goals.set({ name: 'a', stateKindUid: STATE_KIND });
    await sdk.goals.set({ name: 'b', stateKindUid: STATE_KIND });

    expect(portal.getCallsTo('queryExecute').map((c) => c.args[1])).toEqual([QUALIFICATIONS_QUERY]);
    expect(portal.getCallsTo('dryRunScript')[1].args[1][1].args.qualificationUid).toBe(ACTIVE);
  });
});
