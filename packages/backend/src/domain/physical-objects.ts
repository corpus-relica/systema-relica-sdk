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
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { PortalAPIClient } from '../core/backend-sdk';

/**
 * Domain class for Physical Object operations
 */
export class PhysicalObjectsDomain {
  constructor(
    private portalClient: PortalAPIClient,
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
    const result = await this.portalClient.classified(
      this.userToken,
      QuintessentialTypes.PHYSICAL_OBJECT
    );
    return result || [];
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
    const result = await this.portalClient.modelPull(this.userToken, kindUid);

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
   * Creates a new kind as a subtype of PHYSICAL_OBJECT using IS_SPECIALIZATION_OF relation.
   *
   * @param data - Kind creation data
   * @param data.name - Name of the new kind
   * @param data.description - Optional description
   * @returns Created Physical Object kind entity
   *
   * @example
   * const newKind = await sdk.physicalObjects.createKind({
   *   name: "Centrifugal Pump",
   *   description: "A pump using centrifugal force"
   * });
   * console.log(newKind.uid); // 456
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    // Validate required fields
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    // Scaffold the new kind entity
    const scaffoldedEntity = await this.portalClient.modelScaffold(
      this.userToken,
      {}, // spec - empty for now, can be expanded later
      data
    );

    // Create IS_SPECIALIZATION_OF relation to PHYSICAL_OBJECT
    await this.portalClient.relate(
      this.userToken,
      scaffoldedEntity._uid,
      IS_SPECIALIZATION_OF,
      QuintessentialTypes.PHYSICAL_OBJECT
    );

    return scaffoldedEntity;
  }
}
