/**
 * Portal Mock Helpers
 *
 * Utility functions for configuring MockPortalAPIClient with common test scenarios.
 * Reduces boilerplate and ensures consistent mock configuration across tests.
 */

import { MockPortalAPIClient, MockPortalConfig } from '../../adapters/__mocks__/portal-adapter.mock';
import { Fact } from '@corpus-relica/sdk-protocol';
import { STATE_KIND, BLOCK_KIND } from './kinds';
import {
  STATE_87,
  STATE_91,
  BLOCK_73_WITH_STATES,
} from './entities';

/**
 * Create a Portal mock pre-configured with common test fixtures
 *
 * Provides a ready-to-use mock with standard test entities (BLOCK_73, STATE_87, STATE_91)
 * and kinds (STATE_KIND, BLOCK_KIND) already configured.
 *
 * @param additionalConfig Additional configuration to merge with defaults
 * @returns Configured MockPortalAPIClient instance
 *
 * @example
 * ```typescript
 * const mockPortal = createPortalWithFixtures({
 *   pullData: {
 *     200: MY_CUSTOM_ENTITY  // Add custom entities
 *   }
 * });
 * ```
 */
export function createPortalWithFixtures(additionalConfig: Partial<MockPortalConfig> = {}): MockPortalAPIClient {
  const defaultConfig: MockPortalConfig = {
    pullData: {
      73: BLOCK_73_WITH_STATES,
      87: STATE_87,
      91: STATE_91,
      790123: STATE_KIND,
      1000001: BLOCK_KIND,
    },
    ...additionalConfig,
  };

  // Merge pullData if both exist
  if (additionalConfig.pullData) {
    defaultConfig.pullData = {
      ...defaultConfig.pullData,
      ...additionalConfig.pullData,
    };
  }

  return new MockPortalAPIClient(defaultConfig);
}

/**
 * Configure mock for kind instantiation tests
 *
 * Sets up mock responses for creating instances of a kind, including:
 * - modelPull response for the kind itself
 * - submitBatch response for fact persistence
 * - Proper UID mapping for temp UIDs
 *
 * @param kindUid The UID of the kind being instantiated
 * @param kindData The kind entity data
 * @param generatedUid The UID to assign to the new instance (default: random)
 * @returns Configured MockPortalAPIClient
 *
 * @example
 * ```typescript
 * const mockPortal = mockKindInstantiation(790123, STATE_KIND, 1000001);
 * // Now ready for sdk.instantiateKind(790123, 'my-state')
 * ```
 */
export function mockKindInstantiation(
  kindUid: number,
  kindData: any,
  generatedUid: number = Math.floor(Math.random() * 1000000)
): MockPortalAPIClient {
  return new MockPortalAPIClient({
    pullData: {
      [kindUid]: kindData,
    },
    submitBatchResult: {
      success: true,
      facts: [
        {
          fact_uid: generatedUid + 1000,
          lh_object_uid: generatedUid,
          lh_object_name: 'test-instance',
          rel_type_uid: 1225, // is classified as
          rel_type_name: 'is classified as',
          rh_object_uid: kindUid,
          rh_object_name: kindData.name?.value || 'kind',
        } as Fact,
      ],
      summary: {
        totalFacts: 1,
        byRelationType: { 1225: 1 },
      },
    },
  });
}

/**
 * Configure mock for relation creation tests
 *
 * Sets up mock responses for creating relations between entities, including:
 * - relate() response with proper nested structure
 * - Optional metadata fields (effective_from, etc.)
 *
 * @param lhUid Left-hand object UID
 * @param relTypeUid Relation type UID
 * @param rhUid Right-hand object UID
 * @param factUid The UID to assign to the created fact (default: random)
 * @param additionalFields Optional metadata fields
 * @returns Configured MockPortalAPIClient
 *
 * @example
 * ```typescript
 * const mockPortal = mockRelationCreation(73, 5448, 87, 2001, {
 *   effective_from: '2024-01-15T10:00:00Z'
 * });
 * // Now ready for sdk.relateEntities(73, 5448, 87, metadata)
 * ```
 */
export function mockRelationCreation(
  lhUid: number,
  relTypeUid: number,
  rhUid: number,
  factUid: number = Math.floor(Math.random() * 1000000),
  additionalFields?: Record<string, any>
): MockPortalAPIClient {
  return new MockPortalAPIClient({
    relateResult: {
      success: true,
      data: {
        success: true,
        fact: {
          fact_uid: factUid,
          lh_object_uid: lhUid,
          rel_type_uid: relTypeUid,
          rh_object_uid: rhUid,
          ...additionalFields,
        } as Fact,
      },
    },
  });
}

/**
 * Create a test Portal client for unit tests
 *
 * Convenience wrapper around createPortalWithFixtures with common defaults
 * and call tracking enabled.
 *
 * @param config Optional additional configuration
 * @returns Configured MockPortalAPIClient with call tracking
 *
 * @example
 * ```typescript
 * const mockPortal = createTestPortalClient();
 * await sdk.get(73, BLOCK_SPEC);
 * 
 * // Verify calls
 * expect(mockPortal.getCallsTo('modelPull')).toHaveLength(1);
 * ```
 */
export function createTestPortalClient(config: Partial<MockPortalConfig> = {}): MockPortalAPIClient {
  return createPortalWithFixtures({
    trackCalls: true,
    ...config,
  });
}
