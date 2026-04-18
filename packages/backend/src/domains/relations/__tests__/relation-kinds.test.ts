/**
 * RelationOperations — kind discovery unit tests (#172)
 */

import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('RelationOperations — kind discovery', () => {
  describe('getKinds()', () => {
    it('returns all subtypes of RELATION', async () => {
      const subtypesFacts = [
        { lh_object_uid: 400001, lh_object_name: 'is connected to' },
        { lh_object_uid: 400002, lh_object_name: 'is part of' },
      ];

      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.RELATION]: subtypesFacts },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.relations.getKinds();

      expect(result).toHaveLength(2);
      expect(result[0].lh_object_uid).toBe(400001);

      const calls = mockPortal.getCallsTo('subtypes');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.RELATION);
      expect(calls[0].args[1]).toBe(2850);
    });

    it('returns empty array when no subtypes exist', async () => {
      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.RELATION]: [] },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.relations.getKinds();
      expect(result).toEqual([]);
    });
  });

  describe('searchKinds()', () => {
    it('issues a GEL specialization query scoped to RELATION', async () => {
      const facts = [{ lh_object_uid: 400001, lh_object_name: 'is connected to' }];
      const mockPortal = createTestPortalClient({});
      jest.spyOn(mockPortal, 'queryExecute').mockResolvedValue({
        success: true,
        data: { success: true, facts },
      } as any);

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.relations.searchKinds('connect');

      expect(result).toEqual(facts);

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      const [token, query, opts] = calls[0];
      expect(token).toBe(TEST_USER_TOKEN);
      expect(query).toBe(`?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.RELATION}`);
      expect(opts.filterOptions.search.term).toBe('connect');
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

      await sdk.relations.searchKinds('part', { mode: 'fuzzy' });

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      expect(calls[0][2].filterOptions.search.mode).toBe('fuzzy');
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

      const result = await sdk.relations.searchKinds('x');
      expect(result).toEqual([]);
    });
  });
});
