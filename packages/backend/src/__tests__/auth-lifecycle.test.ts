import { InMemoryCacheAdapter } from '../adapters/cache-adapter';
import { InMemoryPubSubAdapter } from '../adapters/pubsub-adapter';
import { createMockPortalClient } from './mocks/portal-client.mock';
import { BackendAuthError, RelicaBackendSDK } from '../core/backend-sdk';

describe('Backend Auth Lifecycle Facade', () => {
  let mockPortal: ReturnType<typeof createMockPortalClient>;
  let sdk: RelicaBackendSDK;

  beforeEach(() => {
    mockPortal = createMockPortalClient();
    sdk = new RelicaBackendSDK(
      mockPortal,
      new InMemoryCacheAdapter(),
      new InMemoryPubSubAdapter(),
      { debug: false }
    );
  });

  it('normalizes login response to token-first auth payload', async () => {
    mockPortal.login.mockResolvedValue({
      success: true,
      data: {
        success: true,
        access_token: 'access-token',
        refresh_token: 'refresh-token',
        token_type: 'Bearer',
        expires_in: '3600',
        user: { id: 42, username: 'HugoEbris' },
        defaultCollectionId: '100',
        visibleCollections: ['100', '101'],
        environmentId: 'env-a',
      },
    });

    const result = await sdk.auth.login({ username: 'HugoEbris', password: '***REMOVED***' });

    expect(mockPortal.login).toHaveBeenCalledWith({
      username: 'HugoEbris',
      password: '***REMOVED***',
    });
    expect(result.access_token).toBe('access-token');
    expect(result.refresh_token).toBe('refresh-token');
    expect(result.token_type).toBe('Bearer');
    expect(result.expires_in).toBe(3600);
    expect(result.defaultCollectionId).toBe('100');
    expect(result.visibleCollections).toEqual(['100', '101']);
    expect(result.environmentId).toBe('env-a');
  });

  it('throws typed bad-request error when refresh_token input is missing', async () => {
    await expect(
      sdk.auth.refresh({ refresh_token: '   ' })
    ).rejects.toMatchObject({
      name: 'BackendAuthError',
      code: 'AUTH_BAD_REQUEST',
    });
  });

  it('surfaces unauthorized logout failures with structured semantics', async () => {
    mockPortal.logout.mockResolvedValue({
      success: false,
      error: 'Wrong token type for logout',
      statusCode: 401,
    });

    await expect(
      sdk.auth.logout({ access_token: 'refresh-token-used-as-bearer' })
    ).rejects.toMatchObject({
      name: 'BackendAuthError',
      code: 'AUTH_UNAUTHORIZED',
      statusCode: 401,
    });
  });

  it('switches environment using explicit access token + environmentId', async () => {
    mockPortal.switchEnvironment.mockResolvedValue({
      success: true,
      data: {
        access_token: 'switched-access-token',
        refresh_token: 'switched-refresh-token',
        token_type: 'Bearer',
        expires_in: 1800,
        defaultCollectionId: '101',
        visibleCollections: ['100', '101'],
        environmentId: 'env-b',
      },
    });

    const result = await sdk.auth.switchEnvironment({
      access_token: 'current-access-token',
      environmentId: 'env-b',
      refresh_token: 'refresh-token',
    });

    expect(mockPortal.switchEnvironment).toHaveBeenCalledWith({
      access_token: 'current-access-token',
      environmentId: 'env-b',
      refresh_token: 'refresh-token',
    });
    expect(result.access_token).toBe('switched-access-token');
    expect(result.environmentId).toBe('env-b');
    expect(result.defaultCollectionId).toBe('101');
    expect(result.visibleCollections).toEqual(['100', '101']);
  });

  it('throws typed invalid-response error when access_token is missing', async () => {
    mockPortal.refresh.mockResolvedValue({
      success: true,
      data: {
        refresh_token: 'refresh-token-only',
      },
    });

    try {
      await sdk.auth.refresh({ refresh_token: 'refresh-token-only' });
      fail('Expected refresh to throw BackendAuthError');
    } catch (error) {
      expect(error).toBeInstanceOf(BackendAuthError);
      expect((error as BackendAuthError).code).toBe('AUTH_INVALID_RESPONSE');
    }
  });

  it('returns success when logout response body is empty', async () => {
    mockPortal.logout.mockResolvedValue({
      success: true,
      data: {},
    });

    const result = await sdk.auth.logout({ access_token: 'access-token' });

    expect(result.success).toBe(true);
  });

  it('drops malformed optional auth fields from normalized result', async () => {
    mockPortal.refresh.mockResolvedValue({
      success: true,
      data: {
        access_token: 'valid-access-token',
        refresh_token: 12345,
        token_type: { value: 'Bearer' },
        expires_in: 'not-a-number',
        environmentId: ['env-a'],
        visibleCollections: ['a', 'b'],
        defaultCollectionId: 'abc',
      },
    });

    const result = await sdk.auth.refresh({ refresh_token: 'valid-refresh-token' });

    expect(result.access_token).toBe('valid-access-token');
    expect(result.refresh_token).toBeUndefined();
    expect(result.token_type).toBeUndefined();
    expect(result.expires_in).toBeUndefined();
    expect(result.environmentId).toBeUndefined();
    expect(result.defaultCollectionId).toBeUndefined();
    expect(result.visibleCollections).toBeUndefined();
  });
});
