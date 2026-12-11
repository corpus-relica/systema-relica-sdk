/**
 * Auth Context Tests
 *
 * Tests for request-scoped auth isolation via withToken()
 * and fail-closed behavior.
 *
 * Related: #103 (token poisoning fix), #100 (cache bleed regression), #106 (token-owned session context)
 */

import { RelicaBackendSDK, IBackendSDK } from '../core/backend-sdk';
import { PortalClient } from '../adapters/portal-client';
import { createMockPortalClient } from './mocks/portal-client.mock';
import { createTestJwtToken, createJwtTokenFromPayload } from './utils/auth-token';
import {
  CacheAdapter,
  PubSubAdapter,
  EntityEvent,
  AuthenticationError,
  MethodInvokeError,
  MethodInvokeResult,
} from '@corpus-relica/sdk-protocol';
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

const scopedContext = {
  collectionContext: { visibleCollections: ['100', '101'], defaultCollectionId: '100' },
  environmentId: 'env-a',
};

function createScopedToken(overrides: {
  userId?: string;
  sub?: string;
  defaultCollectionId?: Uid;
  visibleCollections?: Uid[];
  environmentId?: string;
} = {}): string {
  return createTestJwtToken({
    userId: overrides.userId ?? 'user-a',
    sub: overrides.sub,
    defaultCollectionId: overrides.defaultCollectionId ?? '100',
    visibleCollections: overrides.visibleCollections ?? ['100', '101'],
    environmentId: overrides.environmentId ?? 'env-a',
  });
}

/** Helper: wrap EntityData in invokeMethod('getEntity') response format */
function makeGetEntityResponse(data: any): MethodInvokeResult {
  return {
    createdFacts: [],
    deletedFacts: [],
    entities: [{ uid: data._uid, quintType: 'physicalObject', nature: 'individual', model: data }],
    facts: [],
  };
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
      const scoped = sdk.withToken(createScopedToken());
      expect(scoped).toBeDefined();
      expect(scoped.get).toBeDefined();
      expect(scoped.withToken).toBeDefined();
      expect(scoped.physicalObjectOps).toBeDefined();
    });

    it('should use the scoped token and token-derived context for Portal calls', async () => {
      mockPortal.invokeMethod.mockResolvedValue(
        makeGetEntityResponse({ _uid: '123', name: { value: 'Test' }, _taxonomy: [] })
      );

      const token = createScopedToken();
      const scoped = sdk.withToken(token);
      await scoped.get('123');

      expect(mockPortal.invokeMethod).toHaveBeenCalledWith(
        token,
        '123',
        'getEntity',
        {},
        scopedContext,
        undefined
      );
    });

    it('should ignore app-supplied collection options and use token claims as source of truth', async () => {
      mockPortal.invokeMethod.mockResolvedValue(
        makeGetEntityResponse({ _uid: '124', name: { value: 'Token Scope Wins' }, _taxonomy: [] })
      );

      const token = createScopedToken({
        defaultCollectionId: '100',
        visibleCollections: ['100', '101'],
        environmentId: 'env-a',
      });

      const scoped = sdk.withToken(token, {
        collectionContext: { visibleCollections: ['999'], defaultCollectionId: '999' },
        environmentId: 'env-z',
      });

      await scoped.get('124');
      expect(mockPortal.invokeMethod).toHaveBeenCalledWith(
        token,
        '124',
        'getEntity',
        {},
        scopedContext,
        undefined
      );
    });

    it('should share cache adapter between scoped instances with same auth scope', async () => {
      const entityData = { _uid: '200', name: { value: 'Cached' }, _taxonomy: [] };
      mockPortal.invokeMethod.mockResolvedValue(makeGetEntityResponse(entityData));

      const token = createScopedToken({ userId: 'user-1' });
      const scopedA = sdk.withToken(token);
      await scopedA.get('200');

      const scopedB = sdk.withToken(token);
      const result = await scopedB.get('200');

      expect(result).toEqual(entityData);
      expect(mockPortal.invokeMethod).toHaveBeenCalledTimes(1);
    });

    it('should partition cache by user identity', async () => {
      const entityData = { _uid: '201', name: { value: 'Scoped Entity' }, _taxonomy: [] };
      mockPortal.invokeMethod.mockResolvedValue(makeGetEntityResponse(entityData));

      const tokenA = createScopedToken({ userId: 'user-a' });
      const tokenB = createScopedToken({ userId: 'user-b' });
      const scopedA = sdk.withToken(tokenA);
      const scopedB = sdk.withToken(tokenB);

      await scopedA.get('201');
      await scopedB.get('201');

      expect(mockPortal.invokeMethod).toHaveBeenCalledTimes(2);
    });

    it('should partition cache by collection scope', async () => {
      const entityData = { _uid: '202', name: { value: 'Collection Scoped' }, _taxonomy: [] };
      mockPortal.invokeMethod.mockResolvedValue(makeGetEntityResponse(entityData));

      const scopedCollectionA = sdk.withToken(createScopedToken({
        userId: 'same-user',
        defaultCollectionId: '100',
        visibleCollections: ['100'],
      }));
      const scopedCollectionB = sdk.withToken(createScopedToken({
        userId: 'same-user',
        defaultCollectionId: '101',
        visibleCollections: ['101'],
      }));

      await scopedCollectionA.get('202');
      await scopedCollectionB.get('202');

      expect(mockPortal.invokeMethod).toHaveBeenCalledTimes(2);
    });

    it('should expose collection read APIs for UI access', () => {
      const scoped = sdk.withToken(createScopedToken({
        defaultCollectionId: '555',
        visibleCollections: ['555', '556'],
        environmentId: 'env-read',
      }));

      expect(scoped.getDefaultCollectionId()).toBe('555');
      expect(scoped.getVisibleCollections()).toEqual(['555', '556']);
      expect(scoped.getEnvironmentId()).toBe('env-read');
      expect(scoped.getSessionContext()).toEqual({
        userId: 'user-a',
        collectionContext: { visibleCollections: ['555', '556'], defaultCollectionId: '555' },
        environmentId: 'env-read',
      });
    });

    it('should create independent domain operation instances', () => {
      const parentScoped = sdk.withToken(createScopedToken({ userId: 'parent' }));
      const scoped = sdk.withToken(createScopedToken({ userId: 'child' }));

      const parentOps = parentScoped.physicalObjectOps;
      const scopedOps = scoped.physicalObjectOps;

      expect(parentOps).not.toBe(scopedOps);
    });

    it('should preserve existing user identity when re-scoping to a token without user claim', () => {
      const firstScope = sdk.withToken(createScopedToken({ userId: 'user-a' }));
      const tokenWithoutUserIdentity = createScopedToken({ userId: undefined, sub: undefined });

      const chainedScope = firstScope.withToken(tokenWithoutUserIdentity);
      const authContext = chainedScope._resolveAuthContext();

      expect(authContext.userId).toBe('user-a');
      expect(authContext.collectionContext).toEqual({ visibleCollections: ['100', '101'], defaultCollectionId: '100' });
      expect(authContext.environmentId).toBe('env-a');
    });
  });

  describe('context propagation contract', () => {
    it('should propagate collection and environment context for all Portal methods', async () => {
      const scoped = sdk.withToken(createScopedToken());
      const token = scoped._resolveAuthContext().token;

      await scoped.portal.modelPull(token, '1', undefined);
      await scoped.portal.classified(token, '2');
      await scoped.portal.modelScaffold(token, { spec: true }, { payload: true });
      await scoped.portal.modelPersist(token, []);
      await scoped.portal.deleteEntities(token, ['1', '2']);
      await scoped.portal.relate(token, '1', '2', '3', { effective_from: '2024-01-01T00:00:00Z' });
      await scoped.portal.unrelate(token, '1', '2', '3');
      await scoped.portal.submitBatch(token, []);
      await scoped.portal.subtypes(token, '2');
      await scoped.portal.queryExecute(token, '1.? > 1726 > 1733');

      expect(mockPortal.modelPull).toHaveBeenCalledWith(token, '1', undefined, scopedContext);
      expect(mockPortal.classified).toHaveBeenCalledWith(token, '2', scopedContext);
      expect(mockPortal.modelScaffold).toHaveBeenCalledWith(token, { spec: true }, { payload: true }, scopedContext);
      expect(mockPortal.modelPersist).toHaveBeenCalledWith(token, [], scopedContext);
      expect(mockPortal.deleteEntities).toHaveBeenCalledWith(token, ['1', '2'], scopedContext);
      expect(mockPortal.relate).toHaveBeenCalledWith(
        token,
        '1',
        '2',
        '3',
        { effective_from: '2024-01-01T00:00:00Z' },
        scopedContext
      );
      expect(mockPortal.unrelate).toHaveBeenCalledWith(token, '1', '2', '3', undefined, scopedContext);
      expect(mockPortal.submitBatch).toHaveBeenCalledWith(token, [], scopedContext);
      expect(mockPortal.subtypes).toHaveBeenCalledWith(token, '2', scopedContext);
      expect(mockPortal.queryExecute).toHaveBeenCalledWith(token, '1.? > 1726 > 1733', undefined, scopedContext);
    });
  });

  describe('fail-closed behavior', () => {
    it('should throw AuthenticationError when no token is set', () => {
      expect(() => sdk._resolveAuthContext()).toThrow(AuthenticationError);
    });

    it('should throw on get() without token even if portal has apiToken', async () => {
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

      await expect(sdkWithoutUserToken.get('123')).rejects.toThrow(AuthenticationError);
      await expect(sdkWithoutUserToken.get('123')).rejects.toThrow('User authentication required for data access');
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

    it('should reject non-JWT tokens', () => {
      expect(() => sdk.withToken('not-a-jwt')).toThrow(AuthenticationError);
      expect(() => sdk.withToken('not-a-jwt')).toThrow('must be a JWT');
    });

    it('should reject token without defaultCollectionId claim', () => {
      const token = createJwtTokenFromPayload({ visibleCollections: ['100'] });
      expect(() => sdk.withToken(token)).toThrow(AuthenticationError);
      expect(() => sdk.withToken(token)).toThrow('defaultCollectionId');
    });

    it('should reject token without visibleCollections claim', () => {
      const token = createJwtTokenFromPayload({ defaultCollectionId: '100' });
      expect(() => sdk.withToken(token)).toThrow(AuthenticationError);
      expect(() => sdk.withToken(token)).toThrow('visibleCollections');
    });

    it('should reject collection claims written as numbers (#36)', () => {
      // Portal's scope claims are UID text since systema-relica-public#32; a
      // number is a token from an older Portal, never read as a UID.
      expect(() =>
        sdk.withToken(createJwtTokenFromPayload({ defaultCollectionId: 100, visibleCollections: [100], environmentId: 'env-a' }))
      ).toThrow('defaultCollectionId');
    });

    it('should read collection claims as UID text (#36)', () => {
      const token = createJwtTokenFromPayload({
        defaultCollectionId: '1000000007',
        visibleCollections: ['1049', '1000000007'],
        environmentId: 'env-a',
      });
      expect(() => sdk.withToken(token)).not.toThrow();
    });

    it('should reject token when defaultCollectionId is outside visibleCollections', () => {
      const token = createJwtTokenFromPayload({
        defaultCollectionId: '100',
        visibleCollections: ['101', '102'],
      });

      expect(() => sdk.withToken(token)).toThrow(AuthenticationError);
      expect(() => sdk.withToken(token)).toThrow('defaultCollectionId must be included in visibleCollections');
    });

    it('should reject token without environmentId claim', () => {
      const token = createJwtTokenFromPayload({
        defaultCollectionId: '100',
        visibleCollections: ['100', '101'],
      });

      expect(() => sdk.withToken(token)).toThrow(AuthenticationError);
      expect(() => sdk.withToken(token)).toThrow('environmentId');
    });

    it('should throw AuthenticationError for direct PortalClient data call without user token', async () => {
      const portalWithApiToken = new PortalClient({
        baseUrl: 'http://localhost:9999',
        apiToken: 'service-token',
      });

      await expect(
        portalWithApiToken.modelPull(undefined as any, '123', undefined)
      ).rejects.toThrow(AuthenticationError);
      await expect(
        portalWithApiToken.modelPull(undefined as any, '123', undefined)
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
      const entityData = { _uid: '500', name: { value: 'Shared Entity' }, _taxonomy: [] };

      mockPortal.invokeMethod.mockResolvedValue(makeGetEntityResponse(entityData));

      const tokenA = createScopedToken({ userId: 'user-a' });
      const tokenB = createScopedToken({ userId: 'user-b' });
      const scopedA = sdk.withToken(tokenA);
      const resultA = await scopedA.get('500');

      const scopedB = sdk.withToken(tokenB);
      const resultB = await scopedB.get('500');

      expect(resultA).toEqual(resultB);
      expect(mockPortal.invokeMethod).toHaveBeenCalledTimes(2);
      expect(mockPortal.invokeMethod).toHaveBeenCalledWith(tokenA, '500', 'getEntity', {}, scopedContext, undefined);
      expect(mockPortal.invokeMethod).toHaveBeenCalledWith(tokenB, '500', 'getEntity', {}, scopedContext, undefined);
    });
  });

  describe('token refresh lifecycle (#99)', () => {
    it('should invoke tokenProvider, replace in-memory scope, and retry request on a refused 401', async () => {
      const staleToken = createScopedToken({
        userId: 'user-refresh',
        defaultCollectionId: '100',
        visibleCollections: ['100', '101'],
        environmentId: 'env-a',
      });
      const refreshedToken = createScopedToken({
        userId: 'user-refresh',
        defaultCollectionId: '200',
        visibleCollections: ['200', '201'],
        environmentId: 'env-b',
      });
      const tokenProvider = jest.fn(async () => refreshedToken);
      const entityData = { _uid: '700', name: { value: 'Refreshed Entity' }, _taxonomy: [] };

      mockPortal.invokeMethod
        .mockRejectedValueOnce(new MethodInvokeError('Unauthorized', 'getEntity', '700', 401))
        .mockResolvedValueOnce(makeGetEntityResponse(entityData));

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken(staleToken);

      const result = await scoped.get('700');

      expect(result).toEqual(entityData);
      expect(tokenProvider).toHaveBeenCalledTimes(1);
      expect(mockPortal.invokeMethod).toHaveBeenNthCalledWith(1, staleToken, '700', 'getEntity', {}, {
        collectionContext: { visibleCollections: ['100', '101'], defaultCollectionId: '100' },
        environmentId: 'env-a',
      }, undefined);
      expect(mockPortal.invokeMethod).toHaveBeenNthCalledWith(2, refreshedToken, '700', 'getEntity', {}, {
        collectionContext: { visibleCollections: ['200', '201'], defaultCollectionId: '200' },
        environmentId: 'env-b',
      }, undefined);
      expect(scoped._resolveAuthContext().token).toBe(refreshedToken);
      expect(scoped.getDefaultCollectionId()).toBe('200');
      expect(scoped.getVisibleCollections()).toEqual(['200', '201']);
    });

    it('should invoke tokenProvider and retry request on thrown auth failure', async () => {
      const staleToken = createScopedToken({ userId: 'user-retry' });
      const refreshedToken = createScopedToken({
        userId: 'user-retry',
        defaultCollectionId: '300',
        visibleCollections: ['300'],
        environmentId: 'env-c',
      });
      const tokenProvider = jest.fn(async () => refreshedToken);
      const entityData = { _uid: '701', name: { value: 'Retry Entity' }, _taxonomy: [] };

      mockPortal.invokeMethod
        .mockRejectedValueOnce(new Error('401 Unauthorized'))
        .mockResolvedValueOnce(makeGetEntityResponse(entityData));

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken(staleToken);

      const result = await scoped.get('701');

      expect(result).toEqual(entityData);
      expect(tokenProvider).toHaveBeenCalledTimes(1);
      expect(mockPortal.invokeMethod).toHaveBeenNthCalledWith(2, refreshedToken, '701', 'getEntity', {}, {
        collectionContext: { visibleCollections: ['300'], defaultCollectionId: '300' },
        environmentId: 'env-c',
      }, undefined);
      expect(scoped._resolveAuthContext().token).toBe(refreshedToken);
      expect(scoped.getDefaultCollectionId()).toBe('300');
    });

    it('refreshes on a thrown 401 even when the reason names no auth word (#185)', async () => {
      const refreshedToken = createScopedToken({ userId: 'user-401' });
      const tokenProvider = jest.fn(async () => refreshedToken);
      const entityData = { _uid: '704', name: { value: 'After 401' }, _taxonomy: [] };

      mockPortal.invokeMethod
        .mockRejectedValueOnce(new MethodInvokeError('Session expired', 'getEntity', '704', 401))
        .mockResolvedValueOnce(makeGetEntityResponse(entityData));

      const scoped = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, { tokenProvider })
        .withToken(createScopedToken({ userId: 'user-401' }));

      await expect(scoped.get('704')).resolves.toEqual(entityData);
      expect(tokenProvider).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a thrown 403 Forbidden', () => new MethodInvokeError('You do not own collection 9', 'getEntity', '705', 403)],
      ['a thrown 422 whose reason says token', () => new MethodInvokeError('token name already exists (fact 1)', 'getEntity', '705', 422)],
    ])('does not refresh on %s (#185)', async (_label, makeError) => {
      const tokenProvider = jest.fn(async () => createScopedToken({ userId: 'user-no-refresh' }));
      mockPortal.invokeMethod.mockRejectedValueOnce(makeError());

      const scoped = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, { tokenProvider })
        .withToken(createScopedToken({ userId: 'user-no-refresh' }));

      await expect(scoped.get('705')).rejects.toBeInstanceOf(MethodInvokeError);
      expect(tokenProvider).not.toHaveBeenCalled();
    });

    // invokeMethod only throws (#195). A call that answers its failures,
    // such as queryExecute, still refreshes on a resolved 401.
    it('refreshes and retries on a resolved 401 from a call that answers its failures', async () => {
      const staleToken = createScopedToken({ userId: 'user-query' });
      const refreshedToken = createScopedToken({ userId: 'user-query', defaultCollectionId: '400', visibleCollections: ['400'] });
      const tokenProvider = jest.fn(async () => refreshedToken);
      const page = { success: true, data: { facts: [], totalCount: 0 } };
      mockPortal.queryExecute
        .mockResolvedValueOnce({ success: false, error: 'Session expired', statusCode: 401 })
        .mockResolvedValueOnce(page);

      const scoped = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, { tokenProvider }).withToken(staleToken);

      await expect(scoped.portal.queryExecute(staleToken, '? > 4767 > ?')).resolves.toEqual(page);
      expect(tokenProvider).toHaveBeenCalledTimes(1);
      expect(mockPortal.queryExecute).toHaveBeenNthCalledWith(2, refreshedToken, '? > 4767 > ?', undefined, expect.anything());
    });

    it('does not refresh on a resolved 403 from a call that answers its failures (#185)', async () => {
      const tokenProvider = jest.fn(async () => createScopedToken({ userId: 'user-403' }));
      const forbidden = { success: false, error: 'Forbidden', statusCode: 403 };
      mockPortal.queryExecute.mockResolvedValueOnce(forbidden);

      const token = createScopedToken({ userId: 'user-403' });
      const scoped = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub, { tokenProvider }).withToken(token);

      await expect(scoped.portal.queryExecute(token, '? > 4767 > ?')).resolves.toEqual(forbidden);
      expect(tokenProvider).not.toHaveBeenCalled();
    });

    it('should surface error when tokenProvider fails', async () => {
      const tokenProvider = jest.fn(async () => {
        throw new Error('refresh failed');
      });

      mockPortal.invokeMethod.mockRejectedValueOnce(new MethodInvokeError('Unauthorized', 'getEntity', '702', 401));

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken(createScopedToken({ userId: 'user-fail' }));

      await expect(scoped.get('702')).rejects.toThrow('refresh failed');
      expect(tokenProvider).toHaveBeenCalledTimes(1);
    });

    it('should fail refresh when tokenProvider returns token without valid scope claims', async () => {
      const tokenProvider = jest.fn(async () => createJwtTokenFromPayload({ userId: 'user-refresh' }));

      mockPortal.invokeMethod.mockRejectedValueOnce(new MethodInvokeError('Unauthorized', 'getEntity', '703', 401));

      const scoped = new RelicaBackendSDK(
        mockPortal,
        mockCache,
        mockPubSub,
        { tokenProvider }
      ).withToken(createScopedToken({ userId: 'user-refresh' }));

      await expect(scoped.get('703')).rejects.toThrow('defaultCollectionId');
      expect(tokenProvider).toHaveBeenCalledTimes(1);
    });
  });
});
