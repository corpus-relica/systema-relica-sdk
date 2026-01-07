/**
 * Base class for all domain operation classes
 *
 * Provides shared utilities and access to SDK primitives and Portal API.
 * All domain classes extend this to ensure consistent architecture.
 */

import type { RelicaBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/**
 * Abstract base class for domain-specific operations
 *
 * Domain classes compose SDK primitives (instantiateKind, relateEntities, etc.)
 * into higher-level domain operations organized by quintessential category.
 *
 * @example
 * export class PhysicalObjectOperations extends DomainOperations {
 *   async createKind(name: string): Promise<number> {
 *     return this.sdk.specializeKind(PHYSICAL_OBJECT, name);
 *   }
 * }
 */
export abstract class DomainOperations {
  constructor(
    protected readonly sdk: RelicaBackendSDK,
    protected readonly userToken: string
  ) {}

  /**
   * Access to Portal API client for direct Portal operations
   *
   * @example
   * const response = await this.portal.modelPull(this.userToken, uid, spec);
   */
  protected get portal(): PortalAPIClient {
    return this.sdk.portal;
  }
}
