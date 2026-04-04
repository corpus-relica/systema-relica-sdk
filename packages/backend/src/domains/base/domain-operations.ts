/**
 * Base class for all domain operation classes
 *
 * Provides shared utilities and access to SDK primitives and Portal API.
 * All domain classes extend this to ensure consistent architecture.
 */

import type { IBackendSDK, PortalAPIClient } from '../../core/backend-sdk';

/**
 * Abstract base class for domain-specific operations
 *
 * Domain classes compose SDK primitives (instantiateKind, relateEntities, etc.)
 * into higher-level domain operations organized by quintessential category.
 *
 * The userToken is resolved dynamically via the SDK's auth context,
 * not captured at construction time. This ensures request-scoped
 * token isolation in multi-user server contexts.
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
    protected readonly sdk: IBackendSDK
  ) {}

  /**
   * Dynamic token getter — resolves from SDK's auth context per call
   */
  protected get userToken(): string {
    return this.sdk._resolveAuthContext().token;
  }

  /**
   * Access to Portal API client for direct Portal operations
   *
   * @example
   * const response = await this.portal.modelPull(this.userToken, uid, spec);
   */
  protected get portal(): PortalAPIClient {
    return this.sdk.portal;
  }

  /**
   * Get method-runtime invocation context from the SDK auth context.
   */
  protected getMethodInvocationContext(): {
    token: string;
    collectionUid?: number;
  } {
    const authContext = this.sdk._resolveAuthContext();

    return {
      token: authContext.token,
      collectionUid: authContext.collectionContext?.defaultCollectionId,
    };
  }
}
