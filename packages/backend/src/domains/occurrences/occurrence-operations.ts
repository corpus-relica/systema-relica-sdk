/**
 * Occurrences Domain Operations
 *
 * Provides domain-specific methods for Occurrence operations.
 * Occurrences are events, processes, and activities with temporal location.
 */

import {
  EntityData,
  QuintessentialTypes,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { extractResolvedEntities, mapResolvedToEntityData } from '../../utils/resolved-mapper';

/**
 * Occurrence domain operation class
 *
 * Handles operations on Occurrences (quintessential type 193671):
 * events, processes, and activities with temporal location.
 */
export class OccurrenceOperations extends DomainOperations {
  /**
   * Get an event — thin alias for getOccurrence's resolution-layer fetch.
   * Shape determined by the archivist-side canonical spec.
   *
   * For richer shapes (participants, information), fetch the base entity and
   * follow up with domain methods like `sdk.occurrences.getParticipants(uid)`.
   */
  async getEvent(uid: number): Promise<EntityData> {
    const token = this.sdk._resolveAuthContext().token;
    const response = await this.portal.invokeMethod(token, uid, 'getEntity', {});
    const entity = response.data?.entities?.[0];
    if (!entity) throw new Error('Event not found');
    return mapResolvedToEntityData(entity);
  }

  /**
   * Get an occurrence instance
   *
   * Fetches via the method runtime's resolution layer — the archivist-side
   * canonical spec determines the returned shape based on entity taxonomy.
   *
   * @param uid - UID of the occurrence
   * @returns Occurrence entity data
   * @throws Error if occurrence not found or not an Occurrence instance
   */
  async getOccurrence(uid: number): Promise<EntityData> {
    const token = this.sdk._resolveAuthContext().token;
    const response = await this.portal.invokeMethod(token, uid, 'getEntity', {});
    const entity = response.data?.entities?.[0];
    if (!entity) throw new Error('Occurrence not found');

    const result = mapResolvedToEntityData(entity);
    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.OCCURRENCE)) {
      throw new Error('Entity is not an Occurrence instance');
    }
    return result;
  }

  /**
   * Create a new occurrence/event
   *
   * Delegates to method runtime which handles:
   * 1. Creates event entity and classifies it
   * 2. Creates involvement relations for each participant
   * 3. Creates temporal period with start/end points (if startMs provided)
   *
   * @param data - Event creation data
   * @param data.name - Name of the event
   * @param data.kindUid - Optional occurrence kind UID (defaults to QT.OCCURRENCE)
   * @param data.startMs - Optional start time in milliseconds
   * @param data.endMs - Optional end time in milliseconds (defaults to startMs)
   * @param data.participants - Optional array of participant UIDs
   * @param data.note - Optional note (accepted but not yet supported by method runtime — see systema-relica#663)
   * @returns Created event with full data
   *
   * @example
   * const meeting = await sdk.occurrences.createEvent({
   *   name: "Team Standup",
   *   startMs: Date.now(),
   *   endMs: Date.now() + 1800000, // 30 minutes
   *   participants: [123, 456],
   * });
   */
  async createEvent(data: {
    name: string;
    kindUid?: number;
    startMs?: number;
    endMs?: number;
    participants?: number[];
    note?: string;
  }): Promise<EntityData> {
    const { token, collectionUid } = this.getMethodInvocationContext();

    // Log warning if note is provided (not yet supported by method runtime)
    if (data.note) {
      console.warn('[SDK] createEvent: note param accepted but not passed to method runtime (see systema-relica#663)');
    }

    // Map SDK params to method runtime params
    const params: Record<string, any> = {
      name: data.name,
      kindUid: data.kindUid ?? QuintessentialTypes.OCCURRENCE,
    };

    // Always pass participants array (method runtime's for_each requires it)
    params.participants = data.participants ?? [];

    if (data.startMs != null) {
      params.startTime = data.startMs.toString();
      params.endTime = (data.endMs ?? data.startMs).toString();
    }

    if (collectionUid != null) {
      params.collectionUid = collectionUid;
    }

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.OCCURRENCE,
      'createEvent',
      params
    );

    // Extract created event UID from method response
    const eventUid = response.data?.entityUid;
    if (!eventUid) {
      throw new Error('createEvent: method runtime did not return entityUid');
    }

    // Clear cache and pull back the complete event via resolution layer
    await this.sdk.clearCache();
    return await this.sdk.get(eventUid);
  }

  /**
   * Add a participant to an occurrence
   *
   * Creates involvement relation between occurrence and participant entity.
   * Uses INVOLVEMENT_AS_PARTICIPANT relation (5644).
   *
   * @param occurrenceUid - UID of the occurrence
   * @param participantUid - UID of the participant entity
   * @returns Fact UID of the created relation
   *
   * @example
   * await sdk.occurrences.addParticipant(eventUid, personUid);
   */
  async addParticipant(
    occurrenceUid: number,
    participantUid: number
  ): Promise<number> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      participantUid,
    };

    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      occurrenceUid,
      'addParticipant',
      params
    );

    // Invalidate cache for both entities since their relations changed
    await this.sdk.invalidateCache(occurrenceUid);
    await this.sdk.invalidateCache(participantUid);

    return response.data?.createdFacts?.[0] ?? 0;
  }

  /**
   * Remove a participant from an occurrence by deprecating the participation fact
   *
   * Removes involvement relation by fact UID.
   * The factUid is available from Pull results (e.g., `occurrence.participants[0]._factUid`).
   *
   * @param factUid - UID of the participation fact to deprecate
   *
   * @example
   * await sdk.occurrences.removeParticipant(participationFactUid);
   */
  async removeParticipant(factUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.OCCURRENCE, 'removeParticipant', { factUid });

    // Clear all cache — fact-based removal doesn't know which entities were affected
    await this.sdk.clearCache();
  }

  /**
   * Get all participants of an occurrence.
   *
   * Invokes the `getParticipants` method runtime — returns entities linked
   * by `INVOLVEMENT_AS_PARTICIPANT` (5644).
   */
  async getParticipants(occurrenceUid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();

    const response = await this.portal.invokeMethod(token, occurrenceUid, 'getParticipants', {});
    return extractResolvedEntities(response.data);
  }

  /**
   * Get all Occurrence kinds (subtypes of OCCURRENCE)
   *
   * Queries all entities that are specializations of OCCURRENCE kind.
   *
   * @returns Array of Occurrence kind entities
   *
   * @example
   * const kinds = await sdk.occurrences.getKinds();
   * console.log(kinds); // [{ uid: 123, name: "Meeting", ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const { token } = this.getMethodInvocationContext();

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.OCCURRENCE,
      'getSubtypes',
      {}
    );
    return extractResolvedEntities(response.data);
  }

  /**
   * Get a single Occurrence kind by UID
   *
   * Fetches a specific kind and validates it's an Occurrence subtype.
   *
   * @param kindUid - UID of the kind to fetch
   * @returns Occurrence kind entity
   * @throws Error if kind not found or not an Occurrence subtype
   *
   * @example
   * const meetingKind = await sdk.occurrences.getKind(1000000022);
   * console.log(meetingKind.name); // "Meeting"
   */
  async getKind(kindUid: number): Promise<EntityData> {
    const token = this.sdk._resolveAuthContext().token;
    const response = await this.portal.invokeMethod(token, kindUid, 'getEntity', {});
    const entity = response.data?.entities?.[0];
    if (!entity) throw new Error('Occurrence kind not found');

    const result = mapResolvedToEntityData(entity);
    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.OCCURRENCE)) {
      throw new Error('Entity is not an Occurrence kind');
    }
    return result;
  }

  /**
   * Create a new Occurrence kind (specialization)
   *
   * Creates a new kind as a subtype of OCCURRENCE using the specializeKind primitive.
   *
   * @param data - Kind creation data
   * @param data.name - Name of the new kind
   * @param data.description - Optional description
   * @returns Created Occurrence kind entity
   *
   * @example
   * const workshopKind = await sdk.occurrences.createKind({
   *   name: "Workshop",
   *   description: "Educational session or training event"
   * });
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.OCCURRENCE,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.OCCURRENCE,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind \u2014 no entityUid in response');
    }

    // Invalidate cache for the supertype (its subtypes list changed)
    await this.sdk.invalidateCache(QuintessentialTypes.OCCURRENCE);

    // Read back created kind via resolution layer
    const token2 = this.sdk._resolveAuthContext().token;
    const readback = await this.portal.invokeMethod(token2, newKindUid, 'getEntity', {});
    const created = readback.data?.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }

  /**
   * Get all Occurrence instances classified by a specific kind
   *
   * Queries all instances of a given Occurrence kind with optional pagination.
   *
   * @param kindUid - UID of the Occurrence kind
   * @param options - Optional pagination parameters
   * @returns Array of Occurrence instances
   *
   * @example
   * const meetings = await sdk.occurrences.getByKind(MEETING_KIND_UID);
   * const firstPage = await sdk.occurrences.getByKind(MEETING_KIND_UID, { limit: 10 });
   */
  async getByKind(
    kindUid: number,
    options?: { limit?: number; offset?: number }
  ): Promise<EntityData[]> {
    return this.sdk.getByKind({
      kindUid,
      limit: options?.limit,
      offset: options?.offset,
    });
  }

  // ============================================================
  // Time-Point Helpers (archivist #704)
  // setOccurrenceBegin / setOccurrenceEnd are dual-mounted on State and
  // Occurrence — the archivist dispatches on the target kind automatically.
  // ============================================================

  /**
   * Set the begin time of an occurrence (or state)
   *
   * Creates or updates the HAS_AS_START_POINT (1384) anchor of the entity's
   * OCCURRENCE_DURING_PERIOD (4872) relationship. Delegates to the archivist
   * `setOccurrenceBegin` method — dual-registered on State and Occurrence, so
   * `uid` may reference either kind.
   *
   * @param uid - UID of the Occurrence or State to anchor
   * @param atMs - Epoch milliseconds marking the begin point
   * @param timeUnit - Optional time unit (archivist default applied when omitted)
   * @returns Object containing the created fact UIDs
   *
   * @example
   * await sdk.occurrences.setOccurrenceBegin(eventUid, Date.now());
   */
  async setOccurrenceBegin(
    uid: number,
    atMs: number,
    timeUnit?: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { atMs };
    if (timeUnit != null) params.timeUnit = timeUnit;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, uid, 'setOccurrenceBegin', params);

    await this.sdk.invalidateCache(uid);

    return { factUids: response.data?.createdFacts ?? [] };
  }

  /**
   * Set the end time of an occurrence (or state)
   *
   * Creates or updates the HAS_AS_END_POINT (1281) anchor of the entity's
   * OCCURRENCE_DURING_PERIOD (4872) relationship. Delegates to the archivist
   * `setOccurrenceEnd` method — dual-registered on State and Occurrence.
   *
   * @param uid - UID of the Occurrence or State to anchor
   * @param atMs - Epoch milliseconds marking the end point
   * @param timeUnit - Optional time unit (archivist default applied when omitted)
   * @returns Object containing the created fact UIDs
   *
   * @example
   * await sdk.occurrences.setOccurrenceEnd(eventUid, Date.now());
   */
  async setOccurrenceEnd(
    uid: number,
    atMs: number,
    timeUnit?: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { atMs };
    if (timeUnit != null) params.timeUnit = timeUnit;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, uid, 'setOccurrenceEnd', params);

    await this.sdk.invalidateCache(uid);

    return { factUids: response.data?.createdFacts ?? [] };
  }

  // ============================================================
  // Temporal reads (archivist #706)
  //
  // `getPeriod` and `getPoint` are multi-hop: archivist's interpreter
  // fan-out walks period→endpoints→values (or point→value) and the
  // resolution layer hydrates them into a single flat `entities` array.
  // Callers can filter the result by `_taxonomy` (period vs point vs
  // value entities) if they need the structural grouping.
  //
  // For an unanchored or wrong-shape occurrence (e.g. calling getPoint
  // on a period-anchored occurrence), the archivist query short-circuits
  // and the SDK returns `[]`.
  // ============================================================

  /**
   * Get the period entity and its endpoints + scale values for this
   * occurrence (multi-hop via 4872 → 1384/1281 → 5025).
   *
   * Returns an empty array for unanchored or point-only occurrences.
   *
   * @param uid - UID of the occurrence (or state — dual-mounted at archivist)
   * @returns Flat array of hydrated entities (period + endpoints + values)
   */
  async getPeriod(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, uid, 'getPeriod', {});
    return extractResolvedEntities(response.data);
  }

  /**
   * Get the point-in-time entity and its scale value for this occurrence
   * (multi-hop via 4800 → 5025).
   *
   * Returns an empty array for unanchored or period-anchored occurrences
   * (the archivist `setOccurrencePoint` model writes 4800 directly,
   * `setOccurrencePeriod` writes 4872 — the two are disjoint).
   *
   * @param uid - UID of the occurrence
   * @returns Flat array of hydrated entities (point + value)
   */
  async getPoint(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, uid, 'getPoint', {});
    return extractResolvedEntities(response.data);
  }

  // ============================================================
  // Sequence reads (archivist #706)
  // ============================================================

  /**
   * Get occurrences that occur after this one (reverse 1388 `occurs after`).
   *
   * @param uid - UID of the occurrence
   * @returns Array of successor occurrence entities
   */
  async getSuccessorOccurrences(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(
      token,
      uid,
      'getSuccessorOccurrences',
      {}
    );
    return extractResolvedEntities(response.data);
  }

  /**
   * Get occurrences this one occurs after (forward 1388).
   *
   * @param uid - UID of the occurrence
   * @returns Array of predecessor occurrence entities
   */
  async getPredecessorOccurrences(uid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(
      token,
      uid,
      'getPredecessorOccurrences',
      {}
    );
    return extractResolvedEntities(response.data);
  }

  // ============================================================
  // Involvement reads (archivist #706, DSL v2b parameterized rel UIDs)
  //
  // `getInvolvements` and `getOccurrencesFor` are pair-methods. The first
  // is forward (Occurrence → involved entities); the second is reverse
  // (Object → occurrences involving it). Both require an explicit
  // involvement subtype — there's no implicit default.
  // ============================================================

  /**
   * Get physical objects involved in this occurrence via a parameterized
   * involvement relation (forward).
   *
   * Pass `involvementRelUid = IS_INVOLVED_IN` (4767) for the generic
   * involvement view, or a specific subtype (e.g. 5644 performer, 5478
   * subject).
   *
   * @param occurrenceUid - UID of the occurrence
   * @param involvementRelUid - UID of the involvement subtype relation (required)
   * @returns Array of involved physical object entities
   * @throws Error if involvementRelUid is missing
   */
  async getInvolvements(
    occurrenceUid: number,
    involvementRelUid: number
  ): Promise<EntityData[]> {
    if (involvementRelUid == null) {
      throw new Error(
        'getInvolvements: involvementRelUid is required (e.g. IS_INVOLVED_IN = 4767, or a specific subtype like 5644 performer)'
      );
    }
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(
      token,
      occurrenceUid,
      'getInvolvements',
      { involvementRelUid }
    );
    return extractResolvedEntities(response.data);
  }

  /**
   * Get occurrences this object is involved in via a parameterized
   * involvement relation (reverse — pair-method to `getInvolvements`).
   *
   * Pass `involvementRelUid = IS_INVOLVED_IN` (4767) for the generic
   * involvement view, or a specific subtype (e.g. 5644 performer, 5478
   * subject).
   *
   * Note: archivist registers this method on PHYSICAL_OBJECT (it queries
   * occurrences-involving-this-object). The SDK exposes it under
   * `sdk.occurrences` for namespace coherence with the forward
   * `getInvolvements`.
   *
   * @param objectUid - UID of the physical object
   * @param involvementRelUid - UID of the involvement subtype relation (required)
   * @returns Array of occurrence entities involving this object
   * @throws Error if involvementRelUid is missing
   */
  async getOccurrencesFor(
    objectUid: number,
    involvementRelUid: number
  ): Promise<EntityData[]> {
    if (involvementRelUid == null) {
      throw new Error(
        'getOccurrencesFor: involvementRelUid is required (e.g. IS_INVOLVED_IN = 4767, or a specific subtype like 5644 performer)'
      );
    }
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(
      token,
      objectUid,
      'getOccurrencesFor',
      { involvementRelUid }
    );
    return extractResolvedEntities(response.data);
  }
}
