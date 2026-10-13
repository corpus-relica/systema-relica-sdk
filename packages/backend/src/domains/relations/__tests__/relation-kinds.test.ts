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

  describe('createKind()', () => {
    it('calls invokeMethod with correct createKind params', async () => {
      const createdKind = {
        _uid: 400005,
        name: { value: 'is connected to' },
        description: { value: 'Structural connection' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.RELATION, 400005],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [400005]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99001], entityUid: 400005 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.relations.createKind({
        name: 'is connected to',
        description: 'Structural connection',
      });

      expect(result).toEqual(createdKind);
      expect(result._uid).toBe(400005);

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.RELATION);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toEqual({
        name: 'is connected to',
        supertypeUid: QuintessentialTypes.RELATION,
        description: 'Structural connection',
      });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
    });

    it('omits description when not provided', async () => {
      const createdKind = {
        _uid: 400006,
        name: { value: 'is part of' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.RELATION, 400006],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [400006]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99002], entityUid: 400006 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.relations.createKind({ name: 'is part of' });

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

      await expect(sdk.relations.createKind({ name: '' })).rejects.toThrow('Name is required');
      await expect(sdk.relations.createKind({ name: '   ' })).rejects.toThrow('Name is required');
    });

    it('dispatches on RELATION quintessential type (2850)', async () => {
      const createdKind = {
        _uid: 400007,
        name: { value: 'test-relation' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.RELATION, 400007],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [400007]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99003], entityUid: 400007 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.relations.createKind({ name: 'test-relation' });

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(2850);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toHaveProperty('supertypeUid', 2850);
    });

    it('returns entity with taxonomy containing RELATION', async () => {
      const createdKind = {
        _uid: 400008,
        name: { value: 'is adjacent to' },
        description: { value: 'Spatial adjacency' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.RELATION, 400008],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [400008]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99004], entityUid: 400008 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.relations.createKind({
        name: 'is adjacent to',
        description: 'Spatial adjacency',
      });

      expect(result).toHaveProperty('_uid');
      expect(result).toHaveProperty('name');
      expect(result._taxonomy).toContain(QuintessentialTypes.RELATION);
      expect(typeof result._uid).toBe('number');
    });
  });
});
