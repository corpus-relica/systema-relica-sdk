/**
 * Relations Domain Operations
 *
 * Provides domain-specific methods for Relation operations.
 * Relations are connections between entities (quintessential type 2850).
 *
 * Kind-discovery and kind-creation only today; other relation operations
 * (e.g., taxonomy edits beyond subtyping) land per-consumer-need. New SDK
 * runtime methods go on the backend SDK only, until a client-side view
 * needs a browser wrapper (docs/design-notes.md, "Backend first").
 */

import {
  CreateKindInput,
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
   * // [{ lh_object_uid: '400001', lh_object_name: 'is connected to', ... }, ...]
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
    const facts = response.data?.facts || [];
    if (!response.success || !Array.isArray(facts)) return [];
    return facts;
  }

  /**
   * Create a new relation kind: `new > 1146 > supertype`, through `createKind`
   * on RELATION (2850).
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.supertypeUid - The kind to put it under: relation itself or a
   *   kind under it. Defaults to relation (2850).
   * @param data.description - Optional discriminator clause ("that …")
   * @returns The created kind, read back through the resolution layer
   * @throws Error if the name is empty, or the supertype isn't a kind of
   *   relation (refused before anything is written)
   *
   * @example
   * const boltedTo = await sdk.relations.createKind({ name: 'is bolted to', supertypeUid: CONNECTED_TO });
   */
  async createKind(data: CreateKindInput): Promise<EntityData> {
    return this.createKindIn({ uid: QuintessentialTypes.RELATION, name: 'relation' }, data);
  }
}
