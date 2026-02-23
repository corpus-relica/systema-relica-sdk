import { IBackendSDK, RelicaBackendSDK } from '../../core/backend-sdk';
import { createPortalWithFixtures, TEST_USER_TOKEN } from '../../__tests__/fixtures';
import { BLOCK_SPEC } from '../block-spec';
import { CacheAdapter, PubSubAdapter } from '@corpus-relica/sdk-protocol';
import { MockPortalAPIClient } from '../../adapters/__mocks__/portal-adapter.mock';

describe('BLOCK_SPEC with temporal states', () => {
  let sdk: IBackendSDK;
  let mockPortal: MockPortalAPIClient;
  let mockCache: CacheAdapter;
  let mockPubSub: PubSubAdapter;

  beforeEach(() => {
    // Use fixture-based mock with pre-configured entities
    mockPortal = createPortalWithFixtures();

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

    sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);
  });

  it('should fetch block with multiple states as array', async () => {
    // BLOCK_73_WITH_STATES fixture already includes both STATE_87 and STATE_91
    const block = await sdk.get(73, BLOCK_SPEC);

    expect(block.states).toBeInstanceOf(Array);
    expect(block.states).toHaveLength(2);
    expect(block.states[0]._metadata.effective_from).toBeDefined();
    expect(block.states[0]._metadata.created_at).toBeDefined();
  });

  it('should include state succession via 1199 relation', async () => {
    // BLOCK_73_WITH_STATES fixture includes successor relations
    const block = await sdk.get(73, BLOCK_SPEC);

    expect(block.states[0].successor._uid).toBe(91);
    expect(block.states[1].successor).toBeNull();
  });

  it('should fetch all temporal metadata fields', async () => {
    // BLOCK_73_WITH_STATES fixture includes complete metadata
    const block = await sdk.get(73, BLOCK_SPEC);
    const state = block.states[0];

    expect(state._metadata.effective_from).toBe('2024-01-15T10:00:00Z');
    expect(state._metadata.latest_update).toBe('2024-01-15T10:30:00Z');
    expect(state._metadata.created_at).toBe('2024-01-15T10:00:00Z');
    expect(state._metadata.updated_at).toBe('2024-01-15T10:30:00Z');
  });

  it('should include state aspects (displacement)', async () => {
    // STATE_87 fixture includes displacement aspect
    const block = await sdk.get(73, BLOCK_SPEC);

    expect(block.states[0].displacement.value).toBe('30,0,20');
  });
});
