import { RelicaBackendSDK, PortalAPIClient } from '../../core/backend-sdk';
import { createMockPortalClient } from '../../__tests__/mocks/portal-client.mock';
import { BLOCK_SPEC } from '../block-spec';
import { CacheAdapter, PubSubAdapter } from '@corpus-relica/sdk-protocol';

describe('BLOCK_SPEC with temporal states', () => {
  let sdk: RelicaBackendSDK;
  let mockPortal: jest.Mocked<PortalAPIClient>;
  let mockCache: CacheAdapter;
  let mockPubSub: PubSubAdapter;

  beforeEach(() => {
    mockPortal = createMockPortalClient();

    // Mock cache adapter
    mockCache = {
      get: jest.fn(),
      set: jest.fn(),
      delete: jest.fn(),
      clear: jest.fn(),
    };

    // Mock pubsub adapter
    mockPubSub = {
      publish: jest.fn(),
      subscribe: jest.fn(),
      unsubscribe: jest.fn(),
    };

    sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub);
  });

  // Tests will be added in subsequent tasks
});
