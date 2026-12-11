/**
 * Goals (#204)
 *
 * A goal is a wanted state: a state of a state kind that nothing is in (no
 * 5448), made by `createState` (systema-relica#1363). It has an intention
 * aspect (790700) qualified active, fulfilled or abandoned, and optionally
 * the things it is about, `subject > intended being in state > goal`
 * (systema-relica#1016).
 */

import type { CreateKindInput } from './kinds';
import type { Uid } from './uid';

/** INTENTION (790700): the aspect kind whose value is a goal's status. */
export const INTENTION = '790700' as const;

/** A goal's status: the value of its intention. */
export type GoalStatus = 'active' | 'fulfilled' | 'abandoned';

/** What `goals.set` writes. Give exactly one of `stateKindUid` and `newStateKind`. */
export interface SetGoalInput {
  /** The goal's name, e.g. 'Be debt-free'. */
  name: string;
  description?: string;
  /** The state kind the goal is a state of. */
  stateKindUid?: Uid;
  /** A new state kind for it, under `supertypeUid` (default state 790123). */
  newStateKind?: CreateKindInput;
  /** The thing the goal is about, the one intended to be in the state. */
  subjectUid?: Uid;
}

/** What `goals.set` answers. */
export interface SetGoalResult {
  goalUid: Uid;
  stateKindUid: Uid;
  intentionUid: Uid;
  /**
   * Whether the subject was linked. False when no subject was given, or when
   * it was refused: the goal is made without it, and `subjectError` says why.
   */
  subjectLinked: boolean;
  subjectError?: string;
}

/** A thing a goal refers to, by UID and name. */
export interface GoalRef {
  uid: Uid;
  name: string;
}

/** A goal as `goals.getGoal` answers it. */
export interface Goal {
  uid: Uid;
  name: string;
  /** Empty when it has none. */
  description: string;
  stateKindUid: Uid;
  intentionUid: Uid;
  status: GoalStatus;
  /** The things it is about. */
  subjects: GoalRef[];
}

/** A goal about a thing, as `goals.getGoalsAbout` answers it. */
export interface GoalSummary {
  uid: Uid;
  name: string;
  intentionUid: Uid;
  status: GoalStatus;
}

export interface GetGoalsAboutOptions {
  /** Only the goals with this status. */
  status?: GoalStatus;
}

/** What `goals.fulfill`, `abandon` and `reactivate` answer. */
export interface GoalStatusChange {
  goalUid: Uid;
  status: GoalStatus;
  /** False when the goal already had that status: nothing was written. */
  changed: boolean;
}
