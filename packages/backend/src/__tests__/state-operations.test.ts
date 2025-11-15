import { RelicaBackendSDK } from '../core/backend-sdk';
import { createMockPortalClient } from './mocks/portal-client.mock';
import { CacheAdapter, PubSubAdapter, EntityEvent } from '@corpus-relica/sdk-protocol';
import { Fact, FactBatchResult } from '@corpus-relica/sdk-protocol';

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
  let sdk: RelicaBackendSDK;
  let mockPortal: ReturnType<typeof createMockPortalClient>;
  let mockCache: MockCacheAdapter;
  let mockPubSub: MockPubSubAdapter;

  beforeEach(() => {
    mockPortal = createMockPortalClient();
    mockCache = new MockCacheAdapter();
    mockPubSub = new MockPubSubAdapter();
    sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, {
      userToken: 'test-token',
      debug: false
    });
  });

  describe('createState', () => {
    it('should create empty state entity', async () => {
      // Mock kind lookup to get state kind name
      mockPortal.modelPull.mockResolvedValue({
        success: true,
        data: {
          result: {
            _uid: 790123,
            name: { value: 'state' }
          }
        }
      });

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
    it('should create quantified aspect with value and unit', async () => {
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: 1000086,
            rel_type_uid: 1225,
            rh_object_uid: 550464
          },
          {
            lh_object_uid: 1000086,
            rel_type_uid: 5025,
            rh_object_uid: 1000087
          },
          {
            lh_object_uid: 1000087,
            rel_type_uid: 1225,
            rh_object_uid: 920245,
            full_definition: '10'
          }
        ],
        summary: {
          totalFacts: 3,
          byRelationType: { 1225: 2, 5025: 1 }
        }
      });

      const aspectUid = await sdk.createAspect(550464, {
        value: 10,
        unit: 920245
      });

      expect(mockPortal.submitBatch).toHaveBeenCalled();

      const facts = mockPortal.submitBatch.mock.calls[0][1] as Fact[];

      // Fact 1: Aspect classified as width
      expect(facts).toContainEqual(
        expect.objectContaining({
          lh_object_uid: 1,  // Temp UID
          rel_type_uid: 1225,
          rh_object_uid: 550464
        })
      );

      // Fact 2: Aspect has value
      expect(facts).toContainEqual(
        expect.objectContaining({
          lh_object_uid: 1,  // Temp UID (aspect)
          rel_type_uid: 5025  // HAS_ON_SCALE_AS_VALUE
        })
      );

      // Fact 3: Value has unit and magnitude
      expect(facts.some((f: Fact) =>
        f.rel_type_uid === 1225 && f.full_definition === '10'
      )).toBe(true);

      expect(aspectUid).toBe(1000086);
    });

    it('should handle coordinate values (displacement)', async () => {
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: 1000086,
            rel_type_uid: 1225,
            rh_object_uid: 553729
          },
          {
            lh_object_uid: 1000086,
            rel_type_uid: 5025,
            rh_object_uid: 1000087
          },
          {
            lh_object_uid: 1000087,
            rel_type_uid: 1225,
            rh_object_uid: 920245,
            full_definition: '30,0,20'
          }
        ],
        summary: {
          totalFacts: 3,
          byRelationType: { 1225: 2, 5025: 1 }
        }
      });

      const aspectUid = await sdk.createAspect(553729, {
        value: '30,0,20'
      });

      const facts = mockPortal.submitBatch.mock.calls[0][1] as Fact[];
      expect(facts.some((f: Fact) =>
        f.full_definition === '30,0,20'
      )).toBe(true);

      expect(aspectUid).toBe(1000086);
    });

    it('should create unit-less quantified aspect when unit is not provided', async () => {
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: 1000086,
            rel_type_uid: 1225,
            rh_object_uid: 550464
          },
          {
            lh_object_uid: 1000086,
            rel_type_uid: 5025,
            rh_object_uid: 1000087
          },
          {
            lh_object_uid: 1000087,
            rel_type_uid: 0,  // Placeholder - no classification
            rh_object_uid: 0,  // Placeholder - no classification
            full_definition: '42'
          }
        ],
        summary: {
          totalFacts: 3,
          byRelationType: { 1225: 1, 5025: 1 }
        }
      });

      const aspectUid = await sdk.createAspect(550464, {
        value: 42
      });

      const facts = mockPortal.submitBatch.mock.calls[0][1] as Fact[];

      // Should NOT have unit classification fact
      const unitFacts = facts.filter((f: Fact) =>
        f.lh_object_uid === 2 && f.rel_type_uid === 1225
      );
      expect(unitFacts.length).toBe(0);

      // Should still have value with full_definition
      expect(facts.some((f: Fact) =>
        f.full_definition === '42'
      )).toBe(true);

      expect(aspectUid).toBe(1000086);
    });
  });

  describe('createAspect - Qualified', () => {
    it('should create qualified aspect', async () => {
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: 1000088,
            rel_type_uid: 1225,
            rh_object_uid: 123456
          },
          {
            lh_object_uid: 1000088,
            rel_type_uid: 5020,
            rh_object_uid: 789
          }
        ],
        summary: {
          totalFacts: 2,
          byRelationType: { 1225: 1, 5020: 1 }
        }
      });

      const aspectUid = await sdk.createAspect(123456, {
        qualification: 789  // green UID
      });

      const facts = mockPortal.submitBatch.mock.calls[0][1] as Fact[];

      // Fact 1: Aspect classified as color
      expect(facts).toContainEqual(
        expect.objectContaining({
          lh_object_uid: 1,  // Temp UID
          rel_type_uid: 1225,
          rh_object_uid: 123456
        })
      );

      // Fact 2: Aspect qualified by green
      expect(facts).toContainEqual(
        expect.objectContaining({
          lh_object_uid: 1,  // Temp UID
          rel_type_uid: 5020,  // IS_QUALIFIED_AS (verified UID)
          rh_object_uid: 789
        })
      );

      expect(aspectUid).toBe(1000088);
    });
  });

  describe('addAspectToEntity', () => {
    it('should create 1727 relation (has as aspect)', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        fact: {
          fact_uid: 2001,
          lh_object_uid: 87,
          rel_type_uid: 1727,
          rh_object_uid: 553729
        }
      });

      const factUid = await sdk.addAspectToEntity(87, 553729);

      expect(mockPortal.relate).toHaveBeenCalledWith(
        'test-token',
        87,      // entity UID (state)
        1727,    // HAS_AS_ASPECT
        553729,  // aspect UID (displacement)
        expect.objectContaining({
          effective_from: expect.any(String)
        })
      );
      expect(factUid).toBe(2001);
    });

    it('should work with any entity, not just states', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        fact: {
          fact_uid: 2002,
          lh_object_uid: 73,
          rel_type_uid: 1727,
          rh_object_uid: 550464
        }
      });

      // Generic operation - can add aspect to any entity
      await sdk.addAspectToEntity(73, 550464);  // block + width

      expect(mockPortal.relate).toHaveBeenCalledWith(
        'test-token',
        73,
        1727,
        550464,
        expect.any(Object)
      );
    });
  });

  describe('succeedState', () => {
    it('should create 1199 relation (is changed into)', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        fact: {
          fact_uid: 3001,
          lh_object_uid: 87,
          rel_type_uid: 1199,
          rh_object_uid: 91
        }
      });

      const factUid = await sdk.succeedState(87, 91);

      expect(mockPortal.relate).toHaveBeenCalledWith(
        'test-token',
        87,    // old state UID
        1199,  // IS_CHANGED_INTO
        91,    // new state UID
        expect.objectContaining({
          effective_from: expect.any(String)
        })
      );
      expect(factUid).toBe(3001);
    });
  });
});
