/**
 * sdk.pull(uid, spec) — public spec-driven read path (#170).
 *
 * Sibling to sdk.get(uid). Where get() goes through the server-side
 * resolution layer, pull() lets the caller drive the shape via an explicit
 * EntitySpec, routed to portal.modelPull.
 */

import { EntityData, EntitySpec } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from './utils/test-helpers';
import { RelicaBackendSDK } from '../core/backend-sdk';
import { TEST_USER_TOKEN } from './fixtures/entities';

const OBJECT_UID = '770001';

const SPEC: EntitySpec = {
  name: { _field: 'rh_object_name' },
  aspects: {
    _via: '770002',
    _array: true,
    name: { _field: 'rh_object_name' },
  },
};

const ENTITY: EntityData = {
  _uid: OBJECT_UID,
  _taxonomy: [],
  name: { value: 'TestPump' } as any,
  aspects: [
    { _uid: '770010', name: { value: 'width' } as any } as any,
    { _uid: '770011', name: { value: 'height' } as any } as any,
  ],
} as any;

describe('RelicaBackendSDK.pull()', () => {
  it('should delegate to portal.modelPull with token, uid, and spec', async () => {
    const mockPortalClient = createTestPortalClient({
      pullData: { [OBJECT_UID]: ENTITY },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    await sdk.pull(OBJECT_UID, SPEC);

    const calls = mockPortalClient.getCallsTo('modelPull');
    expect(calls).toHaveLength(1);
    const [token, rootUid, spec] = calls[0].args;
    expect(token).toBe(TEST_USER_TOKEN);
    expect(rootUid).toBe(OBJECT_UID);
    expect(spec).toEqual(SPEC);
  });

  it('should unwrap response.data.result to EntityData', async () => {
    const mockPortalClient = createTestPortalClient({
      pullData: { [OBJECT_UID]: ENTITY },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    const result = await sdk.pull(OBJECT_UID, SPEC);

    expect(result).toEqual(ENTITY);
    expect(result._uid).toBe(OBJECT_UID);
    expect((result.aspects as EntityData[]).length).toBe(2);
  });

  it('should throw when result is missing', async () => {
    const mockPortalClient = createTestPortalClient({
      // No pullData for this UID → mock returns result: null
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    await expect(sdk.pull('999999', SPEC)).rejects.toThrow(
      /Entity 999999 not found/
    );
  });

  it('should not populate the entity cache (spec-driven shapes are not cached)', async () => {
    const mockPortalClient = createTestPortalClient({
      pullData: { [OBJECT_UID]: ENTITY },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    await sdk.pull(OBJECT_UID, SPEC);
    await sdk.pull(OBJECT_UID, SPEC);

    // Two pull() calls should hit the adapter twice — no cache short-circuit.
    const calls = mockPortalClient.getCallsTo('modelPull');
    expect(calls).toHaveLength(2);
  });
});
