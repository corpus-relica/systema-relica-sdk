/**
 * Occurrences Domain Operations
 *
 * Provides domain-specific methods for Occurrence operations.
 * Occurrences are events, processes, and activities with temporal location.
 */

import {
  EntityData,
  EntitySpec,
  QuintessentialTypes,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { EVENT_SPEC } from '../../specs/event-spec';
import { extractResolvedEntities, mapResolvedToEntityData } from '../../utils/resolved-mapper';

/**
 * Default spec for occurrence queries
 * Includes name, period, participants, and information
 */
export const OCCURRENCE_DEFAULT_SPEC = EVENT_SPEC;

/**
 * Occurrence domain operation class
 *
 * Handles operations on Occurrences (quintessential type 193671):
 * events, processes, and activities with temporal location.
 */
export class OccurrenceOperations extends DomainOperations {
  /**
   * Get an event with full temporal and participant data
   *
   * Convenience method using EVENT_SPEC for fetching event entities
   * with period, participants, and information aspects.
   *
   * @param uid - UID of the event entity
   * @returns Event entity with period, participants, and information
   * @throws Error if event not found
   *
   * @example
   * const event = await sdk.occurrences.getEvent(12345);
   * console.log(event.period.start_point); // { value: "1234567890", ... }
   * console.log(event.participants); // [{ _uid: 456, name: "John" }, ...]
   */
  async getEvent(uid: number): Promise<EntityData> {
    const token = this.sdk._resolveAuthContext().token;
    const response = await this.portal.invokeMethod(token, uid, 'getEntity', {});
    const entity = response.data?.entities?.[0];
    if (!entity) throw new Error('Event not found');
    return mapResolvedToEntityData(entity);
  }

  /**
   * Get an occurrence with optional custom spec
   *
   * Generic method for fetching occurrence instances.
   * Uses OCCURRENCE_DEFAULT_SPEC if no spec provided.
   *
   * @param uid - UID of the occurrence
   * @param spec - Optional entity spec (defaults to OCCURRENCE_DEFAULT_SPEC)
   * @returns Occurrence entity data
   * @throws Error if occurrence not found or not an Occurrence instance
   *
   * @example
   * // With default spec
   * const event = await sdk.occurrences.getOccurrence(12345);
   *
   * // With custom spec
   * const event = await sdk.occurrences.getOccurrence(12345, customSpec);
   */
  async getOccurrence(uid: number, spec?: EntitySpec): Promise<EntityData> {
    if (spec) {
      // Custom spec — fall back to modelPull
      const response = await this.portal.modelPull(this.userToken, uid, spec);
      const result = response.data?.result;
      if (!result) throw new Error('Occurrence not found');
      if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.OCCURRENCE)) {
        throw new Error('Entity is not an Occurrence instance');
      }
      return result;
    }

    // No spec — use resolution layer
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

    // Clear cache and pull back the complete event
    await this.sdk.clearCache();
    return await this.sdk.get(eventUid, 'EVENT_SPEC');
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
   * Get all participants of an occurrence
   *
   * Fetches the occurrence with EVENT_SPEC and returns participants array.
   *
   * @param occurrenceUid - UID of the occurrence
   * @returns Array of participant entities
   *
   * @example
   * const participants = await sdk.occurrences.getParticipants(eventUid);
   * console.log(participants); // [{ _uid: 123, name: "John" }, ...]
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
      spec: OCCURRENCE_DEFAULT_SPEC,
      limit: options?.limit,
      offset: options?.offset,
    });
  }
}
