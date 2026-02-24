import { RelicaFrontendSDK } from '../core/frontend-sdk';

function createResponse(status: number, body: any = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 401 ? 'Unauthorized' : 'OK',
    json: async () => body,
  };
}

function headersToObject(headers: any): Record<string, string> {
  if (!headers) {
    return {};
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers.map(([k, v]) => [k, String(v)]));
  }
  return Object.entries(headers).reduce<Record<string, string>>((acc, [k, v]) => {
    acc[k] = String(v);
    return acc;
  }, {});
}

function createScopedToken(payload: Record<string, unknown>): string {
  const encode = (value: object) => (globalThis as any).Buffer
    .from(JSON.stringify(value))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`;
}

describe('Frontend Token Refresh Lifecycle', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('should refresh token on 401 and retry with new token', async () => {
    const refreshToken = jest.fn(async () => 'new-token');
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    const seenAuthHeaders: string[] = [];
    (global as any).fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      const headers = headersToObject(init?.headers);
      seenAuthHeaders.push(headers.Authorization);

      if (seenAuthHeaders.length === 1) {
        return createResponse(401);
      }
      return createResponse(200, {
        _uid: 1,
        _taxonomy: [],
        name: { value: 'entity-1' },
      });
    });

    const onTokenRefreshed = jest.fn();
    sdk.onTokenRefreshed(onTokenRefreshed);

    const entity = await sdk.get(1);

    expect(entity.getUid()).toBe(1);
    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(onTokenRefreshed).toHaveBeenCalledWith('new-token');
    expect(seenAuthHeaders[0]).toBe('Bearer stale-token');
    expect(seenAuthHeaders[1]).toBe('Bearer new-token');
  });

  it('should mutex concurrent 401 refresh attempts', async () => {
    const refreshToken = jest.fn(async () => {
      await new Promise(resolve => setTimeout(resolve, 25));
      return 'new-token';
    });

    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    (global as any).fetch = jest.fn(async (url: string, init?: RequestInit) => {
      const headers = headersToObject(init?.headers);
      const uid = Number(url.split('/').pop()?.split('?')[0] || 0);

      if (headers.Authorization === 'Bearer stale-token') {
        return createResponse(401);
      }

      return createResponse(200, {
        _uid: uid,
        _taxonomy: [],
        name: { value: `entity-${uid}` },
      });
    });

    const [entityA, entityB] = await Promise.all([sdk.get(2), sdk.get(3)]);

    expect(entityA.getUid()).toBe(2);
    expect(entityB.getUid()).toBe(3);
    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect((global as any).fetch).toHaveBeenCalledTimes(4);
  });

  it('should emit auth error when refresh fails', async () => {
    const refreshToken = jest.fn(async () => {
      throw new Error('refresh failed');
    });

    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    (global as any).fetch = jest.fn(async () => createResponse(401));

    const onAuthError = jest.fn();
    sdk.onAuthError(onAuthError);

    await expect(sdk.get(4)).rejects.toThrow('Failed to fetch entity 4');
    expect(onAuthError).toHaveBeenCalledTimes(1);
    expect(onAuthError.mock.calls[0][0].message).toBe('refresh failed');
  });

  it('should derive refreshed session scope from refreshed JWT token and emit session context change', async () => {
    const refreshedToken = createScopedToken({
      sub: 'user-a',
      userId: 'user-a',
      defaultCollectionId: 22,
      visibleCollections: [22, 23],
      environmentId: 'env-b',
    });
    const refreshToken = jest.fn(async () => refreshedToken);
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    const onSessionContextChanged = jest.fn();
    sdk.onSessionContextChanged(onSessionContextChanged);

    let first = true;
    (global as any).fetch = jest.fn(async () => {
      if (first) {
        first = false;
        return createResponse(401);
      }
      return createResponse(200, {
        _uid: 8,
        _taxonomy: [],
        name: { value: 'entity-8' },
      });
    });

    await sdk.get(8);

    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(sdk.getSessionContext()).toEqual({
      userId: 'user-a',
      collectionContext: { visibleCollections: [22, 23], defaultCollectionId: 22 },
      environmentId: 'env-b',
    });
    expect(onSessionContextChanged).toHaveBeenCalledTimes(1);
  });

  it('should scope subsequent requests using refreshed token-derived headers', async () => {
    const staleToken = createScopedToken({
      sub: 'user-a',
      userId: 'user-a',
      defaultCollectionId: 11,
      visibleCollections: [11, 12],
      environmentId: 'env-a',
    });
    const refreshedToken = createScopedToken({
      sub: 'user-a',
      userId: 'user-a',
      defaultCollectionId: 22,
      visibleCollections: [22, 23],
      environmentId: 'env-b',
    });
    const refreshToken = jest.fn(async () => refreshedToken);
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: staleToken,
      refreshToken,
    });

    const seenHeaders: Record<string, string>[] = [];
    let first = true;
    (global as any).fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      const headers = headersToObject(init?.headers);
      seenHeaders.push(headers);

      if (first) {
        first = false;
        return createResponse(401);
      }
      return createResponse(200, {
        _uid: seenHeaders.length,
        _taxonomy: [],
        name: { value: `entity-${seenHeaders.length}` },
      });
    });

    await sdk.get(8);
    await sdk.get(9);

    expect(seenHeaders[0].Authorization).toBe(`Bearer ${staleToken}`);
    expect(seenHeaders[0]['x-default-collection-id']).toBe('11');
    expect(seenHeaders[0]['x-visible-collections']).toBe('11,12');
    expect(seenHeaders[0]['x-environment-id']).toBe('env-a');

    const finalHeaders = seenHeaders[seenHeaders.length - 1];
    expect(finalHeaders.Authorization).toBe(`Bearer ${refreshedToken}`);
    expect(finalHeaders['x-default-collection-id']).toBe('22');
    expect(finalHeaders['x-visible-collections']).toBe('22,23');
    expect(finalHeaders['x-environment-id']).toBe('env-b');
  });

  it('should clear old scoped cache entries when refresh changes session scope', async () => {
    const staleToken = createScopedToken({
      sub: 'user-a',
      userId: 'user-a',
      defaultCollectionId: 11,
      visibleCollections: [11, 12],
      environmentId: 'env-a',
    });
    const refreshedToken = createScopedToken({
      sub: 'user-a',
      userId: 'user-a',
      defaultCollectionId: 22,
      visibleCollections: [22, 23],
      environmentId: 'env-b',
    });
    const refreshToken = jest.fn(async () => refreshedToken);
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: staleToken,
      refreshToken,
    });

    const uidHeaders = new Map<number, Record<string, string>[]>();
    let firstUid2Attempt = true;
    (global as any).fetch = jest.fn(async (url: string, init?: RequestInit) => {
      const uid = Number(url.split('/').pop()?.split('?')[0] || 0);
      const headers = headersToObject(init?.headers);
      if (!uidHeaders.has(uid)) {
        uidHeaders.set(uid, []);
      }
      uidHeaders.get(uid)!.push(headers);

      if (uid === 2 && firstUid2Attempt) {
        firstUid2Attempt = false;
        return createResponse(401);
      }

      return createResponse(200, {
        _uid: uid,
        _taxonomy: [],
        name: { value: `entity-${uid}` },
      });
    });

    await sdk.get(1); // cached under env-a/default 11
    await sdk.get(2); // triggers refresh to env-b/default 22
    await sdk.get(1); // must fetch again under new scope

    expect(uidHeaders.get(1)).toHaveLength(2);
    expect(uidHeaders.get(1)?.[0]['x-default-collection-id']).toBe('11');
    expect(uidHeaders.get(1)?.[0]['x-environment-id']).toBe('env-a');
    expect(uidHeaders.get(1)?.[1]['x-default-collection-id']).toBe('22');
    expect(uidHeaders.get(1)?.[1]['x-environment-id']).toBe('env-b');
  });

  it('should re-auth websocket after refresh and apply ack session context', async () => {
    const startingToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 1,
      visibleCollections: [1],
      environmentId: 'env-a',
    });
    const refreshToken = jest.fn(async () => 'new-token');
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: startingToken,
      refreshToken,
    });

    const wsClient = {
      send: jest.fn(),
      reauthenticate: jest.fn(async () => ({
        success: true,
        collectionContext: { visibleCollections: [2, 3], defaultCollectionId: 2 },
        environmentId: 'env-b',
      })),
      reconnect: jest.fn(async () => undefined),
    };
    (sdk as any).wsClient = wsClient;

    let first = true;
    (global as any).fetch = jest.fn(async () => {
      if (first) {
        first = false;
        return createResponse(401);
      }
      return createResponse(200, {
        _uid: 5,
        _taxonomy: [],
        name: { value: 'entity-5' },
      });
    });

    await sdk.get(5);

    expect(wsClient.reauthenticate).toHaveBeenCalledTimes(1);
    expect(wsClient.reauthenticate).toHaveBeenCalledWith(expect.objectContaining({
      access_token: 'new-token',
    }));
    expect((wsClient.reauthenticate as jest.Mock).mock.calls[0][0]).not.toHaveProperty('token');
    expect(wsClient.reconnect).not.toHaveBeenCalled();
    expect(sdk.getSessionContext()).toEqual({
      userId: '123',
      collectionContext: { visibleCollections: [2, 3], defaultCollectionId: 2 },
      environmentId: 'env-b',
    });
  });

  it('should fallback to reconnect if websocket re-auth fails', async () => {
    const refreshToken = jest.fn(async () => 'new-token');
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    const wsClient = {
      send: jest.fn(),
      reauthenticate: jest.fn(async () => {
        throw new Error('reauth failed');
      }),
      reconnect: jest.fn(async () => undefined),
    };
    (sdk as any).wsClient = wsClient;

    let first = true;
    (global as any).fetch = jest.fn(async () => {
      if (first) {
        first = false;
        return createResponse(401);
      }
      return createResponse(200, {
        _uid: 6,
        _taxonomy: [],
        name: { value: 'entity-6' },
      });
    });

    await sdk.get(6);

    expect(wsClient.reauthenticate).toHaveBeenCalledTimes(1);
    expect(wsClient.reconnect).toHaveBeenCalledTimes(1);
    expect(wsClient.reconnect).toHaveBeenCalledWith(expect.objectContaining({
      access_token: 'new-token',
    }));
    expect((wsClient.reconnect as jest.Mock).mock.calls[0][0]).not.toHaveProperty('token');
  });

  it('should fallback to reconnect when websocket re-auth ack is invalid', async () => {
    const refreshToken = jest.fn(async () => 'new-token');
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    const wsClient = {
      send: jest.fn(),
      reauthenticate: jest.fn(async () => undefined),
      reconnect: jest.fn(async () => undefined),
    };
    (sdk as any).wsClient = wsClient;

    const onAuthError = jest.fn();
    sdk.onAuthError(onAuthError);

    let first = true;
    (global as any).fetch = jest.fn(async () => {
      if (first) {
        first = false;
        return createResponse(401);
      }
      return createResponse(200, {
        _uid: 7,
        _taxonomy: [],
        name: { value: 'entity-7' },
      });
    });

    await sdk.get(7);

    expect(wsClient.reauthenticate).toHaveBeenCalledTimes(1);
    expect(wsClient.reconnect).toHaveBeenCalledTimes(1);
    expect(onAuthError).not.toHaveBeenCalled();
  });

  it('should switch environment via auth endpoint and apply returned token context', async () => {
    const startingToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });
    const switchedToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 200,
      visibleCollections: [200, 201],
      environmentId: 'env-b',
    });

    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: startingToken,
    });
    const wsClient = {
      send: jest.fn(),
      reauthenticate: jest.fn(async () => ({ success: true })),
      reconnect: jest.fn(async () => undefined),
    };
    (sdk as any).wsClient = wsClient;

    const onTokenRefreshed = jest.fn();
    const onSessionContextChanged = jest.fn();
    sdk.onTokenRefreshed(onTokenRefreshed);
    sdk.onSessionContextChanged(onSessionContextChanged);

    (global as any).fetch = jest.fn(async () => createResponse(200, {
      success: true,
      access_token: switchedToken,
      defaultCollectionId: 200,
      visibleCollections: [200, 201],
      environmentId: 'env-b',
      user: { id: 123 },
    }));

    await sdk.switchEnvironment('env-b');

    expect((global as any).fetch).toHaveBeenCalledWith(
      'http://mock-backend/auth/switch-environment',
      expect.objectContaining({ method: 'POST' })
    );
    expect(wsClient.reauthenticate).toHaveBeenCalledTimes(1);
    expect(onTokenRefreshed).toHaveBeenCalledWith(switchedToken);
    expect(onSessionContextChanged).toHaveBeenCalledTimes(1);
    expect(sdk.getSessionContext()).toEqual({
      userId: '123',
      collectionContext: { visibleCollections: [200, 201], defaultCollectionId: 200 },
      environmentId: 'env-b',
    });
  });

  it('should fail switchEnvironment when returned token omits environmentId claim', async () => {
    const startingToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });
    const invalidSwitchedToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 200,
      visibleCollections: [200, 201],
    });

    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: startingToken,
    });

    (global as any).fetch = jest.fn(async () => createResponse(200, {
      success: true,
      access_token: invalidSwitchedToken,
      defaultCollectionId: 200,
      visibleCollections: [200, 201],
    }));

    await expect(sdk.switchEnvironment('env-b')).rejects.toThrow('environmentId');
    expect(sdk.getSessionContext()).toEqual({
      userId: '123',
      collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });
  });

  it('should preserve active context when switchEnvironment returns unauthorized', async () => {
    const startingToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });

    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: startingToken,
    });
    const wsClient = {
      send: jest.fn(),
      reauthenticate: jest.fn(async () => ({ success: true })),
      reconnect: jest.fn(async () => undefined),
    };
    (sdk as any).wsClient = wsClient;

    const onTokenRefreshed = jest.fn();
    const onSessionContextChanged = jest.fn();
    sdk.onTokenRefreshed(onTokenRefreshed);
    sdk.onSessionContextChanged(onSessionContextChanged);

    (global as any).fetch = jest.fn(async () => createResponse(403, {
      success: false,
      error: 'forbidden',
    }));

    await expect(sdk.switchEnvironment('env-b')).rejects.toThrow('forbidden');
    expect(wsClient.reauthenticate).not.toHaveBeenCalled();
    expect(wsClient.reconnect).not.toHaveBeenCalled();
    expect(onTokenRefreshed).not.toHaveBeenCalled();
    expect(onSessionContextChanged).not.toHaveBeenCalled();
    expect(sdk.getSessionContext()).toEqual({
      userId: '123',
      collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });
  });

  it('should update default collection in active session context', () => {
    const token = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });
    const sdk = new RelicaFrontendSDK('http://mock-backend', { token });
    const onSessionContextChanged = jest.fn();
    sdk.onSessionContextChanged(onSessionContextChanged);

    const updated = sdk.setDefaultCollectionId(101);

    expect(updated.collectionContext?.defaultCollectionId).toBe(101);
    expect(sdk.getDefaultCollectionId()).toBe(101);
    expect(onSessionContextChanged).toHaveBeenCalledTimes(1);
  });

  it('should replay subscriptions after fallback reconnect', async () => {
    const refreshToken = jest.fn(async () => 'new-token');
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
    });

    const wsClient = {
      send: jest.fn(),
      reauthenticate: jest.fn(async () => {
        throw new Error('reauth failed');
      }),
      reconnect: jest.fn(async () => undefined),
    };
    (sdk as any).wsClient = wsClient;

    const onAuthError = jest.fn();
    sdk.onAuthError(onAuthError);

    (global as any).fetch = jest.fn(async (url: string, init?: RequestInit) => {
      const headers = headersToObject(init?.headers);
      const uid = Number(url.split('/').pop()?.split('?')[0] || 0);

      if (uid === 1) {
        return createResponse(200, {
          _uid: 1,
          _taxonomy: [],
          name: { value: 'entity-1' },
        });
      }

      if (uid === 2 && headers.Authorization === 'Bearer stale-token') {
        return createResponse(401);
      }

      return createResponse(200, {
        _uid: 2,
        _taxonomy: [],
        name: { value: 'entity-2' },
      });
    });

    await sdk.get(1);
    await sdk.get(2);

    const entity1SubscribeCalls = wsClient.send.mock.calls.filter(
      ([event, payload]: [string, { entityUid?: number }]) =>
        event === 'subscribe' && payload?.entityUid === 1
    );

    expect(wsClient.reauthenticate).toHaveBeenCalledTimes(1);
    expect(wsClient.reconnect).toHaveBeenCalledTimes(1);
    expect(entity1SubscribeCalls.length).toBe(2);
    expect(onAuthError).not.toHaveBeenCalled();
  });
});
