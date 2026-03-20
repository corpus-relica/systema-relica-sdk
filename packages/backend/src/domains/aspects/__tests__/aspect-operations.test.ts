/**
 * Aspect Operations Tests
 *
 * Tests for findKindByQualification reverse lookup behavior.
 * Verifies that qualification names are correctly mapped to their aspect kinds.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('AspectOperations - findKindByQualification', () => {
  function createSdk(queryExecuteResponse?: any) {
    const mockPortalClient = createTestPortalClient();

    // Override queryExecute to return test data
    if (queryExecuteResponse) {
      (mockPortalClient as any).queryExecute = async (...args: any[]) => {
        (mockPortalClient as any).calls.push({ method: 'queryExecute', args, timestamp: Date.now() });
        return queryExecuteResponse;
      };
    }

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    return { sdk, mockPortalClient };
  }

  it('should return matching aspect kind for a known qualification', async () => {
    const { sdk, mockPortalClient } = createSdk({
      success: true,
      data: {
        facts: [
          {
            lh_object_uid: 456,
            lh_object_name: 'blue',
            rel_type_uid: 1726,
            rh_object_uid: 123,
            rh_object_name: 'colour',
          },
        ],
      },
    });

    const results = await sdk.aspects.findKindByQualification('blue');

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      aspectKind: { uid: 123, name: 'colour' },
      qualification: { uid: 456, name: 'blue' },
    });

    // Verify the GEL query was correct
    const calls = mockPortalClient.getCallsTo('queryExecute');
    expect(calls).toHaveLength(1);
    const [, query, options] = calls[0].args;
    expect(query).toBe('?1 > 1726 > ?2');
    expect(options.filterOptions.search.field).toBe('lh_object_name');
    expect(options.filterOptions.search.term).toBe('blue');
  });

  it('should return empty array for non-existent qualification', async () => {
    const { sdk } = createSdk({
      success: true,
      data: { facts: [] },
    });

    const results = await sdk.aspects.findKindByQualification('nonexistent');

    expect(results).toEqual([]);
  });

  it('should handle multiple aspect kinds sharing same qualification name', async () => {
    const { sdk } = createSdk({
      success: true,
      data: {
        facts: [
          {
            lh_object_uid: 201,
            lh_object_name: 'high',
            rel_type_uid: 1726,
            rh_object_uid: 301,
            rh_object_name: 'priority',
          },
          {
            lh_object_uid: 202,
            lh_object_name: 'high',
            rel_type_uid: 1726,
            rh_object_uid: 302,
            rh_object_name: 'temperature range',
          },
        ],
      },
    });

    const results = await sdk.aspects.findKindByQualification('high');

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      aspectKind: { uid: 301, name: 'priority' },
      qualification: { uid: 201, name: 'high' },
    });
    expect(results[1]).toEqual({
      aspectKind: { uid: 302, name: 'temperature range' },
      qualification: { uid: 202, name: 'high' },
    });
  });

  it('should return empty array when Portal returns failure', async () => {
    const { sdk } = createSdk({
      success: false,
      error: 'Query failed',
    });

    const results = await sdk.aspects.findKindByQualification('blue');

    expect(results).toEqual([]);
  });

  it('should pass search mode option through to Portal', async () => {
    const { sdk, mockPortalClient } = createSdk({
      success: true,
      data: { facts: [] },
    });

    await sdk.aspects.findKindByQualification('blu', { mode: 'prefix' });

    const calls = mockPortalClient.getCallsTo('queryExecute');
    expect(calls[0].args[2].filterOptions.search.mode).toBe('prefix');
  });
});
