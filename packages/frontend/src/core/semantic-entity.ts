/**
 * SemanticEntity - Rich Domain Object
 *
 * Provides entity methods that execute commands via backend SDK.
 * Methods are resolved dynamically based on taxonomy.
 */

import {
  EntityData,
  EntityCommand,
  EntityCommandType,
  QuintessentialTypes,
  RelationDirection,
} from '@corpus-relica/sdk-protocol';
import type { RelicaFrontendSDK } from './frontend-sdk.js';

/**
 * Behavior registry for frontend
 *
 * Unlike old SDK, these methods send commands to backend instead of
 * calling Portal directly.
 */
/**
 * Helper to extract value from Pull V2 structure {_factUid, value}
 */
function extractPullValue(data: any): any {
  if (data && typeof data === 'object' && 'value' in data && '_factUid' in data) {
    return data.value;
  }
  return data;
}

const BehaviorRegistry: Record<number, Record<string, Function>> = {
  /**
   * ANYTHING - Universal methods
   */
  [QuintessentialTypes.ANYTHING]: {
    async setName(this: SemanticEntity, name: string) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_NAME,
        entityUid: this.getUid(),
        args: { name }
      };

      await this._sdk.executeCommand(command);
    },

    async classify(this: SemanticEntity, kindUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.CLASSIFY,
        entityUid: this.getUid(),
        args: { kindUid }
      };

      await this._sdk.executeCommand(command);
    }
  },

  /**
   * OCCURRENCE - Event methods
   */
  [QuintessentialTypes.OCCURRENCE]: {
    async addParticipant(this: SemanticEntity, participantUid: number, roleUid?: number) {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_PARTICIPANT,
        entityUid: this.getUid(),
        args: { participantUid, roleUid }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Remove a participant from this occurrence.
     *
     * **BREAKING (3.5.0):** signature changed from `(factUid)` to
     * `(participantUid)` to match archivist #702 query-based removal. Pass
     * the participant entity UID, not the participation fact UID.
     */
    async removeParticipant(this: SemanticEntity, participantUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.REMOVE_PARTICIPANT,
        entityUid: this.getUid(),
        args: { participantUid }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Set the period anchor of this occurrence.
     *
     * @deprecated Prefer `SET_OCCURRENCE_PERIOD` / backend
     *   `sdk.occurrences.setOccurrencePeriod(uid, beginMs, endMs)`. This
     *   sends the deprecated `SET_PERIOD` alias which the backend routes
     *   to the new primitive.
     */
    async setPeriod(this: SemanticEntity, startMs: number, endMs: number) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_PERIOD,
        entityUid: this.getUid(),
        args: { startMs, endMs }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Set the point-in-time anchor of this occurrence.
     *
     * @deprecated Prefer `SET_OCCURRENCE_POINT` / backend
     *   `sdk.occurrences.setOccurrencePoint(uid, atMs)`. This sends the
     *   deprecated `SET_POINT_IN_TIME` alias which the backend routes to
     *   the new primitive (4800 direct-point shape, not 7-fact degenerate
     *   period).
     */
    async setPointInTime(this: SemanticEntity, timeMs: number) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_POINT_IN_TIME,
        entityUid: this.getUid(),
        args: { timeMs }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Get participants involved in this occurrence
     * Returns array of participant objects with uid and name
     */
    getParticipants(this: SemanticEntity) {
      const data = this.getPullData() as any;
      return data.participants || [];
    },

    /**
     * Get temporal location data
     *
     * Reads from local pull data (`period` or `location_in_time`). Does not
     * trigger a network call. For a fresh runtime read, use the backend
     * `sdk.occurrences.getPeriod(uid)` (4872 multi-hop) or
     * `sdk.occurrences.getPoint(uid)` (4800 direct-point) — they discriminate
     * between the period-anchored and point-anchored shapes.
     */
    getLocationInTime(this: SemanticEntity) {
      const data = this.getPullData() as any;
      return data.period || data.location_in_time || null;
    },

    /**
     * Get start time value
     * Works for both periods and point-in-time
     */
    getStartTime(this: SemanticEntity): string | null {
      const data = this.getPullData() as any;

      // Try both field names: period and location_in_time
      const locInTime = data.period || data.location_in_time;

      if (!locInTime) return data.time || null;

      // Period with start_point
      if (locInTime.start_point) {
        // Extract value - it's nested as {_factUid, value: {_factUid, value: "timestamp"}}
        const startPoint = locInTime.start_point;
        if (startPoint.value) {
          const extracted = extractPullValue(startPoint.value);
          return extracted || startPoint.formatted_value || null;
        }
        if (startPoint.formatted_value) {
          return extractPullValue(startPoint.formatted_value) || null;
        }
      }

      // Point-in-time
      if (locInTime.type === 'point-in-time' && locInTime.formatted_value) {
        return extractPullValue(locInTime.formatted_value);
      }

      // Legacy time field
      return data.time || null;
    },

    /**
     * Get end time value (for periods)
     */
    getEndTime(this: SemanticEntity): string | null {
      const data = this.getPullData() as any;

      // Try both field names: period and location_in_time
      const locInTime = data.period || data.location_in_time;

      if (!locInTime?.end_point) return null;

      // Extract value - it's nested as {_factUid, value: {_factUid, value: "timestamp"}}
      const endPoint = locInTime.end_point;
      if (endPoint.value) {
        const extracted = extractPullValue(endPoint.value);
        return extracted || endPoint.formatted_value || null;
      }
      if (endPoint.formatted_value) {
        return extractPullValue(endPoint.formatted_value) || null;
      }

      return null;
    },

    /**
     * Check if this is a period (has start and end) vs point-in-time
     */
    isPeriod(this: SemanticEntity): boolean {
      const data = this.getPullData() as any;
      const locInTime = data.period || data.location_in_time;
      return !!(locInTime?.start_point && locInTime?.end_point);
    },

    /**
     * Get information aspects (notes, descriptions)
     */
    getInformation(this: SemanticEntity) {
      const data = this.getPullData() as any;
      return data.information || data.information_aspects || [];
    },

    /**
     * Get first note/description text
     */
    getNote(this: SemanticEntity): string | null {
      const data = this.getPullData() as any;
      const info = data.information || data.information_aspects || [];

      if (!info || info.length === 0) return null;

      const first = info[0];

      // Try definition.value first
      if (first.definition?.value) {
        return extractPullValue(first.definition.value);
      }

      // Try content - it may be nested as {_factUid, value}
      if (first.content) {
        return extractPullValue(first.content);
      }

      return null;
    },

    /**
     * Update information/note
     * Updates the first information aspect's definition
     */
    async updateInformation(this: SemanticEntity, note: string) {
      const command: EntityCommand = {
        type: EntityCommandType.UPDATE_INFORMATION,
        entityUid: this.getUid(),
        args: { note }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Set the begin time of this occurrence
     *
     * Creates or updates the HAS_AS_START_POINT anchor via archivist's
     * `setOccurrenceBegin` method (dual-mounted on Occurrence and State).
     *
     * @param atMs - Epoch milliseconds marking the begin point
     */
    async setBegin(this: SemanticEntity, atMs: number): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.SET_OCCURRENCE_BEGIN,
        entityUid: this.getUid(),
        args: { atMs },
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Set the end time of this occurrence
     *
     * Creates or updates the HAS_AS_END_POINT anchor via archivist's
     * `setOccurrenceEnd` method (dual-mounted on Occurrence and State).
     *
     * @param atMs - Epoch milliseconds marking the end point
     */
    async setEnd(this: SemanticEntity, atMs: number): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.SET_OCCURRENCE_END,
        entityUid: this.getUid(),
        args: { atMs },
      };

      await this._sdk.executeCommand(command);
    }
  },

  /**
   * PHYSICAL_OBJECT - Physical entity methods
   */
  [QuintessentialTypes.PHYSICAL_OBJECT]: {
    /**
     * Get location(s) where this entity is located or things located in this entity
     *
     * Supports bidirectional location traversal:
     * - 'outbound' (default): Where is this entity located?
     * - 'inbound': What things are located IN this entity?
     * - 'both': All location relationships (merged and deduplicated)
     *
     * @param direction - Direction to traverse location relationships
     * @returns Array of entities (location or located things)
     *
     * @example
     * // Get where this entity is located (default)
     * const locations = entity.getLocation();
     *
     * // Get things located in this entity
     * const located = entity.getLocation('inbound');
     *
     * // Get all location relationships
     * const allLocations = entity.getLocation('both');
     */
    getLocation(this: SemanticEntity, direction: RelationDirection = 'outbound') {
      const data = this.getPullData() as any;

      if (direction === 'outbound') {
        return data.location || [];
      } else if (direction === 'inbound') {
        return data.located || [];
      } else if (direction === 'both') {
        const outbound = data.location || [];
        const inbound = data.located || [];

        // Merge and deduplicate by _uid
        const seenUids = new Set<number>();
        return [...outbound, ...inbound].filter((loc: any) => {
          const locUid = loc._uid;
          if (seenUids.has(locUid)) {
            return false;
          }
          seenUids.add(locUid);
          return true;
        });
      }

      return [];
    },

    async setLocation(this: SemanticEntity, locationUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_LOCATION,
        entityUid: this.getUid(),
        args: { locationUid }
      };

      // setLocation replaces existing locations, not adds to them
      const rollback = this._optimisticallyReplaceArray('locations', locationUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticReplace('locations', locationUid);
      } catch (error) {
        rollback();
        throw error;
      }
    },

    async addPart(this: SemanticEntity, partUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_PART,
        entityUid: this.getUid(),
        args: { partUid }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Remove a part from this whole (1190, exactly)
     *
     * @param partUid - UID of the part that is no longer part of this whole
     */
    async removePart(this: SemanticEntity, partUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.REMOVE_PART,
        entityUid: this.getUid(),
        args: { partUid }
      };

      const rollback = this._optimisticallyRemoveFromArray('parts', partUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('parts');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    /**
     * Connect this connection assembly to a physical object (1487)
     *
     * Only connection assemblies (340022) can connect: the platform refuses
     * `connect` on any other physical object (systema-relica#1302). Two
     * objects are connected through an assembly that connects to each.
     *
     * @param targetUid - UID of the physical object this assembly connects to
     */
    async connect(this: SemanticEntity, targetUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.CONNECT,
        entityUid: this.getUid(),
        args: { targetUid }
      };

      const rollback = this._optimisticallyAddToArray('connections', targetUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticAdd('connections', targetUid);
      } catch (error) {
        rollback();
        throw error;
      }
    },

    /**
     * Get connections for this physical object
     *
     * Retrieves connected entities with support for directional traversal.
     * Accesses local entity data fields populated by backend SDK.
     *
     * Only a connection assembly has outbound connections: what it connects.
     * Any other physical object's connections are inbound: the assemblies
     * connected to it (backend: `physicalObjectOps.getConnected` /
     * `getConnections`).
     *
     * @param direction - Direction of relation traversal (default: 'outbound')
     *   - 'outbound': What this assembly connects (uses 'connections' field)
     *   - 'inbound': Assemblies connected to this object (uses 'connected' field)
     *   - 'both': All connections in both directions (merged and deduplicated)
     * @returns Array of connected SemanticEntity instances
     *
     * @example
     * // Get outbound connections (default)
     * const connections = entity.getConnections();
     *
     * // Get inbound connections
     * const inbound = entity.getConnections('inbound');
     *
     * // Get all connections (both directions)
     * const allConnections = entity.getConnections('both');
     */
    getConnections(this: SemanticEntity, direction: RelationDirection = 'outbound') {
      const data = this.getPullData() as any;

      if (direction === 'outbound') {
        return data.connections || [];
      } else if (direction === 'inbound') {
        return data.connected || [];
      } else if (direction === 'both') {
        const outbound = data.connections || [];
        const inbound = data.connected || [];

        // Merge and deduplicate by _uid
        const seenUids = new Set<number>();
        return [...outbound, ...inbound].filter((conn: any) => {
          const connUid = conn._uid;
          if (seenUids.has(connUid)) {
            return false;
          }
          seenUids.add(connUid);
          return true;
        });
      }

      return [];
    },

    /**
     * Disconnect this physical object from another (1487, either direction)
     *
     * Optimistically drops `targetUid` from both `connections` and
     * `connected`, rolling back if the backend fails.
     *
     * @param targetUid - UID of the thing at the other end of the connection
     */
    async disconnect(this: SemanticEntity, targetUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.DISCONNECT,
        entityUid: this.getUid(),
        args: { targetUid }
      };

      const rollbackOutbound = this._optimisticallyRemoveFromArray('connections', targetUid);
      const rollbackInbound = this._optimisticallyRemoveFromArray('connected', targetUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('connections');
        this._confirmOptimisticRemove('connected');
      } catch (error) {
        rollbackInbound();
        rollbackOutbound();
        throw error;
      }
    },

    /**
     * Get items contained inside this container
     * Returns empty array if container is empty
     */
    getContained(this: SemanticEntity): SemanticEntity[] {
      const data = this.getPullData() as any;
      return data.contained || [];
    },

    /**
     * Get containers holding this item
     * Returns empty array if not contained in anything
     */
    getContainers(this: SemanticEntity): SemanticEntity[] {
      const data = this.getPullData() as any;
      return data.containers || [];
    },

    /**
     * Get parts that make up this whole
     * Returns empty array if this entity has no parts
     */
    getParts(this: SemanticEntity): SemanticEntity[] {
      const data = this.getPullData() as any;
      return data.parts || [];
    },

    /**
     * Get the whole entity that this is a part of
     * Returns null if this entity is not part of anything
     */
    getWhole(this: SemanticEntity): SemanticEntity | null {
      const data = this.getPullData() as any;
      return data.whole || null;
    },

    /**
     * Get aspects/properties of this entity
     * Each aspect includes: { uid, aspectKind, value, uom? }
     * Returns empty array if no aspects
     */
    getAspects(this: SemanticEntity): any[] {
      const data = this.getPullData() as any;
      return data.aspects || [];
    },

    /**
     * Get state snapshots for this entity
     *
     * Reads from local `data.states` populated by pull. Does not trigger a
     * network call — use the backend `sdk.physicalObjectOps.getStates(uid)`
     * (#161) for a fresh runtime read.
     */
    getStates(this: SemanticEntity): any[] {
      const data = this.getPullData() as any;
      return data.states || [];
    },

    async putIn(this: SemanticEntity, itemUid: number) {
      const containerUid = this.getUid();
      const command: EntityCommand = {
        type: EntityCommandType.PUT_IN,
        entityUid: containerUid,
        args: { itemUid, containerUid }
      };

      const rollback = this._optimisticallyAddToArray('contained', itemUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticAdd('contained', itemUid);
      } catch (error) {
        rollback();
        throw error;
      }
    },

    /**
     * Take an item out of this container (4692, exactly)
     *
     * @param itemUid - UID of the item taken out
     */
    async takeOut(this: SemanticEntity, itemUid: number) {
      const containerUid = this.getUid();
      const command: EntityCommand = {
        type: EntityCommandType.TAKE_OUT,
        entityUid: containerUid,
        args: { itemUid, containerUid }
      };

      const rollback = this._optimisticallyRemoveFromArray('contained', itemUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('contained');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    async putInto(this: SemanticEntity, containerUid: number) {
      const itemUid = this.getUid();
      const command: EntityCommand = {
        type: EntityCommandType.PUT_IN,
        entityUid: itemUid,
        args: { itemUid, containerUid }
      };

      const rollback = this._optimisticallyAddToArray('containers', containerUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticAdd('containers', containerUid);
      } catch (error) {
        rollback();
        throw error;
      }
    },

    /**
     * Take this item out of a container (4692, exactly)
     *
     * @param containerUid - UID of the container it is taken out of
     */
    async removeFrom(this: SemanticEntity, containerUid: number) {
      const itemUid = this.getUid();
      const command: EntityCommand = {
        type: EntityCommandType.TAKE_OUT,
        entityUid: itemUid,
        args: { itemUid, containerUid }
      };

      const rollback = this._optimisticallyRemoveFromArray('containers', containerUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('containers');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    async unlocate(this: SemanticEntity) {
      const command: EntityCommand = {
        type: EntityCommandType.UNLOCATE,
        entityUid: this.getUid(),
        args: {}
      };

      const rollback = this._optimisticallyClearArray('locations');

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticClear('locations');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    async removeFromLocation(this: SemanticEntity, locationUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.REMOVE_FROM_LOCATION,
        entityUid: this.getUid(),
        args: { locationUid }
      };

      const rollback = this._optimisticallyRemoveFromArray('locations', locationUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('locations');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    async addAspect(
      this: SemanticEntity,
      aspectKindUid: number,
      data: {
        value?: any;
        unit?: number;
        unitName?: string;
        qualification?: number;
      }
    ) {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_ASPECT,
        entityUid: this.getUid(),
        args: { aspectKindUid, data }
      };

      await this._sdk.executeCommand(command);
    },

    async removeAspect(this: SemanticEntity, factUid: number, aspectUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.REMOVE_ASPECT,
        entityUid: this.getUid(),
        args: { factUid, aspectUid }
      };

      const rollback = this._optimisticallyRemoveFromArrayByFactUid('aspects', factUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('aspects');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    /**
     * Create new state and associate to this entity
     * Composite operation: creates state + associates via relation
     *
     * @returns UID of newly created state
     */
    async createState(this: SemanticEntity): Promise<number> {
      const command: EntityCommand = {
        type: EntityCommandType.CREATE_STATE,
        entityUid: this.getUid(),
        args: {}
      };

      // Optimistic update
      const tempStateUid = this._sdk.generateTempUid();
      this._optimisticallyAddState(tempStateUid);

      try {
        const result = await this._sdk.executeCommand(command);
        this._confirmOptimisticState(tempStateUid, result.stateUid);
        return result.stateUid;
      } catch (error) {
        this._rollbackState(tempStateUid);
        throw error;
      }
    },

    /**
     * Enter a new state of a given kind on this physical object
     *
     * Creates a State entity classified by `stateKindUid` and relates this
     * object to it via IS_IN_STATE. When `beginAtMs` is provided, the backend
     * routes to `enterStateAt` and anchors the begin point via
     * OCCURRENCE_DURING_PERIOD / HAS_AS_START_POINT.
     *
     * Optimistically adds the new state to `data.states` before the backend
     * confirms — consumers can see the state via `getStates()` immediately.
     *
     * @param stateKindUid - UID of the state kind (e.g., "running" state kind)
     * @param options - Optional begin-time configuration
     * @param options.beginAtMs - Epoch milliseconds marking the begin
     * @returns UID of the newly created state
     */
    async enterState(
      this: SemanticEntity,
      stateKindUid: number,
      options?: { beginAtMs?: number }
    ): Promise<number> {
      const command: EntityCommand = {
        type: EntityCommandType.ENTER_STATE,
        entityUid: this.getUid(),
        args: {
          stateKindUid,
          beginAtMs: options?.beginAtMs,
        },
      };

      const tempStateUid = this._sdk.generateTempUid();
      this._optimisticallyAddState(tempStateUid);

      try {
        const result = await this._sdk.executeCommand(command);
        this._confirmOptimisticState(tempStateUid, result.stateUid);
        return result.stateUid;
      } catch (error) {
        this._rollbackState(tempStateUid);
        throw error;
      }
    }
  },

  /**
   * STATE - State entity methods
   */
  [QuintessentialTypes.STATE]: {
    /**
     * Add aspect to this state
     * Creates 1727 (has as aspect) relation
     *
     * @param aspectUid - UID of aspect to add
     */
    async addAspect(this: SemanticEntity, aspectUid: number): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_ASPECT_TO_ENTITY,
        entityUid: this.getUid(),
        args: { aspectUid }
      };

      await this._sdk.executeCommand(command);

      // Note: In production, aspects would be updated via WebSocket events
      // In tests, caller can manually refresh if needed
    },

    /**
     * Mark this state as succeeded by another state
     * Creates 1199 (is changed into) relation
     *
     * @param newStateUid - UID of successor state
     */
    async succeedWith(this: SemanticEntity, newStateUid: number): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.SUCCEED_STATE,
        entityUid: this.getUid(),
        args: { newStateUid }
      };

      // Optimistic update
      this._optimisticallySetSuccessor(newStateUid);

      try {
        await this._sdk.executeCommand(command);
      } catch (error) {
        this._rollbackSuccessor();
        throw error;
      }
    },

    /**
     * Add a new aspect to this state
     *
     * Creates a new aspect entity (qualified or quantified) and relates it
     * to this state via HAS_AS_ASPECT. Delegates to the archivist
     * `addQualifiedAspect` / `addQuantitativeAspect` method dual-registered
     * on State in corpus-relica/systema-relica#698.
     *
     * Distinct from the legacy `addAspect(aspectUid)` behavior above, which
     * relates an *existing* aspect entity. `addAspectKind` creates-and-relates
     * in one archivist method call.
     *
     * @param aspectKindUid - UID of the aspect kind (e.g., sootiness)
     * @param data - Aspect data (value + unit, OR qualification)
     */
    async addAspectKind(
      this: SemanticEntity,
      aspectKindUid: number,
      data: {
        value?: any;
        unit?: number;
        unitName?: string;
        qualification?: number;
      }
    ): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.STATE_ADD_ASPECT_KIND,
        entityUid: this.getUid(),
        args: { aspectKindUid, data }
      };

      await this._sdk.executeCommand(command);
    },

    /**
     * Remove an aspect from this state with cascade delete
     *
     * Deprecates the "has as aspect" relation fact, then deletes the aspect
     * entity and any value entities. Optimistically removes the aspect from
     * the state's local `aspects` array.
     *
     * @param factUid - UID of the HAS_AS_ASPECT relation fact
     * @param aspectUid - UID of the aspect entity to delete
     */
    async removeAspect(
      this: SemanticEntity,
      factUid: number,
      aspectUid: number
    ): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.STATE_REMOVE_ASPECT,
        entityUid: this.getUid(),
        args: { factUid, aspectUid }
      };

      const rollback = this._optimisticallyRemoveFromArrayByFactUid('aspects', factUid);

      try {
        await this._sdk.executeCommand(command);
        this._confirmOptimisticRemove('aspects');
      } catch (error) {
        rollback();
        throw error;
      }
    },

    /**
     * Get aspects of this state
     *
     * Reads from local `data.aspects` populated by pull. Does not trigger a
     * network call — use the backend `sdk.states.getAspects()` for a fresh
     * read.
     */
    getAspects(this: SemanticEntity): EntityData[] {
      return (this._data.aspects as EntityData[]) || [];
    },

    /**
     * Transition from this state to another (existing) state
     *
     * Wires structural facts only — relates this state via `IS_CHANGED_INTO`
     * to the target state, optionally anchored by `viaOccurrenceUid` + `atMs`.
     * Does **not** create the target state; create it first via
     * `entity.enterState(...)` on a physical object.
     *
     * Optimistically sets the successor link on this state's local data.
     *
     * @param toStateUid - UID of an existing successor State entity (NOT a kind)
     * @param viaOccurrenceUid - UID of the occurrence that caused the transition
     * @param options - Optional transition-time configuration
     * @param options.atMs - Epoch milliseconds marking the transition
     */
    async transitionTo(
      this: SemanticEntity,
      toStateUid: number,
      viaOccurrenceUid: number,
      options?: { atMs?: number }
    ): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.TRANSITION_STATE,
        entityUid: this.getUid(),
        args: {
          toStateUid,
          viaOccurrenceUid,
          atMs: options?.atMs,
        },
      };

      this._optimisticallySetSuccessor(toStateUid);

      try {
        await this._sdk.executeCommand(command);
      } catch (error) {
        this._rollbackSuccessor();
        throw error;
      }
    },

    /**
     * Exit this state
     *
     * Marks this state as ended. All parameter combinations are valid;
     * archivist handles each via independent `if:` blocks.
     *
     * @param options - Optional end-point configuration
     * @param options.atMs - Epoch milliseconds marking the exit
     * @param options.viaOccurrenceUid - UID of the occurrence that caused the exit
     */
    async exit(
      this: SemanticEntity,
      options?: { atMs?: number; viaOccurrenceUid?: number }
    ): Promise<void> {
      const command: EntityCommand = {
        type: EntityCommandType.EXIT_STATE,
        entityUid: this.getUid(),
        args: {
          atMs: options?.atMs,
          viaOccurrenceUid: options?.viaOccurrenceUid,
        },
      };

      await this._sdk.executeCommand(command);
    }
  }
};

/**
 * SemanticEntity - Rich domain object with taxonomy-based methods
 */
export class SemanticEntity {
  public _data: EntityData;
  public _sdk: RelicaFrontendSDK;
  private _methodCache: Map<string, Function> = new Map();
  public _lastFetched: number = Date.now();
  private _optimistic: boolean = false;
  private _optimisticSnapshots: Map<string, any[]> = new Map();

  constructor(data: EntityData, sdk: RelicaFrontendSDK) {
    this._data = data;
    this._sdk = sdk;

    // Return Proxy for dynamic method resolution
    return new Proxy(this, {
      get(target, prop: string | symbol): any {
        // Internal properties
        if (typeof prop === 'symbol' || (typeof prop === 'string' && prop.startsWith('_'))) {
          return (target as any)[prop];
        }

        // Promise compatibility
        if (prop === 'then' || prop === 'catch' || prop === 'finally') {
          return undefined;
        }

        // Built-in methods
        if (prop in target) {
          const value = (target as any)[prop];
          if (typeof value === 'function') {
            return value.bind(target);
          }
          return value;
        }

        // Check cache
        if (target._methodCache.has(prop)) {
          return target._methodCache.get(prop);
        }

        // Resolve from taxonomy
        const method = target._resolveMethod(prop);
        if (method) {
          const bound = method.bind(target);
          target._methodCache.set(prop, bound);
          return bound;
        }

        // Fall through to underlying data properties for backward compatibility
        // This allows direct property access like entity.location_in_time
        if (prop in target._data) {
          return (target._data as any)[prop];
        }

        // Property/method not found - return undefined instead of throwing
        // This allows optional chaining and safer property access
        return undefined;
      },
      has(target, prop: string | symbol): boolean {
        // Check internal properties
        if (typeof prop === 'symbol' || (typeof prop === 'string' && prop.startsWith('_'))) {
          return prop in target;
        }

        // Promise compatibility
        if (prop === 'then' || prop === 'catch' || prop === 'finally') {
          return false;
        }

        // Check built-in methods
        if (prop in target) {
          return true;
        }

        // Check if method can be resolved from taxonomy
        if (typeof prop === 'string') {
          const method = target._resolveMethod(prop);
          if (method) {
            return true;
          }
        }

        // Check underlying data
        if (prop in target._data) {
          return true;
        }

        return false;
      }
    });
  }

  // ============ Built-in Methods ============

  getUid(): number {
    return this._data._uid;
  }

  getName(): string | null {
    const name = this._data.name;
    if (!name) return null;
    if (typeof name === 'string') return name;
    if (typeof name === 'object' && 'value' in name) {
      return typeof name.value === 'string' ? name.value : null;
    }
    return null;
  }

  // Legacy property aliases for backward compatibility
  get id(): number {
    return this._data._uid;
  }

  get uid(): number {
    return this._data._uid;
  }

  get title(): string | null {
    return this.getName();
  }

  get name(): any {
    return this._data.name;
  }

  getTaxonomy(): number[] {
    return this._data._taxonomy || [];
  }

  getPullData(): EntityData {
    return this._data;
  }

  async refresh(): Promise<void> {
    const fresh = await this._sdk.get(this._data._uid);
    this._data = fresh._data;
    this._lastFetched = Date.now();
    this._optimistic = false;
    this._methodCache.clear();
  }

  getAvailableMethods(): string[] {
    const methods = new Set<string>();

    for (const kindUid of this._data._taxonomy || []) {
      const behaviors = BehaviorRegistry[kindUid];
      if (behaviors) {
        Object.keys(behaviors).forEach(m => methods.add(m));
      }
    }

    return Array.from(methods).sort();
  }

  isKindOf(kindUid: number): boolean {
    return this._data._taxonomy?.includes(kindUid) || false;
  }

  _markOptimistic() {
    this._optimistic = true;
  }

  isOptimistic(): boolean {
    return this._optimistic;
  }

  // ============ Optimistic Update Helpers ============
  _ensureArray(key: string): any[] {
    const data = this._data as any;
    if (!Array.isArray(data[key])) {
      data[key] = [];
    }
    return data[key];
  }

  _findByUid(items: any[], uid: number): any | undefined {
    return items.find((item: any) => (item?._uid ?? item?.uid) === uid);
  }

  _optimisticallyAddToArray(key: string, uid: number): () => void {
    const items = this._ensureArray(key);
    const existing = this._findByUid(items, uid);

    if (existing) {
      existing._optimistic = true;
      this._markOptimistic();
      return () => {
        delete existing._optimistic;
        this._optimistic = false;
      };
    }

    const entry = { _uid: uid, _optimistic: true };
    items.push(entry);
    this._markOptimistic();

    return () => {
      const data = this._data as any;
      data[key] = (data[key] || []).filter((item: any) => item !== entry);
      this._optimistic = false;
    };
  }

  _confirmOptimisticAdd(key: string, uid: number): void {
    const items = this._ensureArray(key);
    const existing = this._findByUid(items, uid);
    if (existing) {
      delete existing._optimistic;
    }
    this._optimistic = false;
  }

  _optimisticallyRemoveFromArray(key: string, uid: number): () => void {
    const items = this._ensureArray(key);
    this._optimisticSnapshots.set(key, items.slice());
    (this._data as any)[key] = items.filter(
      (item: any) => (item?._uid ?? item?.uid) !== uid
    );
    this._markOptimistic();

    return () => {
      const snapshot = this._optimisticSnapshots.get(key);
      if (snapshot) {
        (this._data as any)[key] = snapshot;
        this._optimisticSnapshots.delete(key);
      }
      this._optimistic = false;
    };
  }

  _optimisticallyRemoveFromArrayByFactUid(key: string, factUid: number): () => void {
    const items = this._ensureArray(key);
    this._optimisticSnapshots.set(key, items.slice());
    (this._data as any)[key] = items.filter(
      (item: any) => item?._factUid !== factUid
    );
    this._markOptimistic();

    return () => {
      const snapshot = this._optimisticSnapshots.get(key);
      if (snapshot) {
        (this._data as any)[key] = snapshot;
        this._optimisticSnapshots.delete(key);
      }
      this._optimistic = false;
    };
  }

  _confirmOptimisticRemove(key: string): void {
    this._optimisticSnapshots.delete(key);
    this._optimistic = false;
  }

  _optimisticallyClearArray(key: string): () => void {
    const items = this._ensureArray(key);
    this._optimisticSnapshots.set(key, items.slice());
    (this._data as any)[key] = [];
    this._markOptimistic();

    return () => {
      const snapshot = this._optimisticSnapshots.get(key);
      if (snapshot) {
        (this._data as any)[key] = snapshot;
        this._optimisticSnapshots.delete(key);
      }
      this._optimistic = false;
    };
  }

  _optimisticallyReplaceArray(key: string, uid: number): () => void {
    const items = this._ensureArray(key);
    this._optimisticSnapshots.set(key, items.slice());
    (this._data as any)[key] = [{ _uid: uid, _optimistic: true }];
    this._markOptimistic();

    return () => {
      const snapshot = this._optimisticSnapshots.get(key);
      if (snapshot) {
        (this._data as any)[key] = snapshot;
        this._optimisticSnapshots.delete(key);
      }
      this._optimistic = false;
    };
  }

  _confirmOptimisticReplace(key: string, uid: number): void {
    const items = this._ensureArray(key);
    const existing = this._findByUid(items, uid);
    if (existing) {
      delete existing._optimistic;
    }
    this._optimisticSnapshots.delete(key);
    this._optimistic = false;
  }

  _confirmOptimisticClear(key: string): void {
    this._optimisticSnapshots.delete(key);
    this._optimistic = false;
  }

  /**
   * Optimistically add state to entity data
   * Used by createState() for immediate UI feedback
   */
  _optimisticallyAddState(tempStateUid: number): void {
    const data = this._data as any;
    if (!data.states) data.states = [];
    data.states.push({ uid: tempStateUid, _temp: true });
    this._markOptimistic();
  }

  /**
   * Confirm optimistic state with real UID from backend
   */
  _confirmOptimisticState(tempUid: number, realUid: number): void {
    const data = this._data as any;
    const state = data.states?.find((s: any) => s.uid === tempUid);
    if (state) {
      state.uid = realUid;
      delete state._temp;
    }
    this._optimistic = false;
  }

  /**
   * Rollback optimistic state addition on failure
   */
  _rollbackState(tempStateUid: number): void {
    const data = this._data as any;
    data.states = data.states?.filter((s: any) => s.uid !== tempStateUid);
    this._optimistic = false;
  }

  /**
   * Optimistically set successor for state succession
   */
  _optimisticallySetSuccessor(newStateUid: number): void {
    const data = this._data as any;
    data._oldSuccessor = data.successor;
    data.successor = { uid: newStateUid };
    this._markOptimistic();
  }

  /**
   * Rollback successor change on failure
   */
  _rollbackSuccessor(): void {
    const data = this._data as any;
    if (data._oldSuccessor !== undefined) {
      data.successor = data._oldSuccessor;
      delete data._oldSuccessor;
    }
    this._optimistic = false;
  }

  // ============ Method Resolution ============

  private _resolveMethod(methodName: string): Function | null {
    for (const kindUid of this._data._taxonomy || []) {
      const behaviors = BehaviorRegistry[kindUid];
      if (behaviors && methodName in behaviors) {
        return behaviors[methodName];
      }
    }
    return null;
  }
}
