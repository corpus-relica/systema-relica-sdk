/**
 * StateOperations — kind discovery unit tests (#172)
 *
 * Mirrors the aspect / physical-object pattern for `getKinds()` +
 * `searchKinds()`, scoped to STATE (790123).
 */

import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('StateOperations — kind discovery', () => {
  describe('getKinds()', () => {
    it('returns all subtypes of STATE', async () => {
      const subtypesFacts = [
        { lh_object_uid: 100001, lh_object_name: 'running' },
        { lh_object_uid: 100002, lh_object_name: 'stopped' },
        { lh_object_uid: 100003, lh_object_name: 'faulted' },
      ];

      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.STATE]: subtypesFacts },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getKinds();

      expect(result).toHaveLength(3);
      expect(result[0].lh_object_uid).toBe(100001);
      expect(result[0].lh_object_name).toBe('running');

      const calls = mockPortal.getCallsTo('subtypes');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.STATE);
      expect(calls[0].args[1]).toBe(790123);
    });

    it('returns empty array when no subtypes exist', async () => {
      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.STATE]: [] },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getKinds();
      expect(result).toEqual([]);
    });
  });

  describe('searchKinds()', () => {
    it('issues a GEL specialization query with the search filter', async () => {
      const facts = [
        { lh_object_uid: 100002, lh_object_name: 'stopped' },
      ];

      const mockPortal = createTestPortalClient({});
      // Install queryExecute mock via the injected behaviour — the mock
      // adapter echoes back whatever `queryExecuteData` is configured. When
      // not configured, it returns a bare `{success: true, data: {facts: []}}`;
      // override via spyOn to return our fixture.
      jest.spyOn(mockPortal, 'queryExecute').mockResolvedValue({
        success: true,
        data: { success: true, facts },
      } as any);

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.searchKinds('stop');

      expect(result).toEqual(facts);

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      expect(calls).toHaveLength(1);
      const [token, query, opts] = calls[0];
      expect(token).toBe(TEST_USER_TOKEN);
      expect(query).toBe(`?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.STATE}`);
      expect(opts.filterOptions.search.field).toBe('lh_object_name');
      expect(opts.filterOptions.search.term).toBe('stop');
      expect(opts.filterOptions.search.mode).toBe('contains');
    });

    it('passes through the mode option', async () => {
      const mockPortal = createTestPortalClient({});
      jest.spyOn(mockPortal, 'queryExecute').mockResolvedValue({
        success: true,
        data: { success: true, facts: [] },
      } as any);

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.states.searchKinds('run', { mode: 'prefix' });

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      expect(calls[0][2].filterOptions.search.mode).toBe('prefix');
    });

    it('unwraps nested data.data.facts envelope shape', async () => {
      const facts = [{ lh_object_uid: 200001, lh_object_name: 'idle' }];
      const mockPortal = createTestPortalClient({});
      jest.spyOn(mockPortal, 'queryExecute').mockResolvedValue({
        success: true,
        data: { success: true, data: { facts } },
      } as any);

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.searchKinds('idle');
      expect(result).toEqual(facts);
    });

    it('returns empty array when success is false', async () => {
      const mockPortal = createTestPortalClient({});
      jest.spyOn(mockPortal, 'queryExecute').mockResolvedValue({
        success: false,
        data: { success: false, facts: [] },
      } as any);

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.searchKinds('whatever');
      expect(result).toEqual([]);
    });
  });
});
