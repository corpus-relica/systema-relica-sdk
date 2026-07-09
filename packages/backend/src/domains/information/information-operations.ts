/**
 * Information Domain Operations
 *
 * Provides domain-specific methods for Information operations.
 * Information entities are documents, notes, datasets (quintessential
 * type 970002, ⊂ ASPECT 790229 — own detected category since
 * systema-relica#866; first-class search domain per #179).
 *
 * The information cone overlaps the aspect cone by construction —
 * aspect searches legitimately return the same UIDs. Consumers dedupe
 * by UID with most-specific domain first (`information` before
 * `aspect`), same as the occurrence ⊂ state ⊂ relation pattern.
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
 * Information domain operation class
 *
 * Handles operations on Information (quintessential type 970002):
 * documents, notes, datasets.
 */
export class InformationOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of INFORMATION.
   *
   * @example
   * const kinds = await sdk.information.getKinds();
   * // [{ lh_object_uid: 490211, lh_object_name: 'document', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.INFORMATION
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search information kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > INFORMATION` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.INFORMATION}`;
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
   * Search individual information entities by name.
   *
   * Fetches the classification facts for the whole INFORMATION cone
   * (`GET /fact/classified?uid=970002&recursive=true`) and filters by
   * case-insensitive substring on `lh_object_name` client-side — the
   * classified endpoint has no server-side text filter. Each returned
   * fact carries the individual on the lh side and its kind on the rh
   * side (`lh_object_uid`/`lh_object_name`, `rh_object_uid`/`rh_object_name`).
   *
   * @param term - substring to match against `lh_object_name`
   *
   * @example
   * const facts = await sdk.information.searchIndividuals('proposal');
   * // [{ lh_object_uid: 1000003810, lh_object_name: 'TheProposalDraft',
   * //    rh_object_uid: 490211, rh_object_name: 'document', ... }]
   */
  async searchIndividuals(term: string): Promise<any[]> {
    const response = await this.portal.classified(
      this.userToken,
      QuintessentialTypes.INFORMATION
    );
    if (response?.success === false) return [];
    const facts = response?.data?.facts;
    if (!Array.isArray(facts)) return [];

    const normalized = term.toLowerCase();
    return facts.filter((f: any) =>
      f.lh_object_name?.toLowerCase().includes(normalized)
    );
  }

  /**
   * Create a new Information kind (subtype of INFORMATION).
   *
   * Dispatches `createKind` on INFORMATION (970002) via the archivist
   * method runtime. The new kind becomes a specialization of INFORMATION;
   * its UID is readable back via `getKinds()` / `searchKinds()` afterwards.
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.description - Optional description
   * @returns Created Information kind entity
   *
   * @example
   * const specKind = await sdk.information.createKind({
   *   name: "specification",
   *   description: "Document prescribing requirements",
   * });
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.INFORMATION,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.INFORMATION,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    await this.sdk.invalidateCache(QuintessentialTypes.INFORMATION);

    const token2 = this.sdk._resolveAuthContext().token;
    const readback = await this.portal.invokeMethod(token2, newKindUid, 'getEntity', {});
    const created = readback.data?.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }
}
