/**
 * OccurrenceOperations — kind discovery unit tests (#172)
 *
 * BREAKING: `sdk.occurrences.getKinds()` switched from invokeMethod-based
 * resolution-layer fetch (EntityData[]) to portal.subtypes-based raw-fact
 * fetch, aligning with aspects + physical-objects. See CHANGELOG 3.7.0.
 */

import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('OccurrenceOperations — kind discovery', () => {
  describe('getKinds()', () => {
    it('returns all subtypes of OCCURRENCE via portal.subtypes', async () => {
      const subtypesFacts = [
        { lh_object_uid: 200001, lh_object_name: 'startup event' },
        { lh_object_uid: 200002, lh_object_name: 'maintenance window' },
      ];

      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.OCCURRENCE]: subtypesFacts },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getKinds();

      expect(result).toHaveLength(2);
      expect(result[0].lh_object_uid).toBe(200001);
      expect(result[0].lh_object_name).toBe('startup event');

      const calls = mockPortal.getCallsTo('subtypes');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.OCCURRENCE);
      expect(calls[0].args[1]).toBe(193671);
    });

    it('returns empty array when no subtypes exist', async () => {
      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.OCCURRENCE]: [] },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.occurrences.getKinds();
      expect(result).toEqual([]);
    });
  });

  describe('searchKinds()', () => {
    it('issues a GEL specialization query scoped to OCCURRENCE', async () => {
      const facts = [{ lh_object_uid: 200001, lh_object_name: 'startup' }];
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

      const result = await sdk.occurrences.searchKinds('startup');

      expect(result).toEqual(facts);

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      const [token, query, opts] = calls[0];
      expect(token).toBe(TEST_USER_TOKEN);
      expect(query).toBe(`?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.OCCURRENCE}`);
      expect(opts.filterOptions.search.term).toBe('startup');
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

      await sdk.occurrences.searchKinds('maint', { mode: 'fuzzy' });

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

      const result = await sdk.occurrences.searchKinds('x');
      expect(result).toEqual([]);
    });
  });
});
