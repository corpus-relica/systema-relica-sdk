/**
 * State Aspect Operations Tests
 *
 * Tests for State.addAspect / removeAspect / getAspects delegation to the
 * archivist method runtime. Archivist dual-registered these methods on
 * State in corpus-relica/systema-relica#698.
 *
 * Mirrors physical-object-aspects.test.ts structure.
 */

import { ScalarKinds, QuintessentialTypes, ResolvedEntity } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

/** Test UIDs */
const STATE_UID = 20001;
const ASPECT_KIND_UID = 550464; // e.g., sootiness
const MOCK_ASPECT_UID = 99001;
const MOCK_FACT_UID = 88001;

describe('StateOperations - Aspect Operations', () => {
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

      const result = await sdk.states.addAspect(STATE_UID, ASPECT_KIND_UID, {
        value: 500,
        unit: 920247, // celsius
        name: 'temperature',
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(STATE_UID);
      expect(methodName).toBe('addQuantitativeAspect');
      expect(params.aspectKindUid).toBe(ASPECT_KIND_UID);
      expect(params.valueStr).toBe('500');
      expect(params.scalarKind).toBe(ScalarKinds.RATIONAL_NUMBER);
      expect(params.unit).toBe(920247);
      expect(params.collectionUid).toBeUndefined();
      expect(options).toEqual({ collectionUid: 100 });

      expect(result.aspectUid).toBe(MOCK_ASPECT_UID);
      expect(result.factUid).toBe(MOCK_FACT_UID);
    });

    it('should respect explicit scalarKind when provided', async () => {
      const { sdk, mockPortalClient } = createSdk();
      const CUSTOM_SCALAR_KIND = 999999;

      await sdk.states.addAspect(STATE_UID, ASPECT_KIND_UID, {
        value: 42,
        scalarKind: CUSTOM_SCALAR_KIND,
        unit: 920247,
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
      const QUALIFICATION_UID = 789; // e.g., soot-stained

      const result = await sdk.states.addAspect(STATE_UID, ASPECT_KIND_UID, {
        qualification: QUALIFICATION_UID,
        name: 'sootiness',
      });

      const invokeCalls = mockPortalClient.getCallsTo('invokeMethod');
      expect(invokeCalls).toHaveLength(1);

      const [, entityUid, methodName, params, , options] = invokeCalls[0].args;
      expect(entityUid).toBe(STATE_UID);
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
    it('should dispatch on QuintessentialTypes.STATE with removeAspect method', async () => {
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

      await sdk.states.removeAspect(FACT_UID, ASPECT_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.STATE);
      expect(calls[0].args[2]).toBe('removeAspect');
      expect(calls[0].args[3]).toEqual({ factUid: FACT_UID, aspectUid: ASPECT_UID });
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

    it('should return aspects via invokeMethod on state UID', async () => {
      const SOOTINESS_UID = 60001;
      const TEMPERATURE_UID = 60002;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([
            mockAspect(SOOTINESS_UID, 'sootiness'),
            mockAspect(TEMPERATURE_UID, 'temperature'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getAspects(STATE_UID);
      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(SOOTINESS_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[1]).toBe(STATE_UID);
      expect(calls[0].args[2]).toBe('getAspects');
    });

    it('should filter by kindUid', async () => {
      const SOOTINESS_KIND = 550464;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([
            mockAspect(60001, 'sootiness', [SOOTINESS_KIND]),
            mockAspect(60002, 'temperature', [550465]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getAspects(STATE_UID, { kindUid: SOOTINESS_KIND });
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(60001);
    });

    it('should return empty array when no aspects', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getAspects: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(
        mockPortalClient,
        createTestCacheAdapter(),
        createTestPubSubAdapter()
      ).withToken(TEST_USER_TOKEN);

      const result = await sdk.states.getAspects(STATE_UID);
      expect(result).toEqual([]);
    });
  });
});
