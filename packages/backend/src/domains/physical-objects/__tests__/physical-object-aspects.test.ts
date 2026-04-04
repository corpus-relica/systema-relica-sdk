/**
 * Physical Object Aspect Operations Tests
 *
 * Tests for addAspect delegation to method runtime.
 * Verifies that:
 * - Quantitative aspects call addQuantitativeAspect with correct params
 * - Qualified aspects call addQualifiedAspect with correct params
 * - Default scalarKind (RATIONAL_NUMBER) is applied when omitted
 */

import { ScalarKinds, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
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
    it('should delegate to addQuantitativeAspect with default scalarKind', async () => {
      const { sdk, mockPortalClient } = createSdk();

      const result = await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        value: 120,
        unit: 920245, // cm
        name: 'width',
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params] = invokeCalls[0].args;
      expect(entityUid).toBe(OBJECT_UID);
      expect(methodName).toBe('addQuantitativeAspect');
      expect(params.aspectKindUid).toBe(ASPECT_KIND_UID);
      expect(params.valueStr).toBe('120');
      expect(params.scalarKind).toBe(ScalarKinds.RATIONAL_NUMBER);
      expect(params.unit).toBe(920245);
      expect(params.collectionUid).toBe(100); // from TEST_USER_TOKEN defaultCollectionId

      expect(result.aspectUid).toBe(MOCK_ASPECT_UID);
      expect(result.factUid).toBe(MOCK_FACT_UID);
    });

    it('should respect explicit scalarKind when provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const CUSTOM_SCALAR_KIND = 999999;

      await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        value: 42,
        scalarKind: CUSTOM_SCALAR_KIND,
        unit: 920245,
        name: 'width',
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, , , params] = invokeCalls[0].args;
      expect(params.scalarKind).toBe(CUSTOM_SCALAR_KIND);
    });
  });

  describe('addAspect() qualified → addQualifiedAspect', () => {
    it('should delegate to addQualifiedAspect when qualification is provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const QUALIFICATION_UID = 789;

      const result = await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        qualification: QUALIFICATION_UID,
        name: 'color',
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params] = invokeCalls[0].args;
      expect(entityUid).toBe(OBJECT_UID);
      expect(methodName).toBe('addQualifiedAspect');
      expect(params.aspectKindUid).toBe(ASPECT_KIND_UID);
      expect(params.qualificationUid).toBe(QUALIFICATION_UID);
      expect(params.collectionUid).toBe(100); // from TEST_USER_TOKEN defaultCollectionId

      expect(result.aspectUid).toBe(MOCK_ASPECT_UID);
      expect(result.factUid).toBe(MOCK_FACT_UID);
    });
  });

  describe('removeAspect()', () => {
    it('should call invokeMethod with correct removeAspect params', async () => {
      const FACT_UID = 77001;
      const ASPECT_UID = 88002;

      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.removeAspect(FACT_UID, ASPECT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(calls[0].args[2]).toBe('removeAspect');
      expect(calls[0].args[3]).toEqual({ factUid: FACT_UID, aspectUid: ASPECT_UID });
    });
  });
});
