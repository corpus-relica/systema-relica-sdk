/**
 * Auth Context Tests
 *
 * Tests for request-scoped auth isolation via withToken()
 * and fail-closed behavior.
 *
 * Related: #103 (token poisoning fix), #100 (cache bleed — characterization test)
 */

import { RelicaBackendSDK, IBackendSDK } from '../core/backend-sdk';
import { PortalClient } from '../adapters/portal-client';
import { createMockPortalClient } from './mocks/portal-client.mock';
import {
  CacheAdapter,
  PubSubAdapter,
  EntityEvent,
  AuthenticationError,
} from '@corpus-relica/sdk-protocol';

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

describe('Auth Context', () => {
  let mockPortal: ReturnType<typeof createMockPortalClient>;
  let mockCache: MockCacheAdapter;
  let mockPubSub: MockPubSubAdapter;
  let sdk: RelicaBackendSDK;

  beforeEach(() => {
    mockPortal = createMockPortalClient();
    mockCache = new MockCacheAdapter();
    mockPubSub = new MockPubSubAdapter();
    sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, {
      debug: false,
    });
  });

  describe('withToken()', () => {
    it('should return an IBackendSDK instance', () => {
      const scoped = sdk.withToken('user-a-token');
      expect(scoped).toBeDefined();
      expect(scoped.get).toBeDefined();
      expect(scoped.withToken).toBeDefined();
      expect(scoped.physicalObjectOps).toBeDefined();
    });

    it('should use the scoped token for Portal calls', async () => {
      mockPortal.modelPull.mockResolvedValue({
        data: {
          result: { _uid: 123, name: { value: 'Test' }, _taxonomy: [] }
        }
      });

      const scoped = sdk.withToken('scoped-token-abc');
      await scoped.get(123);

      expect(mockPortal.modelPull).toHaveBeenCalledWith(
        'scoped-token-abc',
        123,
        undefined
      );
    });

    it('should isolate tokens between concurrent scoped instances', async () => {
      const tokenA = 'user-a-token';
      const tokenB = 'user-b-token';

      mockPortal.modelPull.mockResolvedValue({
        data: {
          result: { _uid: 100, name: { value: 'Entity' }, _taxonomy: [] }
        }
      });

      const scopedA = sdk.withToken(tokenA);
      const scopedB = sdk.withToken(tokenB);

      // Simulate concurrent requests
      await Promise.all([
        scopedA.get(100),
        scopedB.get(100),
      ]);

      const calls = mockPortal.modelPull.mock.calls;
      const tokensUsed = calls.map(call => call[0]);

      expect(tokensUsed).toContain(tokenA);
      expect(tokensUsed).toContain(tokenB);
    });

    it('should share cache adapter between scoped instances with same auth scope', async () => {
      const entityData = { _uid: 200, name: { value: 'Cached' }, _taxonomy: [] };

      mockPortal.modelPull.mockResolvedValue({
        data: { result: entityData }
      });

      // Fetch via scoped instance A — populates shared cache
      const scopedA = sdk.withToken('token-a', { userId: 'user-1' });
      await scopedA.get(200);

      // Fetch via scoped instance B with same auth scope — should hit cache
      const scopedB = sdk.withToken('token-a', { userId: 'user-1' });
      const result = await scopedB.get(200);

      expect(result).toEqual(entityData);
      // modelPull called only once — second call hit cache
      expect(mockPortal.modelPull).toHaveBeenCalledTimes(1);
    });

    it('should partition cache by user identity', async () => {
      const entityData = { _uid: 201, name: { value: 'Scoped Entity' }, _taxonomy: [] };
      mockPortal.modelPull.mockResolvedValue({ data: { result: entityData } });

      const scopedA = sdk.withToken('token-a', { userId: 'user-a' });
      const scopedB = sdk.withToken('token-b', { userId: 'user-b' });

      await scopedA.get(201);
      await scopedB.get(201);

      // Same UID fetched twice under different auth scopes
      expect(mockPortal.modelPull).toHaveBeenCalledTimes(2);
    });

    it('should partition cache by collection scope', async () => {
      const entityData = { _uid: 202, name: { value: 'Collection Scoped' }, _taxonomy: [] };
      mockPortal.modelPull.mockResolvedValue({ data: { result: entityData } });

      const scopedCollectionA = sdk.withToken('shared-token', {
        userId: 'same-user',
        collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
      });
      const scopedCollectionB = sdk.withToken('shared-token', {
        userId: 'same-user',
        collectionContext: { visibleCollections: [101], defaultCollectionId: 101 },
      });

      await scopedCollectionA.get(202);
      await scopedCollectionB.get(202);

      // Same user/token but different collection scope should not share cache
      expect(mockPortal.modelPull).toHaveBeenCalledTimes(2);
    });

    it('should propagate collection and environment context to Portal calls', async () => {
      mockPortal.modelPull.mockResolvedValue({
        data: { result: { _uid: 203, name: { value: 'Context Test' }, _taxonomy: [] } }
      });

      const scoped = sdk.withToken('scoped-token', {
        userId: 'user-ctx',
        collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
        environmentId: 'env-a',
      });

      await scoped.get(203);

      expect(mockPortal.modelPull).toHaveBeenCalledWith(
        'scoped-token',
        203,
        undefined,
        {
          collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
          environmentId: 'env-a',
        }
      );
    });

    it('should create independent domain operation instances', () => {
      const parentScoped = sdk.withToken('parent-token');
      const scoped = sdk.withToken('scoped-token');

      // Access domain ops on both
      const parentOps = parentScoped.physicalObjectOps;
      const scopedOps = scoped.physicalObjectOps;

      // They should be different instances
      expect(parentOps).not.toBe(scopedOps);
    });

    it('should resolve auth context with scoped token', () => {
      const scoped = sdk.withToken('my-scoped-token');
      const authContext = scoped._resolveAuthContext();

      expect(authContext.token).toBe('my-scoped-token');
    });

    it('should preserve existing scope metadata when re-scoping from a scoped instance', async () => {
      mockPortal.modelPull.mockResolvedValue({
        data: { result: { _uid: 204, name: { value: 'Chained Scope' }, _taxonomy: [] } }
      });

      const firstScope = sdk.withToken('token-a', {
        userId: 'user-a',
        collectionContext: { visibleCollections: [10, 11], defaultCollectionId: 10 },
        environmentId: 'env-a',
      });

      const chainedScope = firstScope.withToken('token-b');
      await chainedScope.get(204);

      expect(mockPortal.modelPull).toHaveBeenCalledWith(
        'token-b',
        204,
        undefined,
        {
          collectionContext: { visibleCollections: [10, 11], defaultCollectionId: 10 },
          environmentId: 'env-a',
        }
      );

      expect(chainedScope._resolveAuthContext()).toMatchObject({
        token: 'token-b',
        userId: 'user-a',
        collectionContext: { visibleCollections: [10, 11], defaultCollectionId: 10 },
        environmentId: 'env-a',
      });
    });
  });

  describe('fail-closed behavior', () => {
    it('should throw AuthenticationError when no token is set', () => {
      // SDK created without scoped auth context
      expect(() => sdk._resolveAuthContext()).toThrow(AuthenticationError);
    });

    it('should throw on get() without token even if portal has apiToken', async () => {
      // The SDK has no user token — ensureToken() must throw even when
      // the underlying portal client has an app-level apiToken configured.
      const portalWithApiToken = new PortalClient({
        baseUrl: 'http://localhost:9999',
        apiToken: 'service-token',
      });

      const modelPullSpy = jest.spyOn(portalWithApiToken, 'modelPull');
      const sdkWithoutUserToken = new RelicaBackendSDK(
        portalWithApiToken,
        mockCache,
        mockPubSub
      );

      await expect(sdkWithoutUserToken.get(123)).rejects.toThrow(AuthenticationError);
      await expect(sdkWithoutUserToken.get(123)).rejects.toThrow(
        'User authentication required for data access'
      );
      expect(modelPullSpy).not.toHaveBeenCalled();
    });

    it('should throw AuthenticationError with correct code property', async () => {
      try {
        sdk._resolveAuthContext();
        fail('Expected AuthenticationError to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(AuthenticationError);
        expect((error as AuthenticationError).code).toBe('AUTHENTICATION_REQUIRED');
      }
    });

    it('should throw AuthenticationError for direct PortalClient data call without user token', async () => {
      const portalWithApiToken = new PortalClient({
        baseUrl: 'http://localhost:9999',
        apiToken: 'service-token',
      });

      await expect(
        portalWithApiToken.modelPull(undefined as any, 123, undefined)
      ).rejects.toThrow(AuthenticationError);
      await expect(
        portalWithApiToken.modelPull(undefined as any, 123, undefined)
      ).rejects.toThrow('User authentication required for data access');
    });

    it('should throw AuthenticationError for validateToken without explicit token', async () => {
      const portalWithApiToken = new PortalClient({
        baseUrl: 'http://localhost:9999',
        apiToken: 'service-token',
      });

      await expect(
        portalWithApiToken.validateToken(undefined as any)
      ).rejects.toThrow(AuthenticationError);
    });
  });

  describe('cache scoping (#100)', () => {
    it('should not serve cached data across different user tokens', async () => {
      // Regression test for #100:
      // cache keys must include auth scope so user B does not receive user A's cached data.

      const entityData = { _uid: 500, name: { value: 'Shared Entity' }, _taxonomy: [] };

      mockPortal.modelPull.mockResolvedValue({
        data: { result: entityData }
      });

      // User A fetches entity — populates cache
      const scopedA = sdk.withToken('user-a-token');
      const resultA = await scopedA.get(500);

      // User B fetches same entity — should NOT hit User A's cached key
      const scopedB = sdk.withToken('user-b-token');
      const resultB = await scopedB.get(500);

      // Both get same logical data, but through isolated cache scopes
      expect(resultA).toEqual(resultB);

      // Portal called once per auth scope
      expect(mockPortal.modelPull).toHaveBeenCalledTimes(2);
      expect(mockPortal.modelPull).toHaveBeenCalledWith('user-a-token', 500, undefined);
      expect(mockPortal.modelPull).toHaveBeenCalledWith('user-b-token', 500, undefined);
    });
  });

  describe('token refresh lifecycle (#99)', () => {
    it('should invoke tokenProvider and retry request on auth failure response', async () => {
      const refreshedToken = 'fresh-token-123';
      const tokenProvider = jest.fn(async () => refreshedToken);
      const entityData = { _uid: 700, name: { value: 'Refreshed Entity' }, _taxonomy: [] };

      mockPortal.modelPull
        .mockResolvedValueOnce({ success: false, error: 'Unauthorized' })
        .mockResolvedValueOnce({ data: { result: entityData } });

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken('stale-token-abc');

      const result = await scoped.get(700);

      expect(result).toEqual(entityData);
      expect(tokenProvider).toHaveBeenCalledTimes(1);
      expect(mockPortal.modelPull).toHaveBeenNthCalledWith(1, 'stale-token-abc', 700, undefined, undefined);
      expect(mockPortal.modelPull).toHaveBeenNthCalledWith(2, refreshedToken, 700, undefined, undefined);
      expect(scoped._resolveAuthContext().token).toBe(refreshedToken);
    });

    it('should invoke tokenProvider and retry request on thrown auth failure', async () => {
      const refreshedToken = 'fresh-token-456';
      const tokenProvider = jest.fn(async () => refreshedToken);
      const entityData = { _uid: 701, name: { value: 'Retry Entity' }, _taxonomy: [] };

      mockPortal.modelPull
        .mockRejectedValueOnce(new Error('401 Unauthorized'))
        .mockResolvedValueOnce({ data: { result: entityData } });

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken('stale-token-def');

      const result = await scoped.get(701);

      expect(result).toEqual(entityData);
      expect(tokenProvider).toHaveBeenCalledTimes(1);
      expect(mockPortal.modelPull).toHaveBeenNthCalledWith(1, 'stale-token-def', 701, undefined, undefined);
      expect(mockPortal.modelPull).toHaveBeenNthCalledWith(2, refreshedToken, 701, undefined, undefined);
      expect(scoped._resolveAuthContext().token).toBe(refreshedToken);
    });

    it('should surface error when tokenProvider fails', async () => {
      const tokenProvider = jest.fn(async () => {
        throw new Error('refresh failed');
      });

      mockPortal.modelPull.mockResolvedValueOnce({ success: false, error: 'Unauthorized' });

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken('stale-token-ghi');

      await expect(scoped.get(702)).rejects.toThrow('refresh failed');
      expect(tokenProvider).toHaveBeenCalledTimes(1);
    });
  });
});
