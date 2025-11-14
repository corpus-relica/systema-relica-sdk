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
      invalidate: jest.fn(),
      clear: jest.fn(),
    };

    // Mock pubsub adapter
    mockPubSub = {
      publish: jest.fn(),
      subscribe: jest.fn(),
    };

    sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub);
    sdk.setUserToken('test-token');
  });

  it('should fetch block with multiple states as array', async () => {
    mockPortal.modelPull.mockResolvedValue({
      data: {
        result: {
          uid: 73,
          name: 'block-001',
          states: [
            {
              uid: 87,
              _metadata: {
                effective_from: '2024-01-15T10:00:00Z',
                created_at: '2024-01-15T10:00:00Z',
              },
            },
            {
              uid: 91,
              _metadata: {
                effective_from: '2024-01-15T11:00:00Z',
                created_at: '2024-01-15T11:00:00Z',
              },
            },
          ],
        },
      },
    });

    const block = await sdk.get(73, BLOCK_SPEC);

    expect(block.states).toBeInstanceOf(Array);
    expect(block.states).toHaveLength(2);
    expect(block.states[0]._metadata.effective_from).toBeDefined();
    expect(block.states[0]._metadata.created_at).toBeDefined();
  });

  it('should include state succession via 1199 relation', async () => {
    mockPortal.modelPull.mockResolvedValue({
      data: {
        result: {
          uid: 73,
          states: [
            {
              uid: 87,
              successor: { uid: 91 }, // 1199 "is changed into"
            },
            {
              uid: 91,
              successor: null, // No successor (current state)
            },
          ],
        },
      },
    });

    const block = await sdk.get(73, BLOCK_SPEC);

    expect(block.states[0].successor.uid).toBe(91);
    expect(block.states[1].successor).toBeNull();
  });

  it('should fetch all temporal metadata fields', async () => {
    mockPortal.modelPull.mockResolvedValue({
      data: {
        result: {
          states: [
            {
              _metadata: {
                effective_from: '2024-01-15T10:00:00Z',
                latest_update: '2024-01-15T10:30:00Z',
                created_at: '2024-01-15T10:00:00Z',
                updated_at: '2024-01-15T10:30:00Z',
              },
            },
          ],
        },
      },
    });

    const block = await sdk.get(73, BLOCK_SPEC);
    const state = block.states[0];

    expect(state._metadata.effective_from).toBe('2024-01-15T10:00:00Z');
    expect(state._metadata.latest_update).toBe('2024-01-15T10:30:00Z');
    expect(state._metadata.created_at).toBe('2024-01-15T10:00:00Z');
    expect(state._metadata.updated_at).toBe('2024-01-15T10:30:00Z');
  });

  it('should include state aspects (displacement)', async () => {
    mockPortal.modelPull.mockResolvedValue({
      data: {
        result: {
          states: [
            {
              uid: 87,
              displacement: {
                value: '30,0,20',
              },
            },
          ],
        },
      },
    });

    const block = await sdk.get(73, BLOCK_SPEC);

    expect(block.states[0].displacement.value).toBe('30,0,20');
  });
});
