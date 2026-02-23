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

    it('should share cache adapter between parent and scoped instances', async () => {
      const entityData = { _uid: 200, name: { value: 'Cached' }, _taxonomy: [] };

      mockPortal.modelPull.mockResolvedValue({
        data: { result: entityData }
      });

      // Fetch via scoped instance A — populates shared cache
      const scopedA = sdk.withToken('token-a');
      await scopedA.get(200);

      // Fetch via scoped instance B — should hit cache (same cache adapter)
      const scopedB = sdk.withToken('token-b');
      const result = await scopedB.get(200);

      expect(result).toEqual(entityData);
      // modelPull called only once — second call hit cache
      expect(mockPortal.modelPull).toHaveBeenCalledTimes(1);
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

  describe('cache bleed characterization (#100)', () => {
    it('should serve cached data regardless of which token fetched it', async () => {
      // This test documents the known limitation that cache keys
      // are entity:${uid}:${specHash} — NOT user-scoped.
      // Tracked in #100 for resolution.

      const entityData = { _uid: 500, name: { value: 'Shared Entity' }, _taxonomy: [] };

      mockPortal.modelPull.mockResolvedValue({
        data: { result: entityData }
      });

      // User A fetches entity — populates cache
      const scopedA = sdk.withToken('user-a-token');
      const resultA = await scopedA.get(500);

      // User B fetches same entity — gets cached result (User A's fetch)
      const scopedB = sdk.withToken('user-b-token');
      const resultB = await scopedB.get(500);

      // Both get the same data — cache is shared
      expect(resultA).toEqual(resultB);

      // Portal was only called once (by User A)
      expect(mockPortal.modelPull).toHaveBeenCalledTimes(1);
      expect(mockPortal.modelPull).toHaveBeenCalledWith('user-a-token', 500, undefined);

      // CHARACTERIZATION: User B's request did NOT hit Portal with their token.
      // If this entity had user-scoped visibility, User B would see User A's data.
      // This is the cache bleed issue tracked in #100.
    });
  });
});
