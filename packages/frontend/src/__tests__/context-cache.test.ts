import { RelicaFrontendSDK } from '../core/frontend-sdk';
import type { Uid } from '@corpus-relica/sdk-protocol';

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

  const createEntityData = (uid: Uid) => ({
    _uid: uid,
    _taxonomy: [],
    name: { value: `entity-${uid}` },
  });

  const createValidToken = (overrides: Record<string, unknown> = {}) => createScopedToken({
    sub: '123',
    userId: '123',
    defaultCollectionId: '100',
    visibleCollections: ['100', '101'],
    environmentId: 'env-a',
    ...overrides,
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should reject collectionContext when supplied directly in config', () => {
    expect(() => new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      collectionContext: { visibleCollections: ['100'], defaultCollectionId: '100' },
    } as any)).toThrow('no longer accepted');
  });

  it('should reject environmentId when supplied directly in config', () => {
    expect(() => new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      environmentId: 'env-a',
    } as any)).toThrow('no longer accepted');
  });

  it('should reject when both legacy scope fields are supplied directly in config', () => {
    expect(() => new RelicaFrontendSDK('http://mock-backend', {
      token: 'token-a',
      collectionContext: { visibleCollections: ['100'], defaultCollectionId: '100' },
      environmentId: 'env-a',
    } as any)).toThrow('no longer accepted');
  });

  it('should derive session context from JWT claims', () => {
    const token = createValidToken();
    const sdk = new RelicaFrontendSDK('http://mock-backend', { token });

    expect(sdk.getSessionContext()).toEqual({
      userId: '123',
      collectionContext: { visibleCollections: ['100', '101'], defaultCollectionId: '100' },
      environmentId: 'env-a',
    });
    expect(sdk.getVisibleCollections()).toEqual(['100', '101']);
    expect(sdk.getDefaultCollectionId()).toBe('100');
    expect(sdk.getEnvironmentId()).toBe('env-a');
  });

  it('should apply re-issued token context for default-collection selection flow', () => {
    const initialToken = createValidToken();
    const switchedDefaultToken = createValidToken({ defaultCollectionId: '101' });
    const sdk = new RelicaFrontendSDK('http://mock-backend', { token: initialToken });
    const onSessionContextChanged = jest.fn();
    sdk.onSessionContextChanged(onSessionContextChanged);

    const activeKey = (sdk as any).getScopedCacheKey(8);
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData('8')));

    sdk.updateSessionContext({ token: switchedDefaultToken });

    expect(sdk.getDefaultCollectionId()).toBe('101');
    expect((sdk as any).cache.size).toBe(0);
    expect(onSessionContextChanged).toHaveBeenCalledTimes(1);

    const headers = (sdk as any).getHeaders();
    expect(headers['x-environment-id']).toBe('env-a');
    // collection headers removed — collection flows on payload, not headers
    expect(headers['x-default-collection-id']).toBeUndefined();
    expect(headers['x-visible-collections']).toBeUndefined();
  });

  it('should fail closed when JWT scope claims omit environmentId', () => {
    const token = createScopedToken({
      sub: '123',
      userId: '123',
      defaultCollectionId: '100',
      visibleCollections: ['100', '101'],
    });

    expect(() => new RelicaFrontendSDK('http://mock-backend', { token }))
      .toThrow('environmentId');
  });

  it('should include token-derived environment metadata in request headers', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: createValidToken(),
    });

    const headers = (sdk as any).getHeaders();
    expect(headers['Authorization']).toContain('Bearer ');
    expect(headers['x-environment-id']).toBe('env-a');
    // collection headers removed — collection flows on payload, not headers
    expect(headers['x-default-collection-id']).toBeUndefined();
    expect(headers['x-visible-collections']).toBeUndefined();
  });

  it('should generate scope-aware cache keys', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: createValidToken({ userId: 'user-a', visibleCollections: ['100'], defaultCollectionId: '100' }),
    });

    const key = (sdk as any).getScopedCacheKey('42');
    expect(key).toContain('user:user-a');
    expect(key).toContain('collection:default:100');
    expect(key).toContain('environment:env-a');
    expect(key.endsWith(':entity:42')).toBe(true);
  });

  it('should clear only active scope entries by default', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: createValidToken({ userId: 'user-a', visibleCollections: ['100'], defaultCollectionId: '100' }),
    });

    const activeKey = (sdk as any).getScopedCacheKey(1);
    const foreignKey = 'user:user-b:collection:default:200:environment:env-b:entity:1';
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData('1')));
    (sdk as any).cache.set(foreignKey, sdk._createEntity(createEntityData('1')));

    sdk.clear();

    expect((sdk as any).cache.has(activeKey)).toBe(false);
    expect((sdk as any).cache.has(foreignKey)).toBe(true);
  });

  it('should clear all scopes when session context changes', () => {
    const initialToken = createValidToken({ userId: 'user-a', visibleCollections: ['100'], defaultCollectionId: '100' });
    const updatedToken = createValidToken({
      userId: 'user-b',
      sub: 'user-b',
      visibleCollections: ['200'],
      defaultCollectionId: '200',
      environmentId: 'env-b',
    });
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: initialToken,
    });

    const activeKey = (sdk as any).getScopedCacheKey(5);
    const foreignKey = 'user:user-b:collection:default:200:environment:env-b:entity:5';
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData('5')));
    (sdk as any).cache.set(foreignKey, sdk._createEntity(createEntityData('5')));

    sdk.updateSessionContext({
      token: updatedToken,
    });

    expect((sdk as any).cache.size).toBe(0);
  });

  it('should not clear cache when session scope values are unchanged', () => {
    const initialToken = createValidToken({ userId: 'user-a' });
    const reorderedToken = createValidToken({ userId: 'user-a', visibleCollections: ['101', '100'] });
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: initialToken,
    });

    const activeKey = (sdk as any).getScopedCacheKey(6);
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData('6')));

    sdk.updateSessionContext({
      token: reorderedToken,
    });

    expect((sdk as any).cache.size).toBe(1);
    expect((sdk as any).cache.has(activeKey)).toBe(true);
  });

  it('should clear cache when collection context is explicitly unset', () => {
    const sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: createValidToken({ userId: 'user-a', visibleCollections: ['100'], defaultCollectionId: '100' }),
    });

    const activeKey = (sdk as any).getScopedCacheKey(7);
    (sdk as any).cache.set(activeKey, sdk._createEntity(createEntityData('7')));

    sdk.updateSessionContext({
      collectionContext: undefined,
    });

    expect((sdk as any).cache.size).toBe(0);
  });
});
