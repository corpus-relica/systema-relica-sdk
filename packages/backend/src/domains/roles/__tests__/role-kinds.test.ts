/**
 * RoleOperations — kind discovery unit tests (#172)
 */

import { QuintessentialTypes, IS_SPECIALIZATION_OF } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

describe('RoleOperations — kind discovery', () => {
  describe('getKinds()', () => {
    it('returns all subtypes of ROLE', async () => {
      const subtypesFacts = [
        { lh_object_uid: 300001, lh_object_name: 'operator' },
        { lh_object_uid: 300002, lh_object_name: 'subject' },
      ];

      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.ROLE]: subtypesFacts },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.roles.getKinds();

      expect(result).toHaveLength(2);
      expect(result[0].lh_object_uid).toBe(300001);

      const calls = mockPortal.getCallsTo('subtypes');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.ROLE);
      expect(calls[0].args[1]).toBe(160170);
    });

    it('returns empty array when no subtypes exist', async () => {
      const mockPortal = createTestPortalClient({
        subtypesData: { [QuintessentialTypes.ROLE]: [] },
      });
      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.roles.getKinds();
      expect(result).toEqual([]);
    });
  });

  describe('searchKinds()', () => {
    it('issues a GEL specialization query scoped to ROLE', async () => {
      const facts = [{ lh_object_uid: 300001, lh_object_name: 'operator' }];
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

      const result = await sdk.roles.searchKinds('oper');

      expect(result).toEqual(facts);

      const calls = (mockPortal.queryExecute as jest.Mock).mock.calls;
      const [token, query, opts] = calls[0];
      expect(token).toBe(TEST_USER_TOKEN);
      expect(query).toBe(`?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.ROLE}`);
      expect(opts.filterOptions.search.term).toBe('oper');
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

      await sdk.roles.searchKinds('sub', { mode: 'prefix' });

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

      const result = await sdk.roles.searchKinds('x');
      expect(result).toEqual([]);
    });
  });

  describe('createKind()', () => {
    it('calls invokeMethod with correct createKind params', async () => {
      const createdKind = {
        _uid: 300005,
        name: { value: 'operator' },
        description: { value: 'Entity performing an operation' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ROLE, 300005],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [300005]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99001], entityUid: 300005 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.roles.createKind({
        name: 'operator',
        description: 'Entity performing an operation',
      });

      expect(result).toEqual(createdKind);
      expect(result._uid).toBe(300005);

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(2);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.ROLE);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toEqual({
        name: 'operator',
        supertypeUid: QuintessentialTypes.ROLE,
        description: 'Entity performing an operation',
      });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
    });

    it('omits description when not provided', async () => {
      const createdKind = {
        _uid: 300006,
        name: { value: 'subject' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ROLE, 300006],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [300006]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99002], entityUid: 300006 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.roles.createKind({ name: 'subject' });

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

      await expect(sdk.roles.createKind({ name: '' })).rejects.toThrow('Name is required');
      await expect(sdk.roles.createKind({ name: '   ' })).rejects.toThrow('Name is required');
    });

    it('dispatches on ROLE quintessential type (160170)', async () => {
      const createdKind = {
        _uid: 300007,
        name: { value: 'test-role' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ROLE, 300007],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [300007]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99003], entityUid: 300007 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.roles.createKind({ name: 'test-role' });

      const calls = mockPortal.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(160170);
      expect(calls[0].args[2]).toBe('createKind');
      expect(calls[0].args[3]).toHaveProperty('supertypeUid', 160170);
    });

    it('returns entity with taxonomy containing ROLE', async () => {
      const createdKind = {
        _uid: 300008,
        name: { value: 'performer' },
        description: { value: 'Active role' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ROLE, 300008],
      };

      const mockPortal = createTestPortalClient({
        pullData: { [300008]: createdKind },
        invokeMethodResults: {
          createKind: {
            success: true,
            data: { createdFacts: [99004], entityUid: 300008 },
          },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortal,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.roles.createKind({
        name: 'performer',
        description: 'Active role',
      });

      expect(result).toHaveProperty('_uid');
      expect(result).toHaveProperty('name');
      expect(result._taxonomy).toContain(QuintessentialTypes.ROLE);
      expect(typeof result._uid).toBe('number');
    });
  });
});
