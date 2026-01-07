/**
 * Physical Objects Domain
 *
 * Provides domain-specific methods for Physical Object operations.
 * Physical objects are individual things with location in time and space.
 */

import {
  EntityData,
  EntitySpec,
  QuintessentialTypes,
} from '@corpus-relica/sdk-protocol';
import type { RelicaBackendSDK } from '../core/backend-sdk';

/**
 * Domain class for Physical Object operations
 */
export class PhysicalObjectsDomain {
  constructor(
    private sdk: RelicaBackendSDK,
    private userToken: string
  ) {}

  /**
   * Get all Physical Object kinds (subtypes of PHYSICAL_OBJECT)
   *
   * Queries all entities that are specializations of PHYSICAL_OBJECT kind.
   *
   * @returns Array of Physical Object kind entities
   *
   * @example
   * const kinds = await sdk.physicalObjects.getKinds();
   * console.log(kinds); // [{ uid: 123, name: "Pump", ... }, ...]
   */
  async getKinds(): Promise<EntityData[]> {
    const response = await this.sdk.portal.subtypes(
      this.userToken,
      QuintessentialTypes.PHYSICAL_OBJECT
    );

    // Portal returns { data: { success: boolean, subtypes: [...] } }
    const subtypes = response.data?.subtypes || [];

    // Convert subtypes facts to EntityData format
    return subtypes.map((fact: any) => ({
      _uid: fact.lh_object_uid,
      name: { value: fact.lh_object_name },
      _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, fact.lh_object_uid],
    }));
  }

  /**
   * Get a single Physical Object kind by UID
   *
   * Fetches a specific kind and validates it's a Physical Object subtype.
   *
   * @param kindUid - UID of the kind to fetch
   * @returns Physical Object kind entity
   * @throws Error if kind not found or not a Physical Object subtype
   *
   * @example
   * const pumpKind = await sdk.physicalObjects.getKind(123);
   * console.log(pumpKind.name); // "Pump"
   */
  async getKind(kindUid: number): Promise<EntityData> {
    // Basic spec for fetching kind data
    const spec = {
      name: { _field: 'lh_object_name' },
    };

    const response = await this.sdk.portal.modelPull(
      this.userToken,
      kindUid,
      spec
    );
    const result = response.data?.result;

    if (!result) {
      throw new Error('Physical Object kind not found');
    }

    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.PHYSICAL_OBJECT)) {
      throw new Error('Entity is not a Physical Object kind');
    }

    return result;
  }

  /**
   * Create a new Physical Object kind (specialization)
   *
   * Creates a new kind as a subtype of PHYSICAL_OBJECT using the specializeKind primitive.
   * Uses a single atomic fact submission instead of scaffold + relate.
   *
   * @param data - Kind creation data
   * @param data.name - Name of the new kind
   * @param data.description - Optional description (stored as partial_definition)
   * @returns Created Physical Object kind entity with full data
   *
   * @example
   * const newKind = await sdk.physicalObjects.createKind({
   *   name: "Centrifugal Pump",
   *   description: "A pump using centrifugal force"
   * });
   * console.log(newKind._uid); // 456
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    // Validate required fields
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    // Use specializeKind primitive to create the kind atomically
    const newKindUid = await this.sdk.specializeKind(
      QuintessentialTypes.PHYSICAL_OBJECT,
      data.name,
      data.description
    );

    // Pull back full entity data with basic spec
    const spec = {
      name: { _field: 'lh_object_name' },
    };

    const result = await this.sdk.portal.modelPull(
      this.userToken,
      newKindUid,
      spec
    );

    if (!result || !result.data?.result) {
      throw new Error('Failed to retrieve created kind');
    }

    return result.data.result;
  }
}
