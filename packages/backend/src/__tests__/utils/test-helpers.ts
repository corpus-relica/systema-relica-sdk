/**
 * Test Helpers
 *
 * Utility functions for unit tests
 */

import { EntityData, Fact, MethodInvokeResult } from '@corpus-relica/sdk-protocol';
import { MockPortalAPIClient, createMockPortalClient } from '../../adapters/__mocks__/portal-adapter.mock';
import { InMemoryCacheAdapter } from '../../adapters/cache-adapter';
import { InMemoryPubSubAdapter } from '../../adapters/pubsub-adapter';

/**
 * Create a test Portal client with mock data
 */
export function createTestPortalClient(config?: {
  classifiedData?: Record<number, Array<{ lh_object_uid: number }>>;
  pullData?: Record<number, EntityData | null>;
  scaffoldData?: EntityData;
  submitBatchResult?: any;
  subtypesData?: Record<number, any[]>;
  invokeMethodResult?: { success: boolean; data?: MethodInvokeResult; error?: string };
  invokeMethodResults?: Record<string, { success: boolean; data?: MethodInvokeResult; error?: string }>;
  relateResult?: { success: boolean; data?: { success: boolean; fact?: Fact }; error?: string };
}): MockPortalAPIClient {
  return createMockPortalClient(config);
}

/**
 * Create test cache adapter
 */
export function createTestCacheAdapter(): InMemoryCacheAdapter {
  return new InMemoryCacheAdapter();
}

/**
 * Create test pub/sub adapter
 */
export function createTestPubSubAdapter(): InMemoryPubSubAdapter {
  return new InMemoryPubSubAdapter();
}

/**
 * Assert entity has Physical Object in taxonomy
 */
export function assertIsPhysicalObject(entity: EntityData, physicalObjectUid: number) {
  expect(entity._taxonomy).toBeDefined();
  expect(entity._taxonomy).toContain(physicalObjectUid);
}

/**
 * Assert entity has specific kind in taxonomy
 */
export function assertHasKindInTaxonomy(entity: EntityData, kindUid: number) {
  expect(entity._taxonomy).toBeDefined();
  expect(entity._taxonomy).toContain(kindUid);
}

/**
 * Create a mock fact
 */
export function createMockFact(
  lhUid: number,
  relTypeUid: number,
  rhUid: number | string,
  additionalFields?: Record<string, any>
): Fact {
  return {
    lh_object_uid: lhUid,
    rel_type_uid: relTypeUid,
    rh_object_uid: rhUid,
    ...additionalFields,
  } as Fact;
}

/**
 * Assert that a mock method was called with specific arguments
 */
export function assertMethodCalledWith(
  mockClient: MockPortalAPIClient,
  method: string,
  expectedArgs: any[]
) {
  const calls = mockClient.getCallsTo(method);
  expect(calls.length).toBeGreaterThan(0);

  const lastCall = calls[calls.length - 1];
  expectedArgs.forEach((expectedArg, index) => {
    expect(lastCall.args[index]).toEqual(expectedArg);
  });
}

/**
 * Assert that a mock method was called a specific number of times
 */
export function assertMethodCallCount(
  mockClient: MockPortalAPIClient,
  method: string,
  expectedCount: number
) {
  const calls = mockClient.getCallsTo(method);
  expect(calls.length).toBe(expectedCount);
}

/**
 * Wait for a promise to resolve or reject
 */
export async function waitFor(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Assert that a promise rejects with a specific error message
 */
export async function assertRejectsWithMessage(
  promise: Promise<any>,
  expectedMessage: string | RegExp
) {
  await expect(promise).rejects.toThrow(expectedMessage);
}

/**
 * Create a partial entity for testing (with only required fields)
 */
export function createPartialEntity(overrides: Partial<EntityData> = {}): EntityData {
  return {
    _uid: Math.floor(Math.random() * 1000000),
    _taxonomy: [],
    name: { value: 'Test Entity' },
    ...overrides,
  };
}

/**
 * Build a getEntity invokeMethod response from EntityData.
 *
 * Converts an EntityData fixture into the response shape that
 * invokeMethod('getEntity') returns from the resolution layer.
 */
export function makeGetEntityResponse(entityData: EntityData | null) {
  if (!entityData) {
    return {
      success: true as const,
      data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities: [], facts: [] },
    };
  }
  return {
    success: true as const,
    data: {
      createdFacts: [] as number[],
      deletedFacts: [] as number[],
      entities: [{
        uid: entityData._uid,
        quintType: 'physicalObject' as const,
        nature: 'individual' as const,
        model: entityData,
      }],
      facts: [],
    },
  };
}
