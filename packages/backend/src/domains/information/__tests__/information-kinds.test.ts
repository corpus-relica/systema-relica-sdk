/**
 * InformationOperations — kind discovery unit tests (#179)
 */

import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('InformationOperations — kind discovery', () => {
  describe('getKinds()', () => {
    it('returns all subtypes of INFORMATION', async () => {
      const subtypesFacts = [
        { lh_object_uid: 490211, lh_object_name: 'document' },
        { lh_object_uid: 490212, lh_object_name: 'note' },
      ];

      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.INFORMATION]: subtypesFacts },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.information.getKinds();

      expect(result).toHaveLength(2);
      expect(result[0].lh_object_uid).toBe(490211);

      const calls = mockPortal.getCallsTo('subtypes');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.INFORMATION);
      expect(calls[0].args[1]).toBe(970002);
    });

    it('returns empty array when no subtypes exist', async () => {
      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.INFORMATION]: [] },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.information.getKinds();
      expect(result).toEqual([]);
    });
  });

  describe('searchKinds()', () => {
    it('issues a GEL specialization query scoped to INFORMATION', async () => {
      const facts = [{ lh_object_uid: 490211, lh_object_name: 'document' }];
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

      const result = await sdk.information.searchKinds('doc');

      expect(result).toEqual(facts);

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      const [token, query, opts] = calls[0];
      expect(token).toBe(TEST_USER_TOKEN);
      expect(query).toBe(`?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.INFORMATION}`);
      expect(opts.filterOptions.search.term).toBe('doc');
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

      await sdk.information.searchKinds('spec', { mode: 'prefix' });

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      expect(calls[0][2].filterOptions.search.mode).toBe('prefix');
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

      const result = await sdk.information.searchKinds('x');
      expect(result).toEqual([]);
    });
  });

  describe('createKind()', () => {
    it('calls invokeMethod with correct createKind params', async () => {
      const createdKind = {
        _uid: 490215,
        name: { value: 'specification' },
        description: { value: 'Document prescribing requirements' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.INFORMATION, 490215],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [490215]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99001], entityUid: 490215 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.information.createKind({
        name: 'specification',
        description: 'Document prescribing requirements',
      });

      expect(result).toEqual(createdKind);
      expect(result._uid).toBe(490215);

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.INFORMATION);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toEqual({
        name: 'specification',
        supertypeUid: QuintessentialTypes.INFORMATION,
        description: 'Document prescribing requirements',
      });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
    });

    it('omits description when not provided', async () => {
      const createdKind = {
        _uid: 490216,
        name: { value: 'note' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.INFORMATION, 490216],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [490216]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99002], entityUid: 490216 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.information.createKind({ name: 'note' });

      expect(result).toEqual(createdKind);

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls[0].args[3]).not.toHaveProperty('description');
    });

    it('throws when name is empty', async () => {
      const mockPortal = createTestPortalClient();
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await expect(sdk.information.createKind({ name: '' })).rejects.toThrow('Name is required');
      await expect(sdk.information.createKind({ name: '   ' })).rejects.toThrow('Name is required');
    });

    it('dispatches on INFORMATION quintessential type (970002)', async () => {
      const createdKind = {
        _uid: 490217,
        name: { value: 'test-doc-kind' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.INFORMATION, 490217],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [490217]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99003], entityUid: 490217 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.information.createKind({ name: 'test-doc-kind' });

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(970002);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toHaveProperty('supertypeUid', 970002);
    });
  });
});
