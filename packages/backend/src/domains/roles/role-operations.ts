/**
 * Roles Domain Operations
 *
 * Provides domain-specific methods for Role operations.
 * Roles are participation types in relationships (quintessential type 160170).
 *
 * Kind-discovery and kind-creation only today; other role operations
 * (e.g., role bindings) land per-consumer-need. Per PROJECT_LORE
 * invariant, new SDK runtime methods land backend-first and wait for
 * UX evidence.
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
 * Role domain operation class
 *
 * Handles operations on Roles (quintessential type 160170):
 * participation types in relationships.
 */
export class RoleOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of ROLE.
   *
   * @example
   * const kinds = await sdk.roles.getKinds();
   * // [{ lh_object_uid: 300001, lh_object_name: 'operator', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.ROLE
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search role kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > ROLE` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.ROLE}`;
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
   * Create a new Role kind (subtype of ROLE).
   *
   * Dispatches `createKind` on ROLE (160170) via the archivist method runtime.
   * The new kind becomes a specialization of ROLE; its UID is readable back
   * via `getKinds()` / `searchKinds()` afterwards.
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.description - Optional description
   * @returns Created Role kind entity
   *
   * @example
   * const operatorKind = await sdk.roles.createKind({
   *   name: "operator",
   *   description: "Entity that performs an operation",
   * });
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.ROLE,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.ROLE,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    await this.sdk.invalidateCache(QuintessentialTypes.ROLE);

    const token2 = this.sdk._resolveAuthContext().token;
    const readback = await this.portal.invokeMethod(token2, newKindUid, 'getEntity', {});
    const created = readback.data?.entities?.[0];
    if (!created) {
      throw new Error('Failed to retrieve created kind');
    }
    return mapResolvedToEntityData(created);
  }
}
