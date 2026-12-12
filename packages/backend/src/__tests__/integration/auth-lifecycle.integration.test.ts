import { InMemoryCacheAdapter } from '../../adapters/cache-adapter';
import { PortalClient } from '../../adapters/portal-client';
import { InMemoryPubSubAdapter } from '../../adapters/pubsub-adapter';
import { BackendAuthError, RelicaBackendSDK } from '../../core/backend-sdk';

/**
 * Opt-in integration test.
 *
 * Required env:
 * - RUN_AUTH_LIFECYCLE_INTEGRATION=1
 * - PORTAL_API_URL
 * - TEST_USER_USERNAME
 * - TEST_USER_PASSWORD
 */
const PORTAL_API_URL = process.env.PORTAL_API_URL;
const TEST_USERNAME = process.env.TEST_USER_USERNAME;
const TEST_PASSWORD = process.env.TEST_USER_PASSWORD;
const RUN_AUTH_LIFECYCLE_INTEGRATION = process.env.RUN_AUTH_LIFECYCLE_INTEGRATION === '1';

const shouldRunAuthLifecycleIntegration = RUN_AUTH_LIFECYCLE_INTEGRATION
  && !!PORTAL_API_URL
  && !!TEST_USERNAME
  && !!TEST_PASSWORD;

(shouldRunAuthLifecycleIntegration ? describe : describe.skip)(
  'Auth Lifecycle Integration Tests',
  () => {
    let sdk: RelicaBackendSDK;

    beforeAll(async () => {
      const portalClient = new PortalClient({ baseUrl: PORTAL_API_URL! });
      const health = await portalClient.checkHealth();
      if (!health.success) {
        throw new Error(`Portal health check failed before auth lifecycle test: ${health.error}`);
      }

      sdk = new RelicaBackendSDK(
        portalClient,
        new InMemoryCacheAdapter(),
        new InMemoryPubSubAdapter(),
        { debug: false }
      );
    }, 10000);

    it('login -> refresh -> logout(access bearer) -> refresh unauthorized', async () => {
      const login = await sdk.auth.login({
        username: TEST_USERNAME!,
        password: TEST_PASSWORD!,
      });

      expect(login.access_token).toBeTruthy();
      expect(login.refresh_token).toBeTruthy();

      const refreshed = await sdk.auth.refresh({
        refresh_token: login.refresh_token!,
      });

      expect(refreshed.access_token).toBeTruthy();

      const refreshTokenForLogout = refreshed.refresh_token || login.refresh_token!;
      await sdk.auth.logout({
        access_token: refreshed.access_token,
        refresh_token: refreshTokenForLogout,
      });

      await expect(
        sdk.auth.refresh({
          refresh_token: refreshTokenForLogout,
        })
      ).rejects.toMatchObject({
        name: 'BackendAuthError',
        code: 'AUTH_UNAUTHORIZED',
      } as Partial<BackendAuthError>);
    }, 30000);
  }
);
