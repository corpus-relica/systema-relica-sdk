import { RelicaFrontendSDK } from '../core/frontend-sdk';

describe('Frontend Context And Cache Scoping', () => {
  const createScopedToken = (payload: Record<string, unknown>) => {
    const encode = (value: object) => (globalThis as any).Buffer
      .from(JSON.stringify(value))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`;
  };

  const createEntityData = (uid: number) => ({
    _uid: uid,
    _taxonomy: [],
    name: { value: `entity-${uid}` },
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should warn when collectionContext is supplied directly in config', () => {
    (RelicaFrontendSDK as any).hasWarnedDeprecatedCollectionContext = false;
    (RelicaFrontendSDK as any).hasWarnedDeprecatedEnvironmentId = false;
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('collectionContext is deprecated');
    expect(warnSpy.mock.calls[0][0]).toContain('getSessionContext');
  });

  it('should warn when environmentId is supplied directly in config', () => {
    (RelicaFrontendSDK as any).hasWarnedDeprecatedCollectionContext = false;
    (RelicaFrontendSDK as any).hasWarnedDeprecatedEnvironmentId = false;
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      environmentId: 'env-a',
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('environmentId is deprecated');
    expect(warnSpy.mock.calls[0][0]).toContain('switchEnvironment');
  });

  it('should derive session context from JWT claims', () => {
    const token = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });
    const sdk = new RelicaFrontendSDK('http://mock-backend', { token });

    expect(sdk.getSessionContext()).toEqual({
      userId: '123',
      collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });
    expect(sdk.getVisibleCollections()).toEqual([100, 101]);
    expect(sdk.getDefaultCollectionId()).toBe(100);
    expect(sdk.getEnvironmentId()).toBe('env-a');
  });

  it('should apply re-issued token context for default-collection selection flow', () => {
    const initialToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });
    const switchedDefaultToken = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 101,
      visibleCollections: [100, 101],
      environmentId: 'env-a',
    });
    const sdk = new RelicaFrontendSDK('http://mock-backend', { token: initialToken });
    const onSessionContextChanged = jest.fn();
    sdk.onSessionContextChanged(onSessionContextChanged);

    const activeKey = (sdk as any).getScopedCacheKey(8);
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData(8)));

    sdk.updateSessionContext({ token: switchedDefaultToken });

    expect(sdk.getDefaultCollectionId()).toBe(101);
    expect((sdk as any).cache.size).toBe(0);
    expect(onSessionContextChanged).toHaveBeenCalledTimes(1);

    const headers = (sdk as any).getHeaders();
    expect(headers['x-default-collection-id']).toBe('101');
    expect(headers['x-visible-collections']).toBe('100,101');
    expect(headers['x-environment-id']).toBe('env-a');
  });

  it('should fail closed when JWT scope claims omit environmentId', () => {
    const token = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: 100,
      visibleCollections: [100, 101],
    });

    expect(() => new RelicaFrontendSDK('http://mock-backend', { token }))
      .toThrow('environmentId');
  });

  it('should expose configured collection and environment context', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      userId: 'user-a',
      collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    expect(sdk.collectionContext).toEqual({ visibleCollections: [100, 101], defaultCollectionId: 100 });
    expect(sdk.environmentId).toBe('env-a');
  });

  it('should include collection and environment metadata in request headers', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    const headers = (sdk as any).getHeaders();
    expect(headers['Authorization']).toBe('Bearer token-a');
    expect(headers['x-default-collection-id']).toBe('100');
    expect(headers['x-visible-collections']).toBe('100,101');
    expect(headers['x-environment-id']).toBe('env-a');
  });

  it('should generate scope-aware cache keys', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      userId: 'user-a',
      collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    const key = (sdk as any).getScopedCacheKey(42);
    expect(key).toContain('user:user-a');
    expect(key).toContain('collection:default:100');
    expect(key).toContain('environment:env-a');
    expect(key.endsWith(':entity:42')).toBe(true);
  });

  it('should clear only active scope entries by default', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      userId: 'user-a',
      collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    const activeKey = (sdk as any).getScopedCacheKey(1);
    const foreignKey = 'user:user-b:collection:default:200:environment:env-b:entity:1';
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData(1)));
    (sdk as any).cache.set(foreignKey, sdk._createEntity(createEntityData(1)));

    sdk.clear();

    expect((sdk as any).cache.has(activeKey)).toBe(false);
    expect((sdk as any).cache.has(foreignKey)).toBe(true);
  });

  it('should clear all scopes when session context changes', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      userId: 'user-a',
      collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    const activeKey = (sdk as any).getScopedCacheKey(5);
    const foreignKey = 'user:user-b:collection:default:200:environment:env-b:entity:5';
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData(5)));
    (sdk as any).cache.set(foreignKey, sdk._createEntity(createEntityData(5)));

    sdk.updateSessionContext({
      userId: 'user-b',
      collectionContext: { visibleCollections: [200], defaultCollectionId: 200 },
      environmentId: 'env-b',
    });

    expect((sdk as any).cache.size).toBe(0);
  });

  it('should not clear cache when session scope values are unchanged', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      userId: 'user-a',
      collectionContext: { visibleCollections: [100, 101], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    const activeKey = (sdk as any).getScopedCacheKey(6);
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData(6)));

    sdk.updateSessionContext({
      collectionContext: { visibleCollections: [101, 100], defaultCollectionId: 100 },
      environmentId: 'env-a',
      userId: 'user-a',
    });

    expect((sdk as any).cache.size).toBe(1);
    expect((sdk as any).cache.has(activeKey)).toBe(true);
  });

  it('should clear cache when collection context is explicitly unset', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      userId: 'user-a',
      collectionContext: { visibleCollections: [100], defaultCollectionId: 100 },
      environmentId: 'env-a',
    });

    const activeKey = (sdk as any).getScopedCacheKey(7);
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData(7)));

    sdk.updateSessionContext({
      collectionContext: undefined,
    });

    expect((sdk as any).cache.size).toBe(0);
  });
});
