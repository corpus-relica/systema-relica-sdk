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
import { PHYSICAL_OBJECT_SPEC } from '../specs/physical-object-spec';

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
  async getKinds(): Promise<any[]> {
    const response = await this.sdk.portal.subtypes(
      this.userToken,
      QuintessentialTypes.PHYSICAL_OBJECT
    );

    // Portal returns { data: { success: boolean, subtypes: [...] } }
    // Return raw facts from Portal without conversion
    return response.data?.subtypes || [];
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

  /**
   * Get a single Physical Object instance by UID
   *
   * Fetches a physical object instance with position and dimensional aspects.
   *
   * @param uid - UID of the physical object instance to fetch
   * @returns Physical Object instance with full data (position, dimensions)
   * @throws Error if instance not found or not a Physical Object
   *
   * @example
   * const pump = await sdk.physicalObjects.get(12345);
   * console.log(pump.name); // "Pump #1"
   * console.log(pump.position); // { x: 10, y: 20, z: 0 }
   */
  async get(uid: number): Promise<EntityData> {
    const response = await this.sdk.portal.modelPull(
      this.userToken,
      uid,
      PHYSICAL_OBJECT_SPEC
    );

    const result = response.data?.result;

    if (!result) {
      throw new Error('Physical Object instance not found');
    }

    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.PHYSICAL_OBJECT)) {
      throw new Error('Entity is not a Physical Object instance');
    }

    return result;
  }

  /**
   * Get all Physical Object instances classified by a specific kind
   *
   * Queries all instances of a given Physical Object kind with optional pagination.
   *
   * @param kindUid - UID of the Physical Object kind
   * @param options - Optional pagination parameters
   * @param options.limit - Maximum number of results to return
   * @param options.offset - Number of results to skip (for pagination)
   * @returns Array of Physical Object instances
   *
   * @example
   * // Get all pumps
   * const pumps = await sdk.physicalObjects.getByKind(PUMP_KIND_UID);
   *
   * // With pagination
   * const firstPage = await sdk.physicalObjects.getByKind(PUMP_KIND_UID, { limit: 10 });
   * const secondPage = await sdk.physicalObjects.getByKind(PUMP_KIND_UID, { limit: 10, offset: 10 });
   */
  async getByKind(
    kindUid: number,
    options?: { limit?: number; offset?: number }
  ): Promise<EntityData[]> {
    return this.sdk.getByKind({
      kindUid,
      spec: PHYSICAL_OBJECT_SPEC,
      limit: options?.limit,
      offset: options?.offset,
    });
  }

  /**
   * Create a new Physical Object instance
   *
   * Creates a new physical object instance classified by the specified kind.
   * Uses the instantiateKind primitive with classification relation 1225.
   *
   * @param data - Instance creation data
   * @param data.kindUid - UID of the Physical Object kind to instantiate
   * @param data.name - Name of the new instance
   * @param data.description - Optional description
   * @returns Created Physical Object instance with full data
   *
   * @example
   * const newPump = await sdk.physicalObjects.create({
   *   kindUid: PUMP_KIND_UID,
   *   name: "Pump #5",
   *   description: "Centrifugal pump for coolant system"
   * });
   * console.log(newPump._uid); // 67890
   */
  async create(data: {
    kindUid: number;
    name: string;
    description?: string;
  }): Promise<EntityData> {
    // Validate required fields
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    // Use instantiateKind primitive to create the instance atomically
    const newInstanceUid = await this.sdk.instantiateKind(
      data.kindUid,
      data.name,
      data.description
    );

    // Pull back full entity data with PHYSICAL_OBJECT_SPEC
    const result = await this.sdk.portal.modelPull(
      this.userToken,
      newInstanceUid,
      PHYSICAL_OBJECT_SPEC
    );

    if (!result || !result.data?.result) {
      throw new Error('Failed to retrieve created instance');
    }

    return result.data.result;
  }
}
