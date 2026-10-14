/**
 * Physical Object Aspect Operations Tests
 *
 * Tests for addAspect delegation to method runtime.
 * Verifies that:
 * - Quantitative aspects call addQuantitativeAspect with correct params
 * - Qualified aspects call addQualifiedAspect with correct params
 * - Only the method's own params are sent (no scalarKind or name)
 */

import { QuintessentialTypes, ResolvedEntity } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

/** Test UIDs */
const OBJECT_UID = 10001;
const ASPECT_KIND_UID = 550464; // width
const MOCK_ASPECT_UID = 99001;
const MOCK_FACT_UID = 88001;

describe('PhysicalObjectOperations - Aspect Operations', () => {
  function createSdk() {
    const mockPortalClient = createTestPortalClient({
      invokeMethodResult: {
        success: true,
        data: {
          createdFacts: [MOCK_FACT_UID],
          entityUid: MOCK_ASPECT_UID,
        },
      },
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    return { sdk, mockPortalClient };
  }

  describe('addAspect() quantitative → addQuantitativeAspect', () => {
    it('should delegate to addQuantitativeAspect with only its own params', async () => {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        value: 120,
        unit: 920245, // cm
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(OBJECT_UID);
      expect(methodName).toBe('addQuantitativeAspect');
      expect(params.aspectKindUid).toBe(ASPECT_KIND_UID);
      expect(params.valueStr).toBe('120');
      expect(params.unit).toBe(920245);
      expect(Object.keys(params).sort()).toEqual(['aspectKindUid', 'unit', 'valueStr']);
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.aspectUid).toBe(MOCK_ASPECT_UID);
      expect(result.factUid).toBe(MOCK_FACT_UID);
    });
  });

  describe('addAspect() qualified → addQualifiedAspect', () => {
    it('should delegate to addQualifiedAspect when qualification is provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const QUALIFICATION_UID = 789;

      const result = await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        qualification: QUALIFICATION_UID,
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(OBJECT_UID);
      expect(methodName).toBe('addQualifiedAspect');
      expect(params.aspectKindUid).toBe(ASPECT_KIND_UID);
      expect(params.qualificationUid).toBe(QUALIFICATION_UID);
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.aspectUid).toBe(MOCK_ASPECT_UID);
      expect(result.factUid).toBe(MOCK_FACT_UID);
    });
  });

  describe('removeAspect()', () => {
    it('invokes removeAspect on the owner with only the aspect and answers removed', async () => {
      const ASPECT_UID = 88002;
      const removedFact = {
        _factUid: 77001,
        lh: { _uid: OBJECT_UID, name: 'owner' },
        rel: { _uid: 1727, name: 'has as aspect' },
        rh: { _uid: ASPECT_UID, name: 'aspect' },
      };

      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [77001, 77002, 77003], returnMap: { removed: [removedFact] } },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.removeAspect(OBJECT_UID, ASPECT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(OBJECT_UID);
      expect(calls[0].args[2]).toBe('removeAspect');
      expect(calls[0].args[3]).toEqual({ aspectUid: ASPECT_UID });
      // removed is the 1727 fact only, not every fact the cascade deleted
      expect(result).toEqual({ removed: [removedFact] });
    });
  });

  describe('getAspects()', () => {
    function mockAspect(uid: number, name: string, taxonomy: number[] = []): ResolvedEntity {
      return {
        uid,
        quintType: 'aspect',
        nature: 'individual',
        model: { _uid: uid, name: { value: name }, _taxonomy: taxonomy },
      };
    }

    function resolvedResponse(entities: ResolvedEntity[]) {
      return {
        success: true as const,
        data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities, facts: [] },
      };
    }

    it('should return aspects via invokeMethod', async () => {
      const WIDTH_UID = 60001;
      const HEIGHT_UID = 60002;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([
            mockAspect(WIDTH_UID, 'width'),
            mockAspect(HEIGHT_UID, 'height'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getAspects(OBJECT_UID);
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(WIDTH_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getAspects');
    });

    it('should filter by kindUid', async () => {
      const WIDTH_KIND = 550464;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([
            mockAspect(60001, 'width', [WIDTH_KIND]),
            mockAspect(60002, 'height', [550465]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getAspects(OBJECT_UID, { kindUid: WIDTH_KIND });
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(60001);
    });

    it('should return empty array when no aspects', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getAspects(OBJECT_UID);
      expect(result).toEqual([]);
    });
  });

  describe('hasAspect()', () => {
    function resolvedResponse(entities: ResolvedEntity[]) {
      return {
        success: true as const,
        data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities, facts: [] },
      };
    }

    it('should return true when aspect exists', async () => {
      const ASPECT_UID = 60001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([{
            uid: ASPECT_UID,
            quintType: 'aspect',
            nature: 'individual',
            model: { _uid: ASPECT_UID, name: { value: 'width' }, _taxonomy: [] },
          }]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.hasAspect(OBJECT_UID, ASPECT_UID);
      expect(result.hasAspect).toBe(true);
    });

    it('should return false when aspect does not exist', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.hasAspect(OBJECT_UID, 99999);
      expect(result.hasAspect).toBe(false);
    });
  });
});
