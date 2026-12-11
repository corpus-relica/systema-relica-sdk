/**
 * @deprecated Use MockPortalAPIClient from adapters/__mocks__/portal-adapter.mock.ts instead
 *
 * This simple Jest mock is maintained for backward compatibility but delegates
 * to the full MockPortalAPIClient class for consistent response structures.
 *
 * Migration guide:
 * ```typescript
 * // Old approach (deprecated):
 * import { createMockPortalClient } from './__tests__/mocks/portal-client.mock';
 * const mockPortal = createMockPortalClient();
 * mockPortal.modelPull.mockResolvedValue({ success: true, data: { result: entityData } });
 *
 * // New approach (recommended):
 * import { MockPortalAPIClient } from './adapters/__mocks__/portal-adapter.mock';
 * const mockPortal = new MockPortalAPIClient({
 *   pullData: { [uid]: entityData }
 * });
 * ```
 */

import { PortalAPIClient } from '../../core/backend-sdk';
import { MockPortalAPIClient } from '../../adapters/__mocks__/portal-adapter.mock';

/**
 * Create a simple Jest-mocked Portal client
 *
 * @deprecated Use MockPortalAPIClient directly for better type safety and configuration
 * @returns Jest-mocked PortalAPIClient with all methods as jest.fn()
 */
export function createMockPortalClient(): jest.Mocked<PortalAPIClient> {
  return {
    modelPull: jest.fn(),
    classified: jest.fn(),
    modelScaffold: jest.fn(),
    modelPersist: jest.fn(),
    deleteEntities: jest.fn(),
    deleteFact: jest.fn(),
    relate: jest.fn(),
    unrelate: jest.fn(),
    submitBatch: jest.fn(),
    subtypes: jest.fn(),
    queryExecute: jest.fn(),
    invokeMethod: jest.fn(),
    listCollections: jest.fn(),
    createCollection: jest.fn(),
    collectionReferences: jest.fn(),
    emptyCollection: jest.fn(),
    dropCollection: jest.fn(),
    previewModel: jest.fn(),
    submitModel: jest.fn(),
    search: jest.fn(),
    listMethods: jest.fn(),
    dryRun: jest.fn(),
    dryRunScript: jest.fn(),
    commitScript: jest.fn(),
    login: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
    switchEnvironment: jest.fn(),
  };
}

/**
 * Create a configured Portal client mock with realistic response structures
 *
 * This factory delegates to MockPortalAPIClient for consistent, Portal-compliant responses.
 *
 * @param config Optional configuration for mock responses
 * @returns Configured MockPortalAPIClient instance
 *
 * @example
 * ```typescript
 * const mockPortal = createConfiguredMockPortal({
 *   pullData: { 73: BLOCK_73_FIXTURE },
 *   classifiedData: { 790123: [{ lh_object_uid: '87' }] }
 * });
 * ```
 */
export function createConfiguredMockPortal(config: ConstructorParameters<typeof MockPortalAPIClient>[0] = {}): MockPortalAPIClient {
  return new MockPortalAPIClient(config);
}
