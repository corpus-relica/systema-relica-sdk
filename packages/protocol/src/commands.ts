/**
 * Entity Commands
 *
 * Commands represent requests to modify entities.
 * Frontend sends commands, backend executes them.
 *
 * Each command type has an entry in `CommandArgs` (what it takes) and in
 * `CommandResultData` (what it answers). The backend's handlers and the
 * frontend's `executeCommand` are typed against both maps (#193).
 */

import { RemoveResult } from './methods';
import type { Uid } from './uid';

/**
 * Entity command types
 *
 * Every type here has a handler in the backend's `execute()`. Reads are
 * backend methods, not commands; to relate, reclassify or qualify, use the
 * backend's `sdk.facts`, `sdk.definitions` and `sdk.aspects` (4.0.0, #185).
 */
export enum EntityCommandType {
  // Universal (ANYTHING)
  SET_NAME = 'entity.setName',

  // Physical Object
  SET_LOCATION = 'physicalObject.setLocation',
  ADD_PART = 'physicalObject.addPart',
  /** Sent to the whole, args `{ partUid }` (as ADD_PART). Answers `{ removed }`. */
  REMOVE_PART = 'physicalObject.removePart',
  ADD_ASPECT = 'physicalObject.addAspect',
  /** Sent to the owner, args `{ aspectUid }`. Answers `{ removed }`. */
  REMOVE_ASPECT = 'physicalObject.removeAspect',
  /** Sent to a connection assembly (340022), args `{ targetUid }`: only assemblies connect. */
  CONNECT = 'physicalObject.connect',
  /** args `{ targetUid }`: the other end, either direction. Answers `{ removed }`. */
  DISCONNECT = 'physicalObject.disconnect',
  PUT_IN = 'physicalObject.putIn',
  /** args `{ itemUid, containerUid }` (as PUT_IN), from either end. Answers `{ removed }`. */
  TAKE_OUT = 'physicalObject.takeOut',
  UNLOCATE = 'physicalObject.unlocate',
  REMOVE_FROM_LOCATION = 'physicalObject.removeFromLocation',

  // Occurrence
  ADD_PARTICIPANT = 'occurrence.addParticipant',
  REMOVE_PARTICIPANT = 'occurrence.removeParticipant',
  UPDATE_INFORMATION = 'occurrence.updateInformation',

  // Atomic occurrence writes (archivist #701)
  CREATE_OCCURRENCE = 'occurrence.create',
  SET_OCCURRENCE_PERIOD = 'occurrence.setOccurrencePeriod',
  SET_OCCURRENCE_POINT = 'occurrence.setOccurrencePoint',

  // Dual-perspective involvement (archivist #702)
  ADD_INVOLVEMENT = 'occurrence.addInvolvement',
  REMOVE_INVOLVEMENT = 'occurrence.removeInvolvement',

  // State management
  CREATE_STATE = 'entity.createState',
  ADD_ASPECT_TO_ENTITY = 'entity.addAspectToEntity',
  SUCCEED_STATE = 'state.succeedWith',
  STATE_ADD_ASPECT_KIND = 'state.addAspectKind',
  /** Sent to the state, args `{ aspectUid }`. Answers `{ removed }`. */
  STATE_REMOVE_ASPECT = 'state.removeAspect',

  // State lifecycle (archivist #704)
  ENTER_STATE = 'physicalObject.enterState',
  TRANSITION_STATE = 'state.transitionState',
  EXIT_STATE = 'state.exitState',
  SET_OCCURRENCE_BEGIN = 'occurrence.setBegin',
  SET_OCCURRENCE_END = 'occurrence.setEnd',

}

// =====================================================
// ARGS
// =====================================================

/**
 * The value of a new aspect: a quantity (`value` with a `unit` UID or
 * `unitName`) or a quality (`qualification`).
 */
export interface AspectValueData {
  value?: any;
  unit?: Uid;
  unitName?: string;
  qualification?: Uid;
}

/**
 * What each command takes, besides the `entityUid` it's sent to.
 */
export interface CommandArgs {
  [EntityCommandType.SET_NAME]: { name: string };

  /** Replaces the object's locations with this one. */
  [EntityCommandType.SET_LOCATION]: { locationUid: Uid };
  [EntityCommandType.ADD_PART]: { partUid: Uid };
  /** Sent to the whole. */
  [EntityCommandType.REMOVE_PART]: { partUid: Uid };
  [EntityCommandType.ADD_ASPECT]: { aspectKindUid: Uid; data: AspectValueData };
  /** Sent to the owner. */
  [EntityCommandType.REMOVE_ASPECT]: { aspectUid: Uid };
  /** Sent to a connection assembly (340022): only assemblies connect. */
  [EntityCommandType.CONNECT]: { targetUid: Uid };
  /** The other end, either direction. */
  [EntityCommandType.DISCONNECT]: { targetUid: Uid };
  [EntityCommandType.PUT_IN]: { itemUid: Uid; containerUid: Uid };
  /** From either end. */
  [EntityCommandType.TAKE_OUT]: { itemUid: Uid; containerUid: Uid };
  /** Removes every location of the object. */
  [EntityCommandType.UNLOCATE]: Record<string, never>;
  [EntityCommandType.REMOVE_FROM_LOCATION]: { locationUid: Uid };

  [EntityCommandType.ADD_PARTICIPANT]: { participantUid: Uid };
  [EntityCommandType.REMOVE_PARTICIPANT]: { participantUid: Uid };
  [EntityCommandType.UPDATE_INFORMATION]: { note: string };

  /** `entityUid` is not used. `kindUid` defaults to occurrence (193671). */
  [EntityCommandType.CREATE_OCCURRENCE]: { name: string; kindUid?: Uid };
  [EntityCommandType.SET_OCCURRENCE_PERIOD]: { beginMs: number; endMs: number };
  [EntityCommandType.SET_OCCURRENCE_POINT]: { atMs: number };

  [EntityCommandType.ADD_INVOLVEMENT]: { objectUid: Uid; involvementRelUid: Uid };
  [EntityCommandType.REMOVE_INVOLVEMENT]: { objectUid: Uid; involvementRelUid: Uid };

  [EntityCommandType.CREATE_STATE]: Record<string, never>;
  [EntityCommandType.ADD_ASPECT_TO_ENTITY]: { aspectUid: Uid };
  /** Sent to the old state. */
  [EntityCommandType.SUCCEED_STATE]: { newStateUid: Uid };
  [EntityCommandType.STATE_ADD_ASPECT_KIND]: { aspectKindUid: Uid; data: AspectValueData };
  /** Sent to the state. */
  [EntityCommandType.STATE_REMOVE_ASPECT]: { aspectUid: Uid };

  /** Without `beginAtMs`, the state begins now. */
  [EntityCommandType.ENTER_STATE]: { stateKindUid: Uid; beginAtMs?: number };
  /** Sent to the state being left. */
  [EntityCommandType.TRANSITION_STATE]: { toStateUid: Uid; viaOccurrenceUid: Uid; atMs?: number };
  [EntityCommandType.EXIT_STATE]: { atMs?: number; viaOccurrenceUid?: Uid };
  [EntityCommandType.SET_OCCURRENCE_BEGIN]: { atMs: number };
  [EntityCommandType.SET_OCCURRENCE_END]: { atMs: number };
}

// =====================================================
// RESULTS
// =====================================================

/** The fact a relate wrote. */
export interface FactUidResult {
  /** The fact written, or null when the method answered none. */
  factUid: Uid | null;
}

/** The facts a write made. */
export interface FactUidsResult {
  factUids: Uid[];
}

/** A new aspect and its 1727 fact. */
export interface CreatedAspectResult {
  aspectUid: Uid;
  /** The possession fact (1727), or null when the method answered none. */
  factUid: Uid | null;
}

export interface CreatedStateResult {
  stateUid: Uid;
}

export interface EnteredStateResult {
  stateUid: Uid;
  factUids: Uid[];
}

export interface TransitionedStateResult {
  toStateUid: Uid;
  factUids: Uid[];
}

export interface CreatedOccurrenceResult {
  occurrenceUid: Uid;
}

/**
 * What each command answers as `CommandResult.data`. One rule:
 * - a create answers the new UID, named;
 * - a relate answers the facts it wrote;
 * - a remove answers `{ removed }`, empty when nothing matched;
 * - anything else answers no data (`void`).
 */
export interface CommandResultData {
  [EntityCommandType.SET_NAME]: void;

  [EntityCommandType.SET_LOCATION]: FactUidResult;
  [EntityCommandType.ADD_PART]: FactUidResult;
  [EntityCommandType.REMOVE_PART]: RemoveResult;
  [EntityCommandType.ADD_ASPECT]: CreatedAspectResult;
  [EntityCommandType.REMOVE_ASPECT]: RemoveResult;
  [EntityCommandType.CONNECT]: FactUidResult;
  [EntityCommandType.DISCONNECT]: RemoveResult;
  [EntityCommandType.PUT_IN]: FactUidResult;
  [EntityCommandType.TAKE_OUT]: RemoveResult;
  [EntityCommandType.UNLOCATE]: RemoveResult;
  [EntityCommandType.REMOVE_FROM_LOCATION]: RemoveResult;

  [EntityCommandType.ADD_PARTICIPANT]: FactUidsResult;
  [EntityCommandType.REMOVE_PARTICIPANT]: RemoveResult;
  [EntityCommandType.UPDATE_INFORMATION]: void;

  [EntityCommandType.CREATE_OCCURRENCE]: CreatedOccurrenceResult;
  [EntityCommandType.SET_OCCURRENCE_PERIOD]: FactUidsResult;
  [EntityCommandType.SET_OCCURRENCE_POINT]: FactUidsResult;

  [EntityCommandType.ADD_INVOLVEMENT]: FactUidsResult;
  [EntityCommandType.REMOVE_INVOLVEMENT]: RemoveResult;

  [EntityCommandType.CREATE_STATE]: CreatedStateResult;
  [EntityCommandType.ADD_ASPECT_TO_ENTITY]: FactUidResult;
  [EntityCommandType.SUCCEED_STATE]: FactUidResult;
  [EntityCommandType.STATE_ADD_ASPECT_KIND]: CreatedAspectResult;
  [EntityCommandType.STATE_REMOVE_ASPECT]: RemoveResult;

  [EntityCommandType.ENTER_STATE]: EnteredStateResult;
  [EntityCommandType.TRANSITION_STATE]: TransitionedStateResult;
  [EntityCommandType.EXIT_STATE]: FactUidsResult;
  [EntityCommandType.SET_OCCURRENCE_BEGIN]: FactUidsResult;
  [EntityCommandType.SET_OCCURRENCE_END]: FactUidsResult;
}

// =====================================================
// COMMAND AND RESULT
// =====================================================

/**
 * Entity command
 *
 * `EntityCommand<EntityCommandType.REMOVE_PART>` is one command, with its
 * args. A bare `EntityCommand` is the union of every command, so a
 * `switch (command.type)` narrows `args`.
 */
export type EntityCommand<T extends EntityCommandType = EntityCommandType> =
  T extends EntityCommandType
    ? {
        type: T;
        entityUid: Uid;
        args: CommandArgs[T];
        metadata?: CommandMetadata;
      }
    : never;

/**
 * Command metadata
 */
export interface CommandMetadata {
  userId?: number;
  timestamp?: number;
  correlationId?: string;
  optimistic?: boolean;
}

/**
 * Command result
 *
 * `data` is what the command answers (`CommandResultData`); absent when the
 * command fails or answers nothing.
 */
export interface CommandResult<T extends EntityCommandType = EntityCommandType> {
  success: boolean;
  data?: CommandResultData[T];
  error?: string;
  correlationId?: string;
}
