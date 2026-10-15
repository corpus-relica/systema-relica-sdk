/**
 * Physical Object Location Operations Tests
 *
 * Tests for location operations using relation UID 5138 ("is located in").
 * Read operations delegate to invokeMethod() via the resolution layer.
 */

import { QuintessentialTypes, ResolvedEntity, ResolvedFact } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const DESK_UID = 40001;
const OFFICE_UID = 40002;
const BUILDING_UID = 40003;
const CHAIR_UID = 40004;

function mockResolved(uid: number, name: string, taxonomy: number[] = []): ResolvedEntity {
  return {
    uid,
    quintType: 'physicalObject',
    nature: 'individual',
    model: { _uid: uid, name: { value: name }, _taxonomy: taxonomy },
  };
}

function locatedFact(factUid: number, locationUid: number): ResolvedFact {
  return {
    _factUid: factUid,
    lh: { _uid: DESK_UID, name: 'desk' },
    rel: { _uid: 5138, name: 'is located in' },
    rh: { _uid: locationUid, name: 'place' },
  };
}

function resolvedResponse(entities: ResolvedEntity[]) {
  return {
    success: true as const,
    data: { createdFacts: [] as number[], deletedFacts: [] as number[], entities, facts: [] },
  };
}

describe('PhysicalObjectOperations - Location Operations', () => {
  describe('locate()', () => {
    it('should call portal.invokeMethod with correct arguments', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { createdFacts: [90006] } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.locate(DESK_UID, OFFICE_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(DESK_UID);
      expect(calls[0].args[2]).toBe('locate');
      expect(calls[0].args[3]).toEqual({ locationUid: OFFICE_UID });
      expect(calls[0].args[5]).toEqual({ collectionUid: 100 });
      expect(result.factUid).toBe(90006);
    });
  });

  describe('getLocation()', () => {
    it('should return first location via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocation: resolvedResponse([mockResolved(OFFICE_UID, 'Office')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getLocation(DESK_UID);

      expect(result).not.toBeNull();
      expect(result!._uid).toBe(OFFICE_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getLocation');
    });

    it('should return null when entity has no location', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocation: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getLocation(DESK_UID);
      expect(result).toBeNull();
    });
  });

  describe('getLocatedIn()', () => {
    it('should return located entities via invokeMethod', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocated: resolvedResponse([
            mockResolved(DESK_UID, 'Desk'),
            mockResolved(CHAIR_UID, 'Chair'),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getLocatedIn(OFFICE_UID);

      expect(result).toHaveLength(2);
      expect(result[0]._uid).toBe(DESK_UID);
      expect(result[1]._uid).toBe(CHAIR_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls[0].args[2]).toBe('getLocated');
    });

    it('should filter by kindUid', async () => {
      const DESK_KIND = 500001;
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocated: resolvedResponse([
            mockResolved(DESK_UID, 'Desk', [DESK_KIND]),
            mockResolved(CHAIR_UID, 'Chair', [500002]),
          ]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getLocatedIn(OFFICE_UID, { kindUid: DESK_KIND });

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(DESK_UID);
    });

    it('should return empty array when nothing is located at locator', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocated: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.getLocatedIn(BUILDING_UID);
      expect(result).toEqual([]);
    });
  });

  describe('isLocatedIn()', () => {
    it('should return located: true when object is at locator', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocation: resolvedResponse([mockResolved(OFFICE_UID, 'Office')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.isLocatedIn(DESK_UID, OFFICE_UID);
      expect(result.located).toBe(true);
    });

    it('should return located: false when object is not at locator', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocation: resolvedResponse([mockResolved(OFFICE_UID, 'Office')]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.isLocatedIn(DESK_UID, BUILDING_UID);
      expect(result.located).toBe(false);
    });

    it('should return located: false when object has no location', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocation: resolvedResponse([]),
        },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.isLocatedIn(DESK_UID, OFFICE_UID);
      expect(result.located).toBe(false);
    });
  });

  describe('removeFromLocation()', () => {
    it('should call invokeMethod with removeFromLocation and locationUid', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { deletedFacts: [90006] } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await sdk.physicalObjectOps.removeFromLocation(DESK_UID, OFFICE_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(DESK_UID);
      expect(calls[0].args[2]).toBe('removeFromLocation');
      expect(calls[0].args[3]).toEqual({ locationUid: OFFICE_UID });
    });

    it('answers the location fact it removed (systema-relica#1343)', async () => {
      const fact = locatedFact(90006, OFFICE_UID);
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { deletedFacts: [90006], returnMap: { removed: [fact] } } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await expect(sdk.physicalObjectOps.removeFromLocation(DESK_UID, OFFICE_UID)).resolves.toEqual({
        removed: [fact],
      });
    });

    it('answers nothing removed when it was not located there', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: { success: true, data: { deletedFacts: [], returnMap: { removed: [] } } },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await expect(sdk.physicalObjectOps.removeFromLocation(DESK_UID, OFFICE_UID)).resolves.toEqual({ removed: [] });
    });
  });

  describe('unlocate()', () => {
    it('removes each location getLocation answers, and answers all the facts removed', async () => {
      const officeFact = locatedFact(90007, OFFICE_UID);
      const buildingFact = locatedFact(90008, BUILDING_UID);
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: {
          getLocation: resolvedResponse([mockResolved(OFFICE_UID, 'office'), mockResolved(BUILDING_UID, 'building')]),
        },
      });
      // removeFromLocation answers the fact for the location it was given
      const invoke = mockPortalClient.invokeMethod.bind(mockPortalClient);
      jest.spyOn(mockPortalClient, 'invokeMethod').mockImplementation(async (...args: any[]) => {
        const [, , methodName, params] = args;
        if (methodName === 'removeFromLocation') {
          const fact = params.locationUid === OFFICE_UID ? officeFact : buildingFact;
          return { success: true, data: { returnMap: { removed: [fact] } } };
        }
        return (invoke as any)(...args);
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.unlocate(DESK_UID);

      expect(result).toEqual({ removed: [officeFact, buildingFact] });
      expect((mockPortalClient.invokeMethod as jest.Mock).mock.calls.map((c) => [c[2], c[3]])).toEqual([
        ['getLocation', {}],
        ['removeFromLocation', { locationUid: OFFICE_UID }],
        ['removeFromLocation', { locationUid: BUILDING_UID }],
      ]);
    });

    it('answers nothing removed when it is located nowhere', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResults: { getLocation: resolvedResponse([]) },
      });

      const sdk = new RelicaBackendSDK(mockPortalClient, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

      await expect(sdk.physicalObjectOps.unlocate(DESK_UID)).resolves.toEqual({ removed: [] });
      expect(mockPortalClient.getCallsTo('invokeMethod').map((c) => c.args[2])).toEqual(['getLocation']);
    });
  });
});
