/**
 * Aspect Operations Tests
 *
 * Tests for findKindByQualification reverse lookup behavior.
 * Verifies that qualification names are correctly mapped to their aspect kinds.
 */

import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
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

describe('AspectOperations - createKind', () => {
  it('should call invokeMethod with correct createKind params', async () => {
    const createdKind = {
      _uid: 800001,
      name: { value: 'pressure' },
      _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ASPECT, 800001],
    };

    const mockPortalClient = createTestPortalClient({
      pullData: {
        [800001]: createdKind,
      },
      invokeMethodResults: {
        createKind: {
          success: true,
          data: { createdFacts: [99020], entityUid: 800001 },
        },
      },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    const result = await sdk.aspects.createKind({
      name: 'pressure',
      description: 'Force per unit area',
    });

    expect(result).toEqual(createdKind);

    // createKind + getEntity readback
    const calls = mockPortalClient.getCallsTo('invokeMethod');
    expect(calls).toHaveLength(2);
    expect(calls[0].args[1]).toBe(QuintessentialTypes.ASPECT);
    expect(calls[0].args[2]).toBe('createKind');
    expect(calls[0].args[3]).toEqual({
      name: 'pressure',
      supertypeUid: QuintessentialTypes.ASPECT,
      description: 'Force per unit area',
    });
    expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
  });

  it('should omit description when not provided', async () => {
    const createdKind = {
      _uid: 800002,
      name: { value: 'temperature' },
      _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ASPECT, 800002],
    };

    const mockPortalClient = createTestPortalClient({
      pullData: {
        [800002]: createdKind,
      },
      invokeMethodResults: {
        createKind: {
          success: true,
          data: { createdFacts: [99021], entityUid: 800002 },
        },
      },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    await sdk.aspects.createKind({ name: 'temperature' });

    const calls = mockPortalClient.getCallsTo('invokeMethod');
    expect(calls[0].args[3]).not.toHaveProperty('description');
  });

  it('should throw error when name is empty', async () => {
    const sdk = new RelicaBackendSDK(
      createTestPortalClient(),
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    await expect(sdk.aspects.createKind({ name: '' })).rejects.toThrow('Name is required');
  });
});
