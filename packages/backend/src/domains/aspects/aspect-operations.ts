/**
 * Aspects Domain Operations
 *
 * Provides domain-specific methods for Aspect operations.
 * Aspects are properties, qualities, and characteristics of entities.
 */

import {
  EntityData,
  QuintessentialTypes,
  IS_SPECIALIZATION_OF,
  Qualification,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { QUANTIFIED_ASPECT_SPEC } from '../../specs/aspect-spec';
import { mapResolvedToEntityData } from '../../utils/resolved-mapper';

/**
 * Default spec for aspect queries
 */
export const ASPECT_DEFAULT_SPEC = QUANTIFIED_ASPECT_SPEC;

/**
 * Search mode for kind queries
 */
export type SearchMode = 'contains' | 'prefix' | 'fuzzy';

/**
 * Gellish relation UID for qualification queries
 */
const IS_A_QUALIFICATION_OF = 1726;

/**
 * Search options for searchKinds
 */
export interface SearchKindsOptions {
  mode?: SearchMode;
}

/**
 * Aspect domain operation class
 *
 * Handles operations on Aspects (quintessential type 790229):
 * properties, qualities, and characteristics of entities.
 */
export class AspectOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of ASPECT
   *
   * Returns all user-defined aspect types (specializations of ASPECT).
   *
   * @returns Array of aspect kinds
   *
   * @example
   * ```typescript
   * const kinds = await sdk.aspects.getKinds();
   * // [{ lh_object_uid: 123, lh_object_name: 'temperature', ... }, ...]
   * ```
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.ASPECT
    );

    // Portal returns { data: { success: boolean, subtypes: [...] } }
    return response.data?.subtypes || [];
  }

  /**
   * Get a single aspect kind by UID
   *
   * Fetches an aspect kind and validates it is actually an ASPECT subtype.
   *
   * @param kindUid - UID of the aspect kind to fetch
   * @returns The aspect kind entity data
   * @throws Error if kind not found or not an ASPECT subtype
   *
   * @example
   * ```typescript
   * const temperatureKind = await sdk.aspects.getKind(12345);
   * console.log(temperatureKind.name); // 'temperature'
   * ```
   */
  async getKind(kindUid: number): Promise<EntityData> {
    const token = this.sdk._resolveAuthContext().token;
    const response = await this.portal.invokeMethod(token, kindUid, 'getEntity', {});
    const entity = response.data?.entities?.[0];
    if (!entity) throw new Error('Aspect kind not found');

    const result = mapResolvedToEntityData(entity);
    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.ASPECT)) {
      throw new Error('Entity is not an Aspect kind');
    }

    return result;
  }

  /**
   * Create a new aspect kind (subtype of ASPECT)
   *
   * Creates a specialization relationship from new kind to ASPECT.
   *
   * @param data - Kind data with name and optional description
   * @returns The created aspect kind entity data
   * @throws Error if name is empty or creation fails
   *
   * @example
   * ```typescript
   * const pressureKind = await sdk.aspects.createKind({
   *   name: 'pressure',
   *   description: 'Force per unit area'
   * });
   * console.log(pressureKind._uid); // New UID
   * ```
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    // Validate required fields
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.ASPECT,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.ASPECT,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind \u2014 no entityUid in response');
    }

    // Invalidate cache for the supertype (its subtypes list changed)
    await this.sdk.invalidateCache(QuintessentialTypes.ASPECT);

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
   * Search aspect kinds by name
   *
   * Uses GEL query with text filtering to find aspect kinds matching the search term.
   *
   * @param term - Search term to match against kind names
   * @param options - Optional search options (mode: 'contains' | 'prefix' | 'fuzzy')
   * @returns Array of matching aspect kinds
   *
   * @example
   * ```typescript
   * // Default contains search
   * const results = await sdk.aspects.searchKinds('temp');
   * // [{ lh_object_uid: 123, lh_object_name: 'temperature', ... }]
   *
   * // Prefix search
   * const prefixResults = await sdk.aspects.searchKinds('press', { mode: 'prefix' });
   * ```
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    // GEL query: "? > IS_SPECIALIZATION_OF > ASPECT"
    // This finds all specializations of ASPECT
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.ASPECT}`;

    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term: term,
            mode: options?.mode || 'contains',
          },
        },
      }
    );

    // Portal response structure: { success, data: { success, data: { facts } } }
    // or { success, data: { success, facts } } depending on endpoint
    const facts = response.data?.data?.facts || response.data?.facts || [];

    if (!response.success || !Array.isArray(facts)) {
      return [];
    }

    return facts;
  }

  /**
   * Get all valid qualifications for an aspect kind
   *
   * Qualifications are predefined values for qualified aspect kinds.
   * For example, "color" has qualifications like "red", "blue", "green".
   * Quantified aspect kinds (e.g., "mass") return an empty array.
   *
   * Uses GEL query: "? > IS_A_QUALIFICATION_OF > {aspectKindUid}"
   *
   * @param aspectKindUid - UID of the aspect kind to get qualifications for
   * @returns Array of Qualification objects (empty if quantified aspect)
   *
   * @example
   * ```typescript
   * // Qualified aspect (color)
   * const colors = await sdk.aspects.getQualificationsForKind(colorKindUid);
   * // [{ uid: 123, name: 'red' }, { uid: 456, name: 'blue' }, ...]
   *
   * // Quantified aspect (mass)
   * const massQualifications = await sdk.aspects.getQualificationsForKind(massKindUid);
   * // [] (empty - mass uses numeric values with UOMs)
   * ```
   */
  async getQualificationsForKind(aspectKindUid: number): Promise<Qualification[]> {
    // GEL query: "? > IS_A_QUALIFICATION_OF > {aspectKindUid}"
    // This finds all things that qualify this aspect kind
    const query = `?1 > ${IS_A_QUALIFICATION_OF} > ${aspectKindUid}`;

    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      { page: 1, pageSize: 5000 }
    );

    // Portal response structure: { success, data: { success, data: { facts } } }
    const facts = response.data?.data?.facts || response.data?.facts || [];

    if (!response.success || !Array.isArray(facts)) {
      return [];
    }

    // Transform Portal facts to Qualification format
    return facts.map((fact: any) => ({
      uid: fact.lh_object_uid,
      name: fact.lh_object_name,
      description: fact.partial_definition || undefined,
    }));
  }

  /**
   * Check if an aspect kind uses qualifications vs quantification
   *
   * Returns true if the aspect kind has predefined qualifications (e.g., color),
   * false if it uses numeric values with units of measure (e.g., mass).
   *
   * @param aspectKindUid - UID of the aspect kind to check
   * @returns true if qualifications exist, false if quantified
   *
   * @example
   * ```typescript
   * const isColorQualified = await sdk.aspects.isQualifiedAspect(colorKindUid);
   * // true
   *
   * const isMassQualified = await sdk.aspects.isQualifiedAspect(massKindUid);
   * // false
   * ```
   */
  async isQualifiedAspect(aspectKindUid: number): Promise<boolean> {
    const qualifications = await this.getQualificationsForKind(aspectKindUid);
    return qualifications.length > 0;
  }

  /**
   * Find aspect kinds that have a matching qualification (reverse lookup)
   *
   * Given a qualification name (e.g. "blue"), finds which aspect kind(s)
   * have it as a valid qualification. Supports the conversational write path
   * where the LLM may know a value but not which aspect kind it belongs to.
   *
   * Uses GEL query: "? > IS_A_QUALIFICATION_OF > ?" with text filter on lh_object_name.
   * Each result fact has: lh = qualification entity, rh = aspect kind.
   *
   * @param qualificationName - Name to search for (e.g. "blue", "ceramic")
   * @param options - Optional search options (mode: 'contains' | 'prefix' | 'fuzzy')
   * @returns Array of { aspectKind, qualification } matches (empty if none found)
   *
   * @example
   * ```typescript
   * const results = await sdk.aspects.findKindByQualification('blue');
   * // [{ aspectKind: { uid: 123, name: 'colour' }, qualification: { uid: 456, name: 'blue' } }]
   *
   * const multi = await sdk.aspects.findKindByQualification('high');
   * // [{ aspectKind: { uid: 111, name: 'priority' }, qualification: { uid: 222, name: 'high' } },
   * //  { aspectKind: { uid: 333, name: 'temperature range' }, qualification: { uid: 444, name: 'high' } }]
   * ```
   */
  async findKindByQualification(
    qualificationName: string,
    options?: SearchKindsOptions
  ): Promise<Array<{
    aspectKind: { uid: number; name: string };
    qualification: { uid: number; name: string };
  }>> {
    // GEL query: "? > IS_A_QUALIFICATION_OF > ?"
    // Finds all "is a qualification of" relations, filtered by qualification name
    const query = `?1 > ${IS_A_QUALIFICATION_OF} > ?2`;

    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term: qualificationName,
            mode: options?.mode || 'contains',
          },
        },
      }
    );

    const facts = response.data?.data?.facts || response.data?.facts || [];

    if (!response.success || !Array.isArray(facts)) {
      return [];
    }

    // Transform Portal facts to structured format
    // lh = qualification entity, rh = aspect kind
    return facts.map((fact: any) => ({
      aspectKind: {
        uid: fact.rh_object_uid,
        name: fact.rh_object_name,
      },
      qualification: {
        uid: fact.lh_object_uid,
        name: fact.lh_object_name,
      },
    }));
  }
}
