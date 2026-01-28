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
      1,      // page
      5000    // pageSize - UOMs are ~1400, this gets them all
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
}
