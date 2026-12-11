/**
 * InMemoryCacheAdapter invalidation (#185)
 *
 * Scoped cache keys end in the UID (`user:…:collection:…:environment:…:
 * entity:{uid}`), so invalidate() must match a key that ends there. It only
 * matched `entity:{uid}:`, so since scoped keys (da15f16) an invalidate never
 * evicted what a scoped SDK had cached, and reads after a write came back
 * stale.
 */

import { MethodInvokeResult } from '@corpus-relica/sdk-protocol';
import { InMemoryCacheAdapter } from '../adapters/cache-adapter';
import { RelicaBackendSDK } from '../core/backend-sdk';
import { createTestPortalClient, createTestPubSubAdapter } from './utils/test-helpers';
import { TEST_USER_TOKEN } from './fixtures/entities';

describe('InMemoryCacheAdapter.invalidate', () => {
  it('evicts a scoped key ending in the UID, and a legacy key', async () => {
    const cache = new InMemoryCacheAdapter();
    await cache.set('user:u1:collection:visible:abc:environment:e1:entity:42', { _uid: '42' } as any);
    await cache.set('entity:42:spec', { _uid: '42' } as any);

    await cache.invalidate('42');

    expect(await cache.get('user:u1:collection:visible:abc:environment:e1:entity:42')).toBeNull();
    expect(await cache.get('entity:42:spec')).toBeNull();
  });

  it('keeps entries for a UID that only starts with the same digits', async () => {
    const cache = new InMemoryCacheAdapter();
    await cache.set('user:u1:entity:421', { _uid: '421' } as any);

    await cache.invalidate('42');

    expect(await cache.get('user:u1:entity:421')).toEqual({ _uid: '421' });
  });

  it('a scoped SDK reads fresh data after invalidating', async () => {
    const entity = (name: string): MethodInvokeResult => ({
      entities: [{ uid: '42', quintType: 'physicalObject', nature: 'individual', model: { _uid: '42', name } }],
    });
    const mockPortal = createTestPortalClient({});
    const invoke = jest
      .spyOn(mockPortal, 'invokeMethod')
      .mockResolvedValueOnce(entity('before'))
      .mockResolvedValueOnce(entity('after'));
    const sdk = new RelicaBackendSDK(mockPortal, new InMemoryCacheAdapter(), createTestPubSubAdapter()).withToken(
      TEST_USER_TOKEN
    );

    expect((await sdk.get('42')).name).toBe('before');
    await sdk.invalidateCache('42');

    expect((await sdk.get('42')).name).toBe('after');
    expect(invoke).toHaveBeenCalledTimes(2);
  });
});
