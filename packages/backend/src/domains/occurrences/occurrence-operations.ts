/**
 * Occurrences Domain Operations
 *
 * Provides domain-specific methods for Occurrence operations.
 * Occurrences are events, processes, and activities with temporal location.
 */

import {
  EntityData,
  QuintessentialTypes,
  INVOLVEMENT_AS_PARTICIPANT,
  IS_SPECIALIZATION_OF,
  RemoveResult,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations, WriteResult, returnedUidOf } from '../base/domain-operations';

/** Date (550571): a calendar day; its individuals' UIDs are the day, 20261013. */
const DATE_KIND = 550571;

/** Period in time (2064). */
const PERIOD_IN_TIME_KIND = 2064;
import { SearchKindsOptions } from '../shared/search-kinds-options';
import { extractResolvedEntities, mapResolvedToEntityData } from '../../utils/resolved-mapper';

/**
 * Occurrence domain operation class
 *
 * Handles operations on Occurrences (quintessential type 193671):
 * events, processes, and activities with temporal location.
 */
export class OccurrenceOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of OCCURRENCE.
   *
   * @example
   * const kinds = await sdk.occurrences.getKinds();
   * // [{ lh_object_uid: 200001, lh_object_name: 'startup event', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.OCCURRENCE
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search occurrence kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > OCCURRENCE` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   *
   * @example
   * const results = await sdk.occurrences.searchKinds('startup');
   * // [{ lh_object_uid: 200001, lh_object_name: 'startup event', ... }]
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.OCCURRENCE}`;
    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term,
            mode: options?.mode || 'contains',
          },
        },
      }
    );
    const facts = response.data?.facts || [];
    if (!response.success || !Array.isArray(facts)) return [];
    return facts;
  }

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

    if (entity.quintType !== 'occurrence') {
      throw new Error('Entity is not an Occurrence instance');
    }
    return mapResolvedToEntityData(entity);
  }

  // ============================================================
   // Atomic occurrence writes (archivist #701)
   //
   // `createOccurrence` / `setOccurrencePeriod` / `setOccurrencePoint` are
   // the composable primitives underneath the `createEvent` wrapper. Prefer
   // these directly in new code — the wrapper is retained for back-compat
   // and marked @deprecated.
   // ============================================================

  /**
   * Create a new occurrence classified under a kind (atomic).
   *
   * Produces exactly 1 fact (the 1225 classification). Does NOT anchor the
   * occurrence to a period or point — pair with `setOccurrencePeriod` or
   * `setOccurrencePoint` as needed.
   *
   * @param name - Name of the new occurrence
   * @param kindUid - Occurrence kind UID (defaults to QT.OCCURRENCE for a
   *                  generic occurrence; pass a subtype for specific kinds)
   * @returns Created occurrence UID
   * @throws MethodInvokeError when kindUid's category isn't exactly occurrence:
   *   the platform refuses it with a 422 (systema-relica#1268)
   *
   * @example
   * const occUid = await sdk.occurrences.createOccurrence("meeting-42", MEETING_KIND_UID);
   * await sdk.occurrences.setOccurrencePeriod(occUid, startMs, endMs);
   * await sdk.occurrences.addInvolvement(occUid, personUid, 5644);
   */
  async createOccurrence(
    name: string,
    kindUid: number = QuintessentialTypes.OCCURRENCE
  ): Promise<number> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { name, kindUid };

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.OCCURRENCE,
      'createOccurrence',
      params,
      undefined,
      { collectionUid }
    );

    const data = response.data ?? {};
    const uid =
      data.entityUid ?? data.entities?.[0]?.model?._uid ?? data.entities?.[0]?.uid;
    if (uid == null) {
      throw new Error('createOccurrence: method runtime did not return a UID');
    }

    await this.sdk.invalidateCache(QuintessentialTypes.OCCURRENCE);
    await this.sdk.invalidateCache(kindUid);

    return uid;
  }

  /**
   * Anchor an occurrence to a time period (archivist #701).
   *
   * Creates the 4872 OCCURRENCE_DURING_PERIOD structure with 1384/1281
   * begin/end anchors and scale-value endpoints.
   *
   * @param occurrenceUid - UID of the occurrence to anchor
   * @param beginMs - Epoch milliseconds marking the period start
   * @param endMs - Epoch milliseconds marking the period end
   * @returns Object containing the created fact UIDs
   */
  async setOccurrencePeriod(
    occurrenceUid: number,
    beginMs: number,
    endMs: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { beginMs, endMs };

    const response = await this.portal.invokeMethod(
      token,
      occurrenceUid,
      'setOccurrencePeriod',
      params,
      undefined,
      { collectionUid }
    );

    await this.sdk.invalidateCache(occurrenceUid);

    return { factUids: response.data?.createdFacts ?? [] };
  }

  /**
   * Anchor an occurrence to a point in time (archivist #701, direct 4800 shape).
   *
   * Creates the 4800 LOCATION_IN_TIME structure with a single scale-value
   * endpoint. Disjoint from `setOccurrencePeriod` — `getPeriod` / `getPoint`
   * return based on which shape is present.
   *
   * @param occurrenceUid - UID of the occurrence to anchor
   * @param atMs - Epoch milliseconds marking the point in time
   * @returns Object containing the created fact UIDs
   */
  async setOccurrencePoint(
    occurrenceUid: number,
    atMs: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { atMs };

    const response = await this.portal.invokeMethod(
      token,
      occurrenceUid,
      'setOccurrencePoint',
      params,
      undefined,
      { collectionUid }
    );

    await this.sdk.invalidateCache(occurrenceUid);

    return { factUids: response.data?.createdFacts ?? [] };
  }

  /**
   * Date an occurrence to a calendar day: `occurrence > 5198 > date`, the
   * date found or created first (`findOrCreateDate`). Dating it to the same
   * day again writes nothing.
   *
   * @param month - 1–12
   * @returns The created fact UID(s); none when it was already dated so
   */
  async setDate(occurrenceUid: number, year: number, month: number, day: number): Promise<WriteResult> {
    const result = await this.invokeWrite(occurrenceUid, 'setDate', { year, month, day });
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * The UID of a calendar date, classifying it as a date (550571) the first
   * time. A date's UID is its day: 2026-10-13 is 20261013.
   *
   * @param month - 1–12
   */
  async findOrCreateDate(year: number, month: number, day: number): Promise<number> {
    const result = await this.invokeWrite(DATE_KIND, 'findOrCreateDate', { year, month, day });
    const dateUid = returnedUidOf(result, 'date');
    if (dateUid == null) {
      throw new Error(`findOrCreateDate(${year}, ${month}, ${day}) answered no date`);
    }
    return dateUid;
  }

  /**
   * Create a period in time (2064) that begins at `beginMs` and has no end
   * yet. Close it with `closePeriod`.
   *
   * @returns The new period's UID
   */
  async openPeriod(beginMs: number): Promise<number> {
    const result = await this.invokeWrite(PERIOD_IN_TIME_KIND, 'openPeriod', { beginMs });
    const periodUid = returnedUidOf(result, 'period');
    if (periodUid == null) {
      throw new Error(`openPeriod(${beginMs}) answered no period`);
    }
    return periodUid;
  }

  /**
   * End an open period at `endMs`. A period that already has an end is
   * left as it is: nothing is written.
   *
   * @returns The created fact UID(s); none when it was already closed
   */
  async closePeriod(periodUid: number, endMs: number): Promise<WriteResult> {
    const result = await this.invokeWrite(periodUid, 'closePeriod', { endMs });
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * Create a new occurrence/event — thin wrapper over atomic primitives.
   *
   * @deprecated Prefer the atomic primitives: `createOccurrence` →
   * `setOccurrencePeriod` (or `setOccurrencePoint`) → `addInvolvement` per
   * participant. This wrapper is NOT atomic — a mid-sequence failure leaves
   * orphan facts.
   *
   * @param data - Event creation data
   * @param data.name - Name of the event
   * @param data.kindUid - Optional occurrence kind UID (defaults to QT.OCCURRENCE)
   * @param data.startMs - Optional start time in milliseconds
   * @param data.endMs - Optional end time in milliseconds (defaults to startMs)
   * @param data.participants - Optional array of participant UIDs (added via
   *                            INVOLVEMENT_AS_PARTICIPANT = 5644)
   * @returns Created event with full data
   */
  async createEvent(data: {
    name: string;
    kindUid?: number;
    startMs?: number;
    endMs?: number;
    participants?: number[];
    /** @deprecated Not supported by the atomic composition; retained for back-compat signature only. */
    note?: string;
  }): Promise<EntityData> {
    if (data.note) {
      console.warn('[SDK] createEvent: note param is not supported by the atomic composition; ignored.');
    }

    const kindUid = data.kindUid ?? QuintessentialTypes.OCCURRENCE;
    const occurrenceUid = await this.createOccurrence(data.name, kindUid);

    if (data.startMs != null) {
      const endMs = data.endMs ?? data.startMs;
      await this.setOccurrencePeriod(occurrenceUid, data.startMs, endMs);
    }

    if (data.participants?.length) {
      for (const participantUid of data.participants) {
        await this.addInvolvement(
          occurrenceUid,
          participantUid,
          INVOLVEMENT_AS_PARTICIPANT
        );
      }
    }

    await this.sdk.clearCache();
    return await this.sdk.get(occurrenceUid);
  }

  // ============================================================
  // Involvement writes (archivist #702)
  //
  // `addInvolvement` / `removeInvolvement` are the generic primitives —
  // they accept any involvement subtype via `involvementRelUid`. They are
  // occurrence methods only (systema-relica#1302): there is no
  // physical-object-side mount.
  //
  // `addParticipant` / `removeParticipant` remain as thin wrappers over
  // these primitives using `INVOLVEMENT_AS_PARTICIPANT` (5644).
  // ============================================================

  /**
   * Add a generic involvement relation between an occurrence and an object.
   *
   * @param occurrenceUid - UID of the occurrence
   * @param objectUid - UID of the object being involved
   * @param involvementRelUid - UID of the involvement subtype relation
   *                            (e.g. 5644 performer, 5478 subject, 4767
   *                            generic IS_INVOLVED_IN)
   * @returns Object containing the created fact UIDs
   */
  async addInvolvement(
    occurrenceUid: number,
    objectUid: number,
    involvementRelUid: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { objectUid, involvementRelUid };

    const response = await this.portal.invokeMethod(
      token,
      occurrenceUid,
      'addInvolvement',
      params,
      undefined,
      { collectionUid }
    );

    await this.sdk.invalidateCache(occurrenceUid);
    await this.sdk.invalidateCache(objectUid);

    return { factUids: response.data?.createdFacts ?? [] };
  }

  /**
   * Remove an involvement relation between an occurrence and an object.
   *
   * Query-based (archivist #702) — identifies the fact by the triple
   * `(occurrenceUid, objectUid, involvementRelUid)` rather than by fact UID.
   *
   * @param occurrenceUid - UID of the occurrence
   * @param objectUid - UID of the object being disinvolved
   * @param involvementRelUid - UID of the involvement subtype relation to remove
   */
  async removeInvolvement(
    occurrenceUid: number,
    objectUid: number,
    involvementRelUid: number
  ): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, occurrenceUid, 'removeInvolvement', {
      objectUid,
      involvementRelUid,
    });

    await this.sdk.invalidateCache(occurrenceUid);
    await this.sdk.invalidateCache(objectUid);
  }

  /**
   * Add a participant to an occurrence — thin wrapper over `addInvolvement`
   * using `INVOLVEMENT_AS_PARTICIPANT` (5644).
   *
   * @param occurrenceUid - UID of the occurrence
   * @param participantUid - UID of the participant entity
   * @returns Fact UID of the created relation, or 0 if none created
   */
  async addParticipant(
    occurrenceUid: number,
    participantUid: number
  ): Promise<number> {
    const result = await this.addInvolvement(
      occurrenceUid,
      participantUid,
      INVOLVEMENT_AS_PARTICIPANT
    );
    return result.factUids[0] ?? 0;
  }

  /**
   * Remove a participant from an occurrence.
   *
   * **BREAKING (3.5.0):** signature changed from `(factUid)` to
   * `(participantUid)` to match archivist #702 query-based removal. Callers
   * must now pass the participant entity UID, not the participation fact UID.
   *
   * Thin wrapper over `removeInvolvement` using `INVOLVEMENT_AS_PARTICIPANT` (5644).
   *
   * @param occurrenceUid - UID of the occurrence
   * @param participantUid - UID of the participant to remove
   */
  async removeParticipant(
    occurrenceUid: number,
    participantUid: number
  ): Promise<void> {
    await this.removeInvolvement(
      occurrenceUid,
      participantUid,
      INVOLVEMENT_AS_PARTICIPANT
    );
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

    if (entity.quintType !== 'occurrence') {
      throw new Error('Entity is not an Occurrence kind');
    }
    return mapResolvedToEntityData(entity);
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

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.OCCURRENCE,
      'createKind',
      params,
      undefined,
      { collectionUid }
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
  // setOccurrenceBegin / setOccurrenceEnd are State (790123) methods;
  // Occurrence, a subtype of State, has them too.
  // ============================================================

  /**
   * Set the begin time of an occurrence (or state)
   *
   * Creates or updates the HAS_AS_START_POINT (1384) anchor of the entity's
   * OCCURRENCE_DURING_PERIOD (4872) relationship. Delegates to the archivist
   * `setOccurrenceBegin` method — a State method that Occurrence (a subtype
   * of State) has too, so `uid` may be either.
   *
   * @param uid - UID of the Occurrence or State to anchor
   * @param atMs - Epoch milliseconds marking the begin point
   * @returns Object containing the created fact UIDs
   *
   * @example
   * await sdk.occurrences.setOccurrenceBegin(eventUid, Date.now());
   */
  async setOccurrenceBegin(
    uid: number,
    atMs: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { atMs };

    const response = await this.portal.invokeMethod(token, uid, 'setOccurrenceBegin', params, undefined, { collectionUid });

    await this.sdk.invalidateCache(uid);

    return { factUids: response.data?.createdFacts ?? [] };
  }

  /**
   * Set the end time of an occurrence (or state)
   *
   * Creates or updates the HAS_AS_END_POINT (1281) anchor of the entity's
   * OCCURRENCE_DURING_PERIOD (4872) relationship. Delegates to the archivist
   * `setOccurrenceEnd` method — on State, and so on Occurrence too.
   *
   * @param uid - UID of the Occurrence or State to anchor
   * @param atMs - Epoch milliseconds marking the end point
   * @returns Object containing the created fact UIDs
   *
   * @example
   * await sdk.occurrences.setOccurrenceEnd(eventUid, Date.now());
   */
  async setOccurrenceEnd(
    uid: number,
    atMs: number
  ): Promise<{ factUids: number[] }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { atMs };

    const response = await this.portal.invokeMethod(token, uid, 'setOccurrenceEnd', params, undefined, { collectionUid });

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
   * @param uid - UID of the occurrence (`getPeriod` is on Occurrence only)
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
  // Effects and causes of begin and end (1922, 4671 / 4672)
  // ============================================================

  /**
   * Get what this occurrence caused (`self > 1922 > *`)
   *
   * `getEffects` is on Occurrence only. For the reverse direction on a state
   * or occurrence, see `states.getCauses`.
   *
   * @param occurrenceUid - UID of the occurrence
   * @returns The states and occurrences it caused
   */
  async getEffects(occurrenceUid: number): Promise<EntityData[]> {
    const { token } = this.getMethodInvocationContext();
    const response = await this.portal.invokeMethod(token, occurrenceUid, 'getEffects', {});
    return extractResolvedEntities(response.data);
  }

  /**
   * Record that this occurrence caused the beginning of a state:
   * `occurrence > 4671 > state`.
   *
   * @returns The created fact UID(s)
   */
  async causeBeginOf(occurrenceUid: number, stateUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(occurrenceUid, 'causeBeginOf', { stateUid }, [stateUid]);
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * Record that this occurrence caused the end of a state:
   * `occurrence > 4672 > state`.
   *
   * @returns The created fact UID(s)
   */
  async causeEndOf(occurrenceUid: number, stateUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(occurrenceUid, 'causeEndOf', { stateUid }, [stateUid]);
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * Remove that this occurrence caused the beginning of a state
   *
   * Removes the occurrence's `self > =4671 > state` fact. Inverse of the
   * platform's `causeBeginOf`.
   *
   * @param occurrenceUid - UID of the occurrence
   * @param stateUid - UID of the state whose beginning it no longer causes
   * @returns The facts removed; empty when there was no such cause
   */
  async removeCauseBeginOf(occurrenceUid: number, stateUid: number): Promise<RemoveResult> {
    return this.invokeRemove(occurrenceUid, 'removeCauseBeginOf', { stateUid }, stateUid);
  }

  /**
   * Remove that this occurrence caused the end of a state
   *
   * Removes the occurrence's `self > =4672 > state` fact. Inverse of the
   * platform's `causeEndOf`.
   *
   * @param occurrenceUid - UID of the occurrence
   * @param stateUid - UID of the state whose end it no longer causes
   * @returns The facts removed; empty when there was no such cause
   */
  async removeCauseEndOf(occurrenceUid: number, stateUid: number): Promise<RemoveResult> {
    return this.invokeRemove(occurrenceUid, 'removeCauseEndOf', { stateUid }, stateUid);
  }

  // ============================================================
  // Sequence (archivist #706)
  //
  // 1388 "occurs before" ("is a predecessor in time of") is written
  // predecessor first: `earlier > 1388 > later`. Since systema-relica#1333
  // the readers read it that way too.
  // ============================================================

  /**
   * Record that this occurrence comes before another:
   * `occurrence > 1388 > successor`.
   *
   * @returns The created fact UID(s)
   */
  async occursBefore(occurrenceUid: number, successorUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(occurrenceUid, 'occursBefore', { successorUid }, [successorUid]);
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * Record that this occurrence comes after another:
   * `predecessor > 1388 > occurrence`.
   *
   * @returns The created fact UID(s)
   */
  async occursAfter(occurrenceUid: number, predecessorUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(occurrenceUid, 'occursAfter', { predecessorUid }, [predecessorUid]);
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * Get the occurrences that come after this one: `self > =1388 > *`.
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
   * Get the occurrences that come before this one: `* > =1388 > self`.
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

  // ============================================================
  // Triggering (systema-relica#1331)
  //
  // Mounted on creation or termination (1341), not on occurrence: both
  // methods are invoked on an individual of a 1341 kind.
  // ============================================================

  /**
   * Record that a creation or termination triggers another occurrence:
   * `trigger > 2026 > target`.
   *
   * @param triggerUid - An individual creation or termination (1341)
   * @param targetUid - The occurrence it triggers
   * @returns The created fact UID(s)
   */
  async isTriggeringOf(triggerUid: number, targetUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(triggerUid, 'isTriggeringOf', { targetUid }, [targetUid]);
    return { factUids: result?.createdFacts ?? [] };
  }

  /**
   * Record that a creation or termination is triggered by another:
   * `trigger > 2026 > occurrence`.
   *
   * @param occurrenceUid - An individual creation or termination (1341)
   * @param triggerUid - What triggers it
   * @returns The created fact UID(s)
   */
  async isTriggeredBy(occurrenceUid: number, triggerUid: number): Promise<WriteResult> {
    const result = await this.invokeWrite(occurrenceUid, 'isTriggeredBy', { triggerUid }, [triggerUid]);
    return { factUids: result?.createdFacts ?? [] };
  }
}
