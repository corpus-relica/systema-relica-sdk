/**
 * Roles Domain Operations
 *
 * Provides domain-specific methods for Role operations.
 * Roles are participation types in relationships (quintessential type 160170).
 *
 * Kind-discovery only today — other role operations will land as real
 * consumer needs surface. Per PROJECT_LORE invariant, new SDK runtime
 * methods land backend-first and wait for UX evidence.
 */

import {
  QuintessentialTypes,
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { SearchKindsOptions } from '../shared/search-kinds-options';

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
}
