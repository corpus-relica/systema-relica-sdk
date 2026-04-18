/**
 * Relations Domain Operations
 *
 * Provides domain-specific methods for Relation operations.
 * Relations are connections between entities (quintessential type 2850).
 *
 * Kind-discovery and kind-creation only today; other relation operations
 * (e.g., taxonomy edits beyond subtyping) land per-consumer-need. Per
 * PROJECT_LORE invariant, new SDK runtime methods land backend-first
 * and wait for UX evidence.
 */

import {
  EntityData,
  QuintessentialTypes,
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { SearchKindsOptions } from '../shared/search-kinds-options';
import { mapResolvedToEntityData } from '../../utils/resolved-mapper';

/**
 * Relation domain operation class
 *
 * Handles operations on Relations (quintessential type 2850):
 * connections between entities.
 */
export class RelationOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of RELATION.
   *
   * @example
   * const kinds = await sdk.relations.getKinds();
   * // [{ lh_object_uid: 400001, lh_object_name: 'is connected to', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.RELATION
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search relation kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > RELATION` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.RELATION}`;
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
    const facts = response.data?.data?.facts || response.data?.facts || [];
    if (!response.success || !Array.isArray(facts)) return [];
    return facts;
  }

  /**
   * Create a new Relation kind (subtype of RELATION).
   *
   * Dispatches `createKind` on RELATION (2850) via the archivist method
   * runtime. The new kind becomes a specialization of RELATION; its UID
   * is readable back via `getKinds()` / `searchKinds()` afterwards.
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.description - Optional description
   * @returns Created Relation kind entity
   *
   * @example
   * const connectedToKind = await sdk.relations.createKind({
   *   name: "is connected to",
   *   description: "Structural connection between physical objects",
   * });
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.RELATION,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.RELATION,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    await this.sdk.invalidateCache(QuintessentialTypes.RELATION);

    const token2 = this.sdk._resolveAuthContext().token;
    const readback = await this.portal.invokeMethod(token2, newKindUid, 'getEntity', {});
    const created = readback.data?.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }
}
