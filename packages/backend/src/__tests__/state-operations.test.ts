import { IBackendSDK, RelicaBackendSDK } from '../core/backend-sdk';
import { createMockPortalClient } from './mocks/portal-client.mock';
import { CacheAdapter, PubSubAdapter, EntityEvent } from '@corpus-relica/sdk-protocol';
import { Fact } from '@corpus-relica/sdk-protocol';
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

describe('State Management Operations', () => {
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

  describe('createState', () => {
    it('should create empty state entity', async () => {
      // Mock kind lookup via getEntity resolution layer
      mockPortal.invokeMethod.mockResolvedValue({
        createdFacts: [],
        deletedFacts: [],
        entities: [{ uid: STATE_KIND._uid, quintType: 'physicalObject', nature: 'kind', model: STATE_KIND }],
        facts: [],
      });

      // Mock batch submission
      mockPortal.submitBatch.mockResolvedValue({
        success: true,
        facts: [
          {
            lh_object_uid: '1000001',
            lh_object_name: 'California',
            rel_type_uid: '1225',
            rel_type_name: 'is classified as',
            rh_object_uid: '790123',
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
          rel_type_uid: '1225',   // IS_CLASSIFIED_AS
          rh_object_uid: '790123'  // STATE kind
        })
      );

      expect(stateUid).toBe('1000001');
    });
  });

  describe('createAspect - Quantified', () => {
    const SCAFFOLDED = {
      success: true,
      data: { facts: [{ lh_object_uid: '1', rel_type_uid: '1225', rh_object_uid: '550464' }] },
    };
    const PERSISTED = { success: true, data: { created: [{ lh_object_uid: '1000086' }] } };
    const NO_FACTS = { success: true, data: { facts: [], totalCount: 0 } };

    beforeEach(() => {
      mockPortal.modelScaffold.mockResolvedValue(SCAFFOLDED);
      mockPortal.modelPersist.mockResolvedValue(PERSISTED);
      mockPortal.queryExecute.mockResolvedValue(NO_FACTS);
      mockPortal.relate.mockResolvedValue({ success: true, data: { success: true, fact: { fact_uid: '2001' } } } as any);
    });

    it("gives a new number its # UID and kind from how it is written (MDR-003)", async () => {
      const aspectUid = await sdk.createAspect('550464', { value: '3.40', unit: '920245' });

      expect(mockPortal.queryExecute.mock.calls[0][1]).toBe('#340E-2 > =1726 > ?1');
      const [, spec, payload] = mockPortal.modelScaffold.mock.calls[0];
      expect(spec._type).toEqual(['1225', '550464']);
      expect(spec.value._via).toBe('5025');
      expect(spec.value._type).toEqual(['1726', '928234']);
      expect(payload._uid).toBe('1');
      expect(payload.value).toEqual({ _uid: '#340E-2', name: '3.40', uom_uid: '920245' });
      expect(mockPortal.relate).not.toHaveBeenCalled();
      expect(aspectUid).toBe('1000086');
    });

    it('writes a JS number with the decimals its scalar kind fixes', async () => {
      await sdk.createAspect('550464', { value: 10, scalarKind: '928234', unit: '920245' });

      const [, spec, payload] = mockPortal.modelScaffold.mock.calls[0];
      expect(spec.value._type).toEqual(['1726', '928234']);
      expect(payload.value.name).toBe('10.00');
      expect(payload.value._uid).toBe('#1000E-2');
    });

    it('links a number someone already classified instead of classifying it again', async () => {
      mockPortal.queryExecute.mockResolvedValue({
        success: true,
        data: { facts: [{ lh_object_uid: '#42', rel_type_uid: '1726', rh_object_uid: '920245' }], totalCount: 1 },
      });

      await sdk.createAspect('550464', { value: 42, unit: '920245' });

      const [, spec, payload] = mockPortal.modelScaffold.mock.calls[0];
      expect(spec.value).toBeUndefined();
      expect(payload.value).toBeUndefined();
      const [, lh, rel, rh, extra] = mockPortal.relate.mock.calls[0];
      expect([lh, rel, rh]).toEqual(['1000086', '5025', '#42']);
      expect(extra).toEqual(expect.objectContaining({ uom_uid: '920245' }));
    });

    it('refuses a number written another way, and one whose kind is not the scalar kind', async () => {
      for (const value of ['+3', '.5', '5.', '007', '1,000', '1e6']) {
        await expect(sdk.createAspect('550464', { value })).rejects.toThrow("isn't a number as written");
      }
      await expect(sdk.createAspect('550464', { value: '10', scalarKind: '928234' })).rejects.toThrow(
        'is a value of 920245, not 928234'
      );
      await expect(sdk.createAspect('550464', { value: 10.567, scalarKind: '928234' })).rejects.toThrow(
        'not 928234'
      );
      expect(mockPortal.modelScaffold).not.toHaveBeenCalled();
    });

    it('writes a value that is no number (a displacement) as a new value named by its text', async () => {
      await sdk.createAspect('553729', { value: '30,0,20' });

      const [, spec, payload] = mockPortal.modelScaffold.mock.calls[0];
      expect(spec.value._via).toBe('5025');
      expect(spec.value._type).toBeUndefined();
      expect(payload.value).toEqual({ _uid: '2', name: '30,0,20' });
      expect(mockPortal.queryExecute).not.toHaveBeenCalled();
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
              lh_object_uid: '1',
              rel_type_uid: '1225',
              rh_object_uid: '123456'
            },
          ]
        }
      });

      mockPortal.modelPersist.mockResolvedValue({
        success: true,
        data: {
          created: [{ lh_object_uid: '1000088' }]
        }
      });

      // relateEntities creates IS_QUALIFIED_AS relation to existing entity
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: {
          success: true,
          fact: { fact_uid: '9999', lh_object_uid: '1000088', rel_type_uid: '5020', rh_object_uid: '789' }
        }
      });

      const aspectUid = await sdk.createAspect('123456', {
        qualification: '789'  // green UID
      });

      const scaffoldCall = mockPortal.modelScaffold.mock.calls[0];
      const spec = scaffoldCall[1];
      const payload = scaffoldCall[2];

      // Verify spec has runtime-enriched type
      expect(spec._type).toEqual(['1225', '123456']); // IS_CLASSIFIED_AS + color kind

      // Qualified aspects don't include qualification in scaffold spec
      expect(spec.qualification).toBeUndefined();
      expect(spec.value).toBeUndefined();

      // Payload has no qualification (it's created via relateEntities)
      expect(payload.qualification).toBeUndefined();

      // Verify relateEntities was called with IS_QUALIFIED_AS
      expect(mockPortal.relate).toHaveBeenCalledWith(
        expect.any(String), // token
        '1000088',            // aspect UID
        '5020',               // IS_QUALIFIED_AS
        '789',                // qualification UID (green)
        expect.objectContaining({ effective_from: expect.any(String) }), // metadata
        expect.anything()   // request context
      );

      expect(aspectUid).toBe('1000088');
    });
  });

  describe('addAspectToEntity', () => {
    it('should create 1727 relation (has as aspect)', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: {
          fact_uid: '2001',
          lh_object_uid: '87',
          rel_type_uid: '1727',
          rh_object_uid: '553729'
        } }
      });

      const factUid = await sdk.addAspectToEntity('87', '553729');

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        '87',      // entity UID (state)
        '1727',    // HAS_AS_ASPECT
        '553729',  // aspect UID (displacement)
        expect.objectContaining({
          effective_from: expect.any(String)
        }),
        testScopeContext
      );
      expect(factUid).toBe('2001');
    });

    it('should work with any entity, not just states', async () => {
      mockPortal.relate.mockResolvedValue({
        success: true,
        data: { success: true, fact: {
          fact_uid: '2002',
          lh_object_uid: '73',
          rel_type_uid: '1727',
          rh_object_uid: '550464'
        } }
      });

      // Generic operation - can add aspect to any entity
      await sdk.addAspectToEntity('73', '550464');  // block + width

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        '73',
        '1727',
        '550464',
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
          fact_uid: '3001',
          lh_object_uid: '87',
          rel_type_uid: '1199',
          rh_object_uid: '91'
        } }
      });

      const factUid = await sdk.succeedState('87', '91');

      expect(mockPortal.relate).toHaveBeenCalledWith(
        TEST_USER_TOKEN,
        '87',    // old state UID
        '1199',  // IS_CHANGED_INTO
        '91',    // new state UID
        expect.objectContaining({
          effective_from: expect.any(String)
        }),
        testScopeContext
      );
      expect(factUid).toBe('3001');
    });
  });
});
