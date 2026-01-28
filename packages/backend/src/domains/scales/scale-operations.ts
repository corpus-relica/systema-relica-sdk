/**
 * Scales Domain Operations
 *
 * Provides domain-specific methods for Scale operations.
 * Scales handle units of measure and quantitative aspects.
 */

import { UnitOfMeasure } from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';

/**
 * Default spec for scale queries
 */
export const SCALE_DEFAULT_SPEC = {
  name: { _field: 'lh_object_name' },
};

/**
 * Gellish relation and kind UIDs for UOM queries
 */
const IS_A_QUALIFICATION_OF = 1726;
const SCALE = 1733;

/**
 * Search mode for UOM queries
 */
export type SearchMode = 'contains' | 'prefix' | 'fuzzy';

/**
 * Search options for searchUOMs
 */
export interface SearchUOMsOptions {
  mode?: SearchMode;
}

/**
 * Scale domain operation class
 *
 * Handles operations on Scales and units of measure.
 */
export class ScaleOperations extends DomainOperations {
  /**
   * Get all units of measure from the database
   *
   * UOMs are qualifications of Scale in Gellish methodology.
   * This executes query "1.? > 1726 > 1733" = "what > IS_A_QUALIFICATION_OF > Scale"
   *
   * @returns Array of UnitOfMeasure objects
   *
   * @example
   * ```typescript
   * const uoms = await sdk.scales.getUOMs();
   * // Returns ~1400 UOMs like:
   * // [{ uid: 920245, name: 'cm', description: 'centimeter' }, ...]
   * ```
   */
  async getUOMs(): Promise<UnitOfMeasure[]> {
    // Query: "what > IS_A_QUALIFICATION_OF > Scale"
    const query = `1.? > ${IS_A_QUALIFICATION_OF} > ${SCALE}`;

    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      { page: 1, pageSize: 5000 }  // UOMs are ~1400, this gets them all
    );

    // Portal response is double-wrapped: { success, data: { success, data: { facts } } }
    const facts = response.data?.data?.facts;

    if (!response.success || !facts || !Array.isArray(facts)) {
      return [];
    }

    // Transform Portal facts to UnitOfMeasure format
    return facts.map((fact: any) => ({
      uid: fact.lh_object_uid,
      name: fact.lh_object_name,
      description: fact.partial_definition || undefined,
    }));
  }

  /**
   * Search units of measure by name
   *
   * Uses GEL query with text filtering to find UOMs matching the search term.
   * Complements getUOMs() by enabling efficient typeahead/autocomplete without
   * loading the full ~1400 UOM list.
   *
   * @param term - Search term to match against UOM names
   * @param options - Optional search options (mode: 'contains' | 'prefix' | 'fuzzy')
   * @returns Array of matching UnitOfMeasure objects
   *
   * @example
   * ```typescript
   * // Default contains search
   * const results = await sdk.scales.searchUOMs('meter');
   * // [{ uid: 920245, name: 'meter' }, { uid: 920246, name: 'centimeter' }, ...]
   *
   * // Prefix search
   * const prefixResults = await sdk.scales.searchUOMs('kilo', { mode: 'prefix' });
   * // [{ uid: ..., name: 'kilogram' }, { uid: ..., name: 'kilometer' }, ...]
   * ```
   */
  async searchUOMs(term: string, options?: SearchUOMsOptions): Promise<UnitOfMeasure[]> {
    // GEL query: "? > IS_A_QUALIFICATION_OF > SCALE"
    // This finds all qualifications of Scale (i.e., UOMs)
    const query = `? > ${IS_A_QUALIFICATION_OF} > ${SCALE}`;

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

    // Transform Portal facts to UnitOfMeasure format
    return facts.map((fact: any) => ({
      uid: fact.lh_object_uid,
      name: fact.lh_object_name,
      description: fact.partial_definition || undefined,
    }));
  }
}
