/**
 * Entity Commands
 *
 * Commands represent requests to modify entities.
 * Frontend sends commands, backend executes them.
 */

/**
 * Entity command types
 *
 * Every type here has a translator in the backend's `execute()`. Reads are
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
  /** @deprecated Alias for SET_OCCURRENCE_PERIOD (backend routes it there). Prefer SET_OCCURRENCE_PERIOD. */
  SET_PERIOD = 'occurrence.setPeriod',
  /** @deprecated Alias for SET_OCCURRENCE_POINT (backend routes it there). Prefer SET_OCCURRENCE_POINT. */
  SET_POINT_IN_TIME = 'occurrence.setPointInTime',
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

/**
 * Entity command
 */
export interface EntityCommand {
  type: EntityCommandType;
  entityUid: number;
  args: Record<string, any>;
  metadata?: CommandMetadata;
}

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
 */
export interface CommandResult {
  success: boolean;
  data?: any;
  error?: string;
  correlationId?: string;
}
