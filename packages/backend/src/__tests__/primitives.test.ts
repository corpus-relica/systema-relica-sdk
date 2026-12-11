import { isTempUid } from '@corpus-relica/sdk-protocol';
import { IBackendSDK, RelicaBackendSDK } from '../core/backend-sdk';
import { createMockPortalClient } from './mocks/portal-client.mock';
import { CacheAdapter, PubSubAdapter, EntityEvent } from '@corpus-relica/sdk-protocol';
import { Fact, FactBatchResult, PortalRequestError } from '@corpus-relica/sdk-protocol';
import { STATE_KIND } from './fixtures/kinds';
import { TEST_USER_TOKEN } from './fixtures/entities';
import type { Uid } from '@corpus-relica/sdk-protocol';

// Simple in-memory cache adapter for testing
class MockCacheAdapter implements CacheAdapter {
  private cache = new Map<string, any>();

  async get(key: string) {
    return this.cache.get(key) || null;
  }

  async set(key: string, value: any, ttl?: number) {
    this.cache.set(key, value);
  }

  async invalidate(entityUid: Uid) {
    // Simple implementation: clear all keys containing the UID
    for (const key of this.cache.keys()) {
      if (key.includes(`entity:${entityUid}`)) {
        this.cache.delete(key);
      }
    }
  }

  async clear() {
    this.cache.clear();
  }
}

// Simple in-memory pubsub adapter for testing
class MockPubSubAdapter implements PubSubAdapter {
  private subscriptions = new Map<string, Set<(event: EntityEvent) => void>>();

  async publish(channel: string, event: EntityEvent) {
    const callbacks = this.subscriptions.get(channel);
    if (callbacks) {
      callbacks.forEach(cb => cb(event));
    }
  }

  subscribe(channel: string, callback: (event: EntityEvent) => void) {
    if (!this.subscriptions.has(channel)) {
      this.subscriptions.set(channel, new Set());
    }
    this.subscriptions.get(channel)!.add(callback);

    return () => {
      this.subscriptions.get(channel)?.delete(callback);
    };
  }
}

describe('Core Primitive Operations', () => {
  const testScopeContext = {
    collectionContext: { visibleCollections: ['100'], defaultCollectionId: '100' },
    environmentId: 'test-env',
  };

  let sdk: IBackendSDK;
  let mockPortal: ReturnType<typeof createMockPortalClient>;
  let mockCache: MockCacheAdapter;
  let mockPubSub: MockPubSubAdapter;

  beforeEach(() => {
    mockPortal = createMockPortalClient();
    mockCache = new MockCacheAdapter();
    mockPubSub = new MockPubSubAdapter();
    sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, { debug: false }).withToken(TEST_USER_TOKEN);
  });

  describe('instantiateKind', () => {
    it('should create entity classified as kind with complete fact structure', async () => {
      // Mock kind lookup via getEntity resolution layer
      mockPortal.invokeMethod.mockResolvedValue({
        createdFacts: [] as Uid[],
        deletedFacts: [] as Uid[],
        entities: [{ uid: STATE_KIND._uid, quintType: 'physicalObject' as const, nature: 'kind' as const, model: STATE_KIND }],
        facts: [],
      });

      // Mock batch submission
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: '1000001', // Actual UID assigned by Portal
            lh_object_name: 'my-state',
            rel_type_uid: '1225',
            rel_type_name: 'is classified as',
            rh_object_uid: '790123',
            rh_object_name: 'state',
            effective_from: expect.any(String)
          }
        ],
        summary: {
          totalFacts: 1,
          byRelationType: { 1225: 1 }
        }
      });

      const entityUid = await sdk.instantiateKind('790123', 'my-state');

      // Verify kind name was fetched via getEntity
      expect(mockPortal.invokeMethod).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        '790123',
        'getEntity',
        {},
        testScopeContext,
        undefined
      );

      // Verify batch submission with complete fact
      expect(mockPortal.submitBatch).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        expect.arrayContaining([
          expect.objectContaining({
            lh_object_uid: expect.any(String), // Temp UID ('1'-'99')
            lh_object_name: 'my-state',
            rel_type_uid: '1225',
            rel_type_name: 'is classified as',
            rh_object_uid: '790123',
            rh_object_name: 'state',
            effective_from: expect.any(String)
          })
        ]),
        testScopeContext
      );

      // Verify actual UID was returned
      expect(entityUid).toBe('1000001');
    });

    it('should require name parameter', async () => {
      await expect(
        (sdk as any).instantiateKind(790123)
      ).rejects.toThrow();
    });

    it('should use temp UID in range 1-99', async () => {
      mockPortal.invokeMethod.mockResolvedValue({
        createdFacts: [] as Uid[],
        deletedFacts: [] as Uid[],
        entities: [{ uid: STATE_KIND._uid, quintType: 'physicalObject' as const, nature: 'kind' as const, model: STATE_KIND }],
        facts: [],
      });

      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [{ lh_object_uid: '1000001', lh_object_name: 'test', rel_type_uid: '1225', rel_type_name: 'is classified as', rh_object_uid: '790123', rh_object_name: 'state' }],
        summary: { totalFacts: 1, byRelationType: {} }
      });

      await sdk.instantiateKind('790123', 'test');

      const call = mockPortal.submitBatch.mock.calls[0];
      const facts = call[1] as Fact[];
      const tempUid = facts[0].lh_object_uid;

      expect(isTempUid(tempUid)).toBe(true);
    });

    it('should set effective_from to current ISO timestamp', async () => {
      mockPortal.invokeMethod.mockResolvedValue({
        createdFacts: [] as Uid[],
        deletedFacts: [] as Uid[],
        entities: [{ uid: STATE_KIND._uid, quintType: 'physicalObject' as const, nature: 'kind' as const, model: STATE_KIND }],
        facts: [],
      });

      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [{ lh_object_uid: '1000001', lh_object_name: 'test', rel_type_uid: '1225', rel_type_name: 'is classified as', rh_object_uid: '790123', rh_object_name: 'state' }],
        summary: { totalFacts: 1, byRelationType: {} }
      });

      const beforeCall = new Date();
      await sdk.instantiateKind('790123', 'test');
      const afterCall = new Date();

      const call = mockPortal.submitBatch.mock.calls[0];
      const facts = call[1] as Fact[];
      const effectiveFrom = new Date(facts[0].effective_from!);

      expect(effectiveFrom.getTime()).toBeGreaterThanOrEqual(beforeCall.getTime());
      expect(effectiveFrom.getTime()).toBeLessThanOrEqual(afterCall.getTime());
    });
  });

  describe('relateEntities', () => {
    it('should create relation between entities', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: {
          success: true,
          fact: {
            fact_uid: '2001',
            lh_object_uid: '73',
            rel_type_uid: '5448',
            rh_object_uid: '87',
            effective_from: expect.any(String)
          }
        }
      });

      const factUid = await sdk.relateEntities('73', '5448', '87');

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        '73',
        '5448',
        '87',
        expect.objectContaining({
          effective_from: expect.any(String),
          collection_uid: '100',
        }),
        testScopeContext
      );
      expect(factUid).toBe('2001');
    });

    it('should support temporal metadata', async () => {
      const metadata = {
        effective_from: '2024-01-15T10:00:00Z'
      };

      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: { fact_uid: '2001', lh_object_uid: '73', rel_type_uid: '5448', rh_object_uid: '87' } }
      });

      await sdk.relateEntities('73', '5448', '87', metadata);

      const call = mockPortal.relate.mock.calls[0];
      const passedMetadata = call[4] as Partial<Fact>;

      expect(passedMetadata.effective_from).toBe('2024-01-15T10:00:00Z');
    });

    it('should auto-set effective_from to now if not provided', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: { fact_uid: '2001', lh_object_uid: '73', rel_type_uid: '5448', rh_object_uid: '87' } }
      });

      const beforeCall = new Date();
      await sdk.relateEntities('73', '5448', '87');
      const afterCall = new Date();

      const call = mockPortal.relate.mock.calls[0];
      const passedMetadata = call[4] as Partial<Fact>;
      const effectiveFrom = new Date(passedMetadata.effective_from!);

      expect(effectiveFrom.getTime()).toBeGreaterThanOrEqual(beforeCall.getTime());
      expect(effectiveFrom.getTime()).toBeLessThanOrEqual(afterCall.getTime());
    });

    it('should allow explicit effective_from to override default', async () => {
      const pastDate = '2020-01-01T00:00:00Z';

      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: { fact_uid: '2001', lh_object_uid: '73', rel_type_uid: '5448', rh_object_uid: '87' } }
      });

      await sdk.relateEntities('73', '5448', '87', { effective_from: pastDate });

      const call = mockPortal.relate.mock.calls[0];
      const passedMetadata = call[4] as Partial<Fact>;
      expect(passedMetadata.effective_from).toBe(pastDate);
    });
  });

  describe('submitFactBatch', () => {
    it('should submit multiple facts atomically', async () => {
      const facts: Fact[] = [
        { lh_object_uid: '73', rel_type_uid: '1225', rh_object_uid: '790123' },
        { lh_object_uid: '87', rel_type_uid: '1727', rh_object_uid: '553729' }
      ];

      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts,
        summary: {
          totalFacts: 2,
          byRelationType: { 1225: 1, 1727: 1 }
        }
      });

      const result = await sdk.submitFactBatch(facts);

      // Facts should have collection_uid auto-injected
      const expectedFacts = facts.map(f => ({ ...f, collection_uid: '100' }));
      expect(mockPortal.submitBatch).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        expectedFacts,
        testScopeContext
      );
      expect(result.success).toBe(true);
      expect(result.summary.totalFacts).toBe(2);
    });

    it('should handle empty batch gracefully', async () => {
      const result = await sdk.submitFactBatch([]);

      // Should not call Portal for empty batch
      expect(mockPortal.submitBatch).not.toHaveBeenCalled();

      // Should return success with empty result
      expect(result.success).toBe(true);
      expect(result.facts).toEqual([]);
      expect(result.summary.totalFacts).toBe(0);
      expect(result.summary.byRelationType).toEqual({});
    });
  });

  describe('unrelateEntities and deleteFact (#185, systema-relica#810)', () => {
    it('does nothing when no fact has the triple', async () => {
      mockPortal.unrelate.mockResolvedValue({
        success: false,
        error: 'No fact found with triple (1, 1146, 2)',
        statusCode: 200,
        data: { success: false, message: 'No fact found with triple (1, 1146, 2)' },
      });

      await expect(sdk.unrelateEntities('1', '1146', '2')).resolves.toBeUndefined();
    });

    it('throws with the matches when several facts share the triple', async () => {
      const matches = [
        { fact_uid: '11', lh_object_name: 'pump', rel_type_name: 'is a specialization of', rh_object_name: 'machine' },
        { fact_uid: '12', lh_object_name: 'pump', rel_type_name: 'is a specialization of', rh_object_name: 'machine' },
      ];
      mockPortal.unrelate.mockResolvedValue({
        success: false,
        error: '2 facts match (1, 1146, 2); delete the one you mean by its fact UID: 11, 12',
        statusCode: 200,
        data: { success: false, message: '2 facts match', matches },
      });

      const failure = await sdk.unrelateEntities('1', '1146', '2').catch((e) => e);

      expect(failure).toBeInstanceOf(PortalRequestError);
      expect(failure.body.matches).toEqual(matches);
      expect(failure.statusCode).toBe(200);
    });

    it('deleteFact deletes by fact UID and clears the cache', async () => {
      mockPortal.deleteFact.mockResolvedValue({ success: true, data: { success: true, fact_uid: '12' } });
      await mockCache.set('entity:1', { _uid: '1' });

      await sdk.deleteFact('12');

      expect(mockPortal.deleteFact).toHaveBeenCalledWith(TEST_USER_TOKEN, '12', testScopeContext);
      expect(await mockCache.get('entity:1')).toBeNull();
    });

    it('deleteFact throws with the status on a refusal', async () => {
      mockPortal.deleteFact.mockResolvedValue({ success: false, error: 'Fact 12 not found', statusCode: 404 });

      const failure = await sdk.deleteFact('12').catch((e) => e);

      expect(failure).toBeInstanceOf(PortalRequestError);
      expect(failure.statusCode).toBe(404);
    });
  });
});
