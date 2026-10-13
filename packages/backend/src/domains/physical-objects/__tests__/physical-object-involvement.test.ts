/**
 * PhysicalObject Involvement Operations Tests
 *
 * Tests for PO-perspective addInvolvement / removeInvolvement —
 * dual-perspective symmetry with sdk.occurrences.* (archivist #702).
 */

import {
  INVOLVEMENT_AS_PARTICIPANT,
  IS_INVOLVED_IN,
} from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const PO_UID = 20001;
const OCCURRENCE_UID = 50001;
const MOCK_FACT_UID = 94501;

describe('PhysicalObjectOperations - Involvement (dual-perspective)', () => {
  describe('addInvolvement()', () => {
    it('should dispatch on poUid with occurrenceUid + involvementRelUid', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.addInvolvement(
        PO_UID,
        OCCURRENCE_UID,
        INVOLVEMENT_AS_PARTICIPANT
      );

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      const [token, entityUid, methodName, params, , options] = calls[0].args;

      expect(token).toBe(TEST_USER_TOKEN);
      expect(entityUid).toBe(PO_UID); // PO-dispatched
      expect(methodName).toBe('addInvolvement');
      expect(params).toEqual({
        occurrenceUid: OCCURRENCE_UID,
        involvementRelUid: INVOLVEMENT_AS_PARTICIPANT,
      });
      expect(options).toEqual({ collectionUid: 100 });
      expect(result.factUids).toEqual([MOCK_FACT_UID]);
    });

    it('should accept generic IS_INVOLVED_IN', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { createdFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.addInvolvement(PO_UID, OCCURRENCE_UID, IS_INVOLVED_IN);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[3].involvementRelUid).toBe(IS_INVOLVED_IN);
    });
  });

  describe('removeInvolvement()', () => {
    it('should dispatch on poUid with the full triple (query-based)', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: { deletedFacts: [MOCK_FACT_UID] },
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.removeInvolvement(
        PO_UID,
        OCCURRENCE_UID,
        INVOLVEMENT_AS_PARTICIPANT
      );

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(PO_UID);
      expect(calls[0].args[2]).toBe('removeInvolvement');
      expect(calls[0].args[3]).toEqual({
        occurrenceUid: OCCURRENCE_UID,
        involvementRelUid: INVOLVEMENT_AS_PARTICIPANT,
      });
    });
  });
});
