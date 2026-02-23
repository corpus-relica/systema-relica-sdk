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

  it('should re-auth websocket after refresh and apply ack session context', async () => {
    const refreshToken = jest.fn(async () => 'new-token');
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'stale-token',
      refreshToken,
      collectionContext: { visibleCollections: [1], defaultCollectionId: 1 },
      environmentId: 'env-a',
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
    expect(sdk.collectionContext).toEqual({ visibleCollections: [2, 3], defaultCollectionId: 2 });
    expect(sdk.environmentId).toBe('env-b');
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
