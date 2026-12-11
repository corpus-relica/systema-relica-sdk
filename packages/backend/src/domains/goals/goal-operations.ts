/**
 * Goal Domain Operations (#204)
 *
 * A goal is a wanted state: a state that nothing is in, with an intention
 * aspect (790700) whose value is its status, and the things it is about
 * (`subject > intended being in state > goal`). Every write goes through
 * platform methods: `createState` (systema-relica#1363),
 * `addQualifiedAspect`, `setIntendedSubject` and `requalify`.
 *
 * The intention's values (active, fulfilled, abandoned) and the relation
 * "intended being in state" are dev allocations, not dictionary UIDs, so
 * they are found by name, as the platform's own content checks find them,
 * and kept for the life of this SDK instance.
 */

import {
  INTENTION,
  HAS_AS_ASPECT,
  IS_CLASSIFIED_AS,
  IS_QUALIFICATION_OF,
  IS_QUALIFIED_AS,
  IS_SPECIALIZATION_OF,
  QuintessentialTypes,
  compareUids,
  ScriptRefusedError,
  type CommittedStep,
  type GetGoalsAboutOptions,
  type Goal,
  type GoalRef,
  type GoalStatus,
  type GoalStatusChange,
  type GoalSummary,
  type ResolvedEntity,
  type ScriptStep,
  type SetGoalInput,
  type SetGoalResult,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations, committedValueOf, scriptLiteral } from '../base/domain-operations';
import type { Uid } from '@corpus-relica/sdk-protocol';

const STATE = { uid: QuintessentialTypes.STATE, name: 'state' };

/** "binary relation between individual things", the parent of "intended being in state" */
const BINARY_RELATION_BETWEEN_INDIVIDUALS = '4658';
const INTENDED_BEING_IN_STATE = 'intended being in state';

const STATUSES: GoalStatus[] = ['active', 'fulfilled', 'abandoned'];

/** A fact row as GEL answers it: UIDs as text (systema-relica-public#30). */
type Fact = Record<string, unknown> & {
  fact_uid: Uid;
  lh_object_uid: Uid;
  rh_object_uid: Uid;
  lh_object_name?: string;
  rh_object_name?: string;
};

function statusOf(goalUid: Uid, valueName: unknown): GoalStatus {
  const status = STATUSES.find((s) => s === valueName);
  if (!status) {
    throw new Error(`Goal ${goalUid}'s intention has the value '${String(valueName)}', not active, fulfilled or abandoned`);
  }
  return status;
}

function refOf(entity: ResolvedEntity): GoalRef {
  const name = entity.model?.name;
  return { uid: entity.uid, name: typeof name === 'string' ? name : (name?.value ?? '') };
}

/** Facts in the order they were written, so the first of a name is the oldest. */
function byFactUid(facts: Fact[]): Fact[] {
  return [...facts].sort((a, b) => compareUids(a.fact_uid, b.fact_uid));
}

/**
 * Goal domain operation class
 *
 * Sets goals, changes their status, and reads them.
 */
export class GoalOperations extends DomainOperations {
  private qualificationsFound?: Promise<Record<GoalStatus, Uid>>;
  private relationFound?: Promise<Uid>;

  /**
   * Set a goal: a new state of a state kind that nothing is in, its
   * intention qualified active, and optionally a new state kind and the
   * thing it is about, all or nothing.
   *
   * Runs one script, dry run then commit: `createKind` on state 790123
   * (with `newStateKind`), `createState` on 790123, `addQualifiedAspect`
   * (intention 790700, active) and `setIntendedSubject` on the new state.
   *
   * A subject Submit refuses (e.g. one that can't be "adopter of state")
   * doesn't refuse the goal: the script runs again without it, and the
   * answer says `subjectLinked: false` with `subjectError`.
   *
   * @throws Error before anything is written: no name, not exactly one of
   *   `stateKindUid` / `newStateKind`, or a `newStateKind.supertypeUid` that
   *   isn't a kind of state
   * @throws ScriptRefusedError when nothing was written, e.g. a
   *   `stateKindUid` that isn't a kind of state (`failedStep.message`)
   * @throws ScriptUncertainError when the commit may have been written.
   *   **Don't retry blindly**: a retry makes a second goal.
   *
   * @example
   * const { goalUid, subjectLinked } = await sdk.goals.set({
   *   name: 'Be debt-free',
   *   newStateKind: { name: 'debt-free' },
   *   subjectUid: personUid,
   * });
   */
  async set(input: SetGoalInput): Promise<SetGoalResult> {
    if (!input.name || input.name.trim() === '') {
      throw new Error('Name is required');
    }
    if ((input.stateKindUid == null) === (input.newStateKind == null)) {
      throw new Error('Give exactly one of stateKindUid and newStateKind');
    }
    const newKind = input.newStateKind;
    if (newKind && (!newKind.name || newKind.name.trim() === '')) {
      throw new Error('State kind name is required');
    }
    const supertypeUid = newKind?.supertypeUid ?? STATE.uid;
    if (newKind) {
      await this.assertSupertypeIn(STATE, supertypeUid);
    }
    const { active } = await this.qualifications();

    const steps: ScriptStep[] = [];
    if (newKind) {
      const kindArgs: Record<string, unknown> = { name: scriptLiteral(newKind.name), supertypeUid };
      if (newKind.description) kindArgs.description = scriptLiteral(newKind.description);
      steps.push({ let: 'kind', target: STATE.uid, method: 'createKind', args: kindArgs });
    }
    const goalArgs: Record<string, unknown> = { name: scriptLiteral(input.name), kindUid: newKind ? '$kind' : input.stateKindUid };
    if (input.description) goalArgs.description = scriptLiteral(input.description);
    steps.push(
      { let: 'goal', target: STATE.uid, method: 'createState', args: goalArgs },
      { let: 'intention', target: '$goal', method: 'addQualifiedAspect', args: { aspectKindUid: INTENTION, qualificationUid: active } }
    );

    const touched = [STATE.uid, newKind ? supertypeUid : (input.stateKindUid as Uid)];
    const subjectUid = input.subjectUid;
    let subjectError: string | undefined;
    let committed: CommittedStep[];
    if (subjectUid == null) {
      committed = await this.runScript(steps, touched);
    } else {
      const withSubject = [...steps, { target: '$goal', method: 'setIntendedSubject', args: { subjectUid } }];
      try {
        committed = await this.runScript(withSubject, [...touched, subjectUid]);
      } catch (error) {
        subjectError = this.subjectRefusal(error, subjectUid, withSubject.length - 1);
        if (subjectError === undefined) throw error;
        committed = await this.runScript(steps, touched);
      }
    }

    const step = (name: string) => committed.find((s) => s.let === name);
    const stateKindUid = newKind ? committedValueOf(step('kind'), 'newKind') : input.stateKindUid;
    const goalUid = committedValueOf(step('goal'), 'newEntity');
    const intentionUid = committedValueOf(step('intention'), 'aspect');
    if (stateKindUid == null || goalUid == null || intentionUid == null) {
      throw new Error('set: the commit answered no goal, state kind or intention UID');
    }

    const result: SetGoalResult = { goalUid, stateKindUid, intentionUid, subjectLinked: subjectUid != null && subjectError === undefined };
    if (subjectError !== undefined) result.subjectError = subjectError;
    return result;
  }

  /** Mark a goal fulfilled. See `reactivate` for what it answers and throws. */
  async fulfill(goalUid: Uid): Promise<GoalStatusChange> {
    return this.changeStatus(goalUid, 'fulfilled');
  }

  /** Mark a goal abandoned. See `reactivate` for what it answers and throws. */
  async abandon(goalUid: Uid): Promise<GoalStatusChange> {
    return this.changeStatus(goalUid, 'abandoned');
  }

  /**
   * Mark a goal active again. Like `fulfill` and `abandon`, it requalifies
   * the goal's intention from any status. When the goal already has it,
   * nothing is written and the answer says `changed: false`.
   *
   * @throws Error when `goalUid` has no intention (not a goal), or when
   *   `requalify` wrote nothing: it skips an invalid value without a word
   * @throws MethodInvokeError when the write is refused
   */
  async reactivate(goalUid: Uid): Promise<GoalStatusChange> {
    return this.changeStatus(goalUid, 'active');
  }

  /**
   * Read a goal: its name, description, state kind, intention, status and
   * the things it is about. `get(uid)` doesn't answer the status or the
   * subjects, so this reads them as well.
   *
   * @throws Error when `uid` has no intention (not a goal)
   */
  async getGoal(uid: Uid): Promise<Goal> {
    const intention = await this.intentionOf(uid);
    const [entity, subjects] = await Promise.all([
      this.sdk.get(uid),
      this.portal.invokeMethod(this.userToken, uid, 'getIntendedSubject', {}),
    ]);
    const listed = subjects.returnMap?.subjects;
    const scalar = (field: unknown) => (field as { value?: unknown } | undefined)?.value;

    return {
      uid,
      name: String(scalar(entity.name) ?? ''),
      description: String(scalar(entity.description) ?? ''),
      stateKindUid: entity._taxonomy?.[0],
      intentionUid: intention.intentionUid,
      status: intention.status,
      subjects: (Array.isArray(listed) ? (listed as ResolvedEntity[]) : []).map(refOf),
    };
  }

  /**
   * The goals about a thing (`subject > =intended being in state > goal`),
   * each with its status. Two GEL queries, however many goals there are.
   *
   * @throws Error when a query is refused (not an empty list)
   */
  async getGoalsAbout(subjectUid: Uid, options: GetGoalsAboutOptions = {}): Promise<GoalSummary[]> {
    const relation = await this.intendedBeingInState();
    const about = `${subjectUid} > =${relation} > ?1.goal`;
    const [intentions, values] = await Promise.all([
      this.query('getGoalsAbout', `${about}\n?2.intention > ${IS_CLASSIFIED_AS} > ${INTENTION}\n?1.goal > ${HAS_AS_ASPECT} > ?2.intention`, 500),
      this.query(
        'getGoalsAbout',
        `${about}\n?1.goal > ${HAS_AS_ASPECT} > ?2.intention\n?2.intention > ${IS_CLASSIFIED_AS} > ${INTENTION}\n?2.intention > ${IS_QUALIFIED_AS} > ?3.value`,
        500
      ),
    ]);

    const valueOf = new Map(values.map((f) => [f.lh_object_uid, f.rh_object_name]));
    const seen = new Set<Uid>();
    const goals: GoalSummary[] = [];
    for (const fact of byFactUid(intentions)) {
      const uid = fact.lh_object_uid;
      const intentionUid = fact.rh_object_uid;
      if (seen.has(uid) || !valueOf.has(intentionUid)) continue;
      seen.add(uid);
      goals.push({ uid, name: String(fact.lh_object_name ?? ''), intentionUid, status: statusOf(uid, valueOf.get(intentionUid)) });
    }
    return options.status ? goals.filter((g) => g.status === options.status) : goals;
  }

  private async changeStatus(goalUid: Uid, status: GoalStatus): Promise<GoalStatusChange> {
    const intention = await this.intentionOf(goalUid);
    if (intention.status === status) {
      return { goalUid, status, changed: false };
    }
    const qualificationUid = (await this.qualifications())[status];
    const result = await this.invokeWrite(intention.intentionUid, 'requalify', { qualificationUid }, [goalUid]);
    if (!result.createdFacts?.length) {
      throw new Error(`Goal ${goalUid} was not marked ${status}: requalify wrote nothing`);
    }
    return { goalUid, status, changed: true };
  }

  /** A goal's intention and its status: one GEL query answering the intention's 5020 fact. */
  private async intentionOf(goalUid: Uid): Promise<{ intentionUid: Uid; status: GoalStatus }> {
    const facts = await this.query(
      'goal',
      `?1.intention > ${IS_CLASSIFIED_AS} > ${INTENTION}\n${goalUid} > ${HAS_AS_ASPECT} > ?1.intention\n?1.intention > ${IS_QUALIFIED_AS} > ?2.value`,
      10
    );
    const fact = byFactUid(facts)[0];
    if (!fact) {
      throw new Error(`${goalUid} is not a goal: it has no intention (${INTENTION}) with a value`);
    }
    return { intentionUid: fact.lh_object_uid, status: statusOf(goalUid, fact.rh_object_name) };
  }

  /**
   * Why Submit or the subject step refused the subject, when nothing else
   * was refused: a dry run whose only validation errors are on the
   * subject's fact, or a failure of the subject step itself.
   */
  private subjectRefusal(error: unknown, subjectUid: Uid, subjectStep: number): string | undefined {
    if (!(error instanceof ScriptRefusedError)) return undefined;
    if (error.reason === 'dry-run') {
      return error.failedStep?.index === subjectStep ? error.failedStep.message : undefined;
    }
    const errors = error.validation?.validationErrors ?? [];
    if (error.reason !== 'invalid' || errors.length === 0) return undefined;
    if (!errors.every((e) => e.lh_object_uid === subjectUid)) return undefined;
    return errors.map((e) => e.message).join('; ');
  }

  /** The intention's values, by name: `? > 1726 > =790700`, the oldest of each name. */
  private qualifications(): Promise<Record<GoalStatus, Uid>> {
    this.qualificationsFound ??= (async () => {
      const facts = await this.query('goal statuses', `? > ${IS_QUALIFICATION_OF} > =${INTENTION}`, 100);
      const found: Partial<Record<GoalStatus, Uid>> = {};
      for (const fact of byFactUid(facts)) {
        const status = STATUSES.find((s) => s === fact.lh_object_name);
        if (status && found[status] == null) found[status] = fact.lh_object_uid;
      }
      const missing = STATUSES.filter((s) => found[s] == null);
      if (missing.length > 0) {
        throw new Error(`Goals need the intention (${INTENTION}) values active, fulfilled and abandoned; missing: ${missing.join(', ')}`);
      }
      return found as Record<GoalStatus, Uid>;
    })().catch((error) => {
      this.qualificationsFound = undefined;
      throw error;
    });
    return this.qualificationsFound;
  }

  /** The relation "intended being in state", by name under 4658, the oldest if several. */
  private intendedBeingInState(): Promise<Uid> {
    this.relationFound ??= (async () => {
      const facts = await this.query('goal relation', `? > ${IS_SPECIALIZATION_OF} > ${BINARY_RELATION_BETWEEN_INDIVIDUALS}`, 50, INTENDED_BEING_IN_STATE);
      const fact = byFactUid(facts).find((f) => f.lh_object_name === INTENDED_BEING_IN_STATE);
      if (!fact) {
        throw new Error(`Goals need the relation '${INTENDED_BEING_IN_STATE}' under ${BINARY_RELATION_BETWEEN_INDIVIDUALS}; none found`);
      }
      return fact.lh_object_uid;
    })().catch((error) => {
      this.relationFound = undefined;
      throw error;
    });
    return this.relationFound;
  }

  /** One page of a GEL query's facts, optionally filtered by left-hand name. */
  private async query(label: string, query: string, pageSize: number, lhName?: string): Promise<Fact[]> {
    const response = await this.portal.queryExecute(this.userToken, query, {
      page: 1,
      pageSize,
      ...(lhName ? { filterOptions: { search: { field: 'lh_object_name', term: lhName, mode: 'contains' as const } } } : {}),
    });
    if (!response.success) {
      throw new Error(`${label}: ${response.error ?? 'the query was refused'}`);
    }
    return response.data?.facts ?? [];
  }
}
