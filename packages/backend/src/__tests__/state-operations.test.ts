import { IBackendSDK, RelicaBackendSDK } from '../core/backend-sdk';
import { createMockPortalClient } from './mocks/portal-client.mock';
import { CacheAdapter, PubSubAdapter, EntityEvent } from '@corpus-relica/sdk-protocol';
import { Fact } from '@corpus-relica/sdk-protocol';
import { STATE_KIND } from './fixtures/kinds';
import { TEST_USER_TOKEN } from './fixtures/entities';

// Simple in-memory cache adapter for testing
class MockCacheAdapter implements CacheAdapter {
  private cache = new Map<string, any>();

  async get(key: string) {
    return this.cache.get(key) || null;
  }

  async set(key: string, value: any, ttl?: number) {
    this.cache.set(key, value);
  }

  async invalidate(entityUid: number) {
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

describe('State Management Operations', () => {
  const testScopeContext = {
    collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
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

  describe('createState', () => {
    it('should create empty state entity', async () => {
      // Mock kind lookup via getEntity resolution layer
      mockPortal.invokeMethod.mockResolvedValue({
        success: true,
        data: {
          createdFacts: [] as number[],
          deletedFacts: [] as number[],
          entities: [{ uid: STATE_KIND._uid, quintType: 'physicalObject' as const, nature: 'kind' as const, model: STATE_KIND }],
          facts: [],
        },
      } as any);

      // Mock batch submission
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: 1000001,
            lh_object_name: 'California',
            rel_type_uid: 1225,
            rel_type_name: 'is classified as',
            rh_object_uid: 790123,
            rh_object_name: 'state'
          }
        ],
        summary: {
          totalFacts: 1,
          byRelationType: { 1225: 1 }
        }
      });

      const stateUid = await sdk.createState('California');

      // Should call instantiateKind with STATE kind UID
      expect(mockPortal.submitBatch).toHaveBeenCalled();

      const facts = mockPortal.submitBatch.mock.calls[0][1] as Fact[];
      expect(facts).toContainEqual(
        expect.objectContaining({
          lh_object_name: 'California',
          rel_type_uid: 1225,   // IS_CLASSIFIED_AS
          rh_object_uid: 790123  // STATE kind
        })
      );

      expect(stateUid).toBe(1000001);
    });
  });

  describe('createAspect - Quantified', () => {
    it('should create quantified aspect with scalar kind and unit', async () => {
      // Mock scaffold response
      mockPortal.modelScaffold.mockResolvedValue({
        success: true,
        data: {
          facts: [
            {
              lh_object_uid: 1,
              rel_type_uid: 1225,
              rh_object_uid: 550464
            },
            {
              lh_object_uid: 1,
              rel_type_uid: 5025,
              rh_object_uid: 2
            },
            {
              lh_object_uid: 2,
              rel_type_uid: 1726,
              rh_object_uid: 928234,
              rh_object_name: '10',
              uom_uid: 920245
            }
          ]
        }
      });

      // Mock persist response
      mockPortal.modelPersist.mockResolvedValue({
        success: true,
        data: {
          created: [
            { lh_object_uid: 1000086 }
          ]
        }
      });

      const aspectUid = await sdk.createAspect(550464, {
        value: 10,
        scalarKind: 928234,  // rational number with two decimals
        unit: 920245         // cm
      });

      // Verify scaffold was called with spec and payload
      expect(mockPortal.modelScaffold).toHaveBeenCalled();

      const scaffoldCall = mockPortal.modelScaffold.mock.calls[0];
      const spec = scaffoldCall[1];
      const payload = scaffoldCall[2];

      // Verify spec has runtime-enriched type
      expect(spec._type).toEqual([1225, 550464]); // IS_CLASSIFIED_AS + width kind

      // Verify spec has value with scalar kind
      expect(spec.value._type).toEqual([1726, 928234]); // IS_A_QUALIFICATION_OF + scalar kind

      // Verify payload structure
      expect(payload.value.name).toBe('10.00'); // Formatted for rational number (2 decimal places)
      expect(payload.value.uom_uid).toBe(920245); // Unit UID
      expect(payload.value._uid).toBe(2); // Temp UID for value entity
      expect(payload._uid).toBe(1); // Temp UID for aspect

      // Verify persist was called with facts
      expect(mockPortal.modelPersist).toHaveBeenCalled();

      expect(aspectUid).toBe(1000086);
    });

    it('should handle coordinate values (displacement)', async () => {
      mockPortal.modelScaffold.mockResolvedValue({
        success: true,
        data: {
          facts: [
            {
              lh_object_uid: 1,
              rel_type_uid: 1225,
              rh_object_uid: 553729
            },
            {
              lh_object_uid: 1,
              rel_type_uid: 5025,
              rh_object_uid: 2
            },
            {
              lh_object_uid: 2,
              rh_object_name: '30,0,20'
            }
          ]
        }
      });

      mockPortal.modelPersist.mockResolvedValue({
        success: true,
        data: {
          created: [{ lh_object_uid: 1000086 }]
        }
      });

      const aspectUid = await sdk.createAspect(553729, {
        value: '30,0,20'
      });

      const scaffoldCall = mockPortal.modelScaffold.mock.calls[0];
      const payload = scaffoldCall[2];

      // Verify coordinate value as string in nested value object
      expect(payload.value.name).toBe('30,0,20');

      expect(aspectUid).toBe(1000086);
    });

    it('should create unit-less quantified aspect when scalarKind is not provided', async () => {
      mockPortal.modelScaffold.mockResolvedValue({
        success: true,
        data: {
          facts: [
            {
              lh_object_uid: 1,
              rel_type_uid: 1225,
              rh_object_uid: 550464
            },
            {
              lh_object_uid: 1,
              rel_type_uid: 5025,
              rh_object_uid: 2
            },
            {
              lh_object_uid: 2,
              rh_object_name: '42'
            }
          ]
        }
      });

      mockPortal.modelPersist.mockResolvedValue({
        success: true,
        data: {
          created: [{ lh_object_uid: 1000086 }]
        }
      });

      const aspectUid = await sdk.createAspect(550464, {
        value: 42
      });

      const scaffoldCall = mockPortal.modelScaffold.mock.calls[0];
      const spec = scaffoldCall[1];
      const payload = scaffoldCall[2];

      // Verify spec does NOT have scalar kind classification
      expect(spec.value._type).toBeUndefined();

      // Should only have _via and name._field for value without scalar kind
      expect(spec.value._via).toBe(5025); // HAS_ON_SCALE_AS_VALUE
      expect(spec.value.name._field).toBe('rh_object_name');

      // Verify payload structure
      expect(payload.value.name).toBe('42');
      expect(payload.value.uom_uid).toBeUndefined(); // No unit

      expect(aspectUid).toBe(1000086);
    });
  });

  describe('createAspect - Qualified', () => {
    it('should create qualified aspect via scaffold + relateEntities', async () => {
      // Scaffold creates bare aspect (no qualification in spec)
      mockPortal.modelScaffold.mockResolvedValue({
        success: true,
        data: {
          facts: [
            {
              lh_object_uid: 1,
              rel_type_uid: 1225,
              rh_object_uid: 123456
            },
          ]
        }
      });

      mockPortal.modelPersist.mockResolvedValue({
        success: true,
        data: {
          created: [{ lh_object_uid: 1000088 }]
        }
      });

      // relateEntities creates IS_QUALIFIED_AS relation to existing entity
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: {
          success: true,
          fact: { fact_uid: 9999, lh_object_uid: 1000088, rel_type_uid: 5020, rh_object_uid: 789 }
        }
      });

      const aspectUid = await sdk.createAspect(123456, {
        qualification: 789  // green UID
      });

      const scaffoldCall = mockPortal.modelScaffold.mock.calls[0];
      const spec = scaffoldCall[1];
      const payload = scaffoldCall[2];

      // Verify spec has runtime-enriched type
      expect(spec._type).toEqual([1225, 123456]); // IS_CLASSIFIED_AS + color kind

      // Qualified aspects don't include qualification in scaffold spec
      expect(spec.qualification).toBeUndefined();
      expect(spec.value).toBeUndefined();

      // Payload has no qualification (it's created via relateEntities)
      expect(payload.qualification).toBeUndefined();

      // Verify relateEntities was called with IS_QUALIFIED_AS
      expect(mockPortal.relate).toHaveBeenCalledWith(
        expect.any(String), // token
        1000088,            // aspect UID
        5020,               // IS_QUALIFIED_AS
        789,                // qualification UID (green)
        expect.objectContaining({ effective_from: expect.any(String) }), // metadata
        expect.anything()   // request context
      );

      expect(aspectUid).toBe(1000088);
    });
  });

  describe('addAspectToEntity', () => {
    it('should create 1727 relation (has as aspect)', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: {
          fact_uid: 2001,
          lh_object_uid: 87,
          rel_type_uid: 1727,
          rh_object_uid: 553729
        } }
      });

      const factUid = await sdk.addAspectToEntity(87, 553729);

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        87,      // entity UID (state)
        1727,    // HAS_AS_ASPECT
        553729,  // aspect UID (displacement)
        expect.objectContaining({
          effective_from: expect.any(String)
        }),
        testScopeContext
      );
      expect(factUid).toBe(2001);
    });

    it('should work with any entity, not just states', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: {
          fact_uid: 2002,
          lh_object_uid: 73,
          rel_type_uid: 1727,
          rh_object_uid: 550464
        } }
      });

      // Generic operation - can add aspect to any entity
      await sdk.addAspectToEntity(73, 550464);  // block + width

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        73,
        1727,
        550464,
        expect.any(Object),
        testScopeContext
      );
    });
  });

  describe('succeedState', () => {
    it('should create 1199 relation (is changed into)', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: {
          fact_uid: 3001,
          lh_object_uid: 87,
          rel_type_uid: 1199,
          rh_object_uid: 91
        } }
      });

      const factUid = await sdk.succeedState(87, 91);

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        87,    // old state UID
        1199,  // IS_CHANGED_INTO
        91,    // new state UID
        expect.objectContaining({
          effective_from: expect.any(String)
        }),
        testScopeContext
      );
      expect(factUid).toBe(3001);
    });
  });
});
