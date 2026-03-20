/**
 * Physical Object Aspect Operations Tests
 *
 * Tests for addAspect default scalarKind behavior.
 * Verifies that RATIONAL_NUMBER is used when scalarKind is omitted,
 * and explicit scalarKind values are respected when provided.
 */

import { ScalarKinds } from '@corpus-relica/sdk-protocol';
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

describe('PhysicalObjectOperations - Aspect Operations', () => {
  function createSdk() {
    const mockPortalClient = createTestPortalClient({
      scaffoldData: {
        success: true,
        data: { facts: [{ lh_object_uid: 1, rel_type_uid: 1225, rh_object_uid: ASPECT_KIND_UID }] },
      } as any,
    });

    // Mock modelPersist to return a created aspect UID
    (mockPortalClient as any).modelPersist = async (...args: any[]) => {
      (mockPortalClient as any).calls.push({ method: 'modelPersist', args, timestamp: Date.now() });
      return {
        success: true,
        data: { created: [{ lh_object_uid: 99001 }] },
      };
    };

    // Mock relate for qualified aspect creation (IS_QUALIFIED_AS)
    (mockPortalClient as any).relate = async (...args: any[]) => {
      (mockPortalClient as any).calls.push({ method: 'relate', args, timestamp: Date.now() });
      return {
        success: true,
        data: { success: true, fact: { fact_uid: 88001, lh_object_uid: args[1], rel_type_uid: args[2], rh_object_uid: args[3] } },
      };
    };

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    return { sdk, mockPortalClient };
  }

  describe('addAspect() default scalarKind', () => {
    it('should default scalarKind to RATIONAL_NUMBER when omitted', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        value: 120,
        unit: 920245, // cm
        name: 'width',
      });

      // Check modelScaffold was called with scalarKind in the spec
      const scaffoldCalls = mockPortalClient.getCallsTo('modelScaffold');
      expect(scaffoldCalls).toHaveLength(1);

      const spec = scaffoldCalls[0].args[1]; // second arg is spec
      // The value spec should include _type with RATIONAL_NUMBER
      expect(spec.value._type).toEqual([1726, ScalarKinds.RATIONAL_NUMBER]);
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

      const scaffoldCalls = mockPortalClient.getCallsTo('modelScaffold');
      expect(scaffoldCalls).toHaveLength(1);

      const spec = scaffoldCalls[0].args[1];
      expect(spec.value._type).toEqual([1726, CUSTOM_SCALAR_KIND]);
    });

    it('should not affect qualified aspects (no value)', async () => {
      const { sdk, mockPortalClient } = createSdk();

      await sdk.physicalObjectOps.addAspect(OBJECT_UID, ASPECT_KIND_UID, {
        qualification: 789,
        name: 'color',
      });

      const scaffoldCalls = mockPortalClient.getCallsTo('modelScaffold');
      expect(scaffoldCalls).toHaveLength(1);

      const spec = scaffoldCalls[0].args[1];
      // Qualified aspects use QUALIFIED_ASPECT_SPEC — no value._type
      expect(spec.value).toBeUndefined();
    });
  });
});
