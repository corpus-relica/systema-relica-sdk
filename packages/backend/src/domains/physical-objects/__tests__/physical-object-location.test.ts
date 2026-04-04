/**
 * Physical Object Location Operations Tests
 *
 * TDD tests for location operations using relation UID 5138 ("is located in")
 * Tests spatial location relationships between physical entities.
 */

import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

// Relation UID for "is located in" (directional: object -> locator)
const IS_LOCATED_IN = 5138;

// Test entity UIDs
const OBJECT_UID = 40001;
const LOCATOR_UID = 40002;
const LOCATOR_ALT_UID = 40003;
const KIND_UID = 40004;

const buildSdk = (pullData?: Record<number, any>) => {
  const mockPortalClient = createTestPortalClient({ pullData });
  const mockCache = createTestCacheAdapter();
  const mockPubSub = createTestPubSubAdapter();

  const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

  return { sdk, mockPortalClient };
};

describe('PhysicalObjectOperations - Location Operations', () => {
  describe('locate()', () => {
    it('should call portal.invokeMethod with correct arguments', async () => {
      const mockPortalClient = createTestPortalClient({
        invokeMethodResult: {
          success: true,
          data: {
            createdFacts: [93001],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      const result = await sdk.physicalObjectOps.locate(OBJECT_UID, LOCATOR_UID);

      const calls = mockPortalClient.getCallsTo('invokeMethod');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(OBJECT_UID);
      expect(calls[0].args[2]).toBe('locate');
      expect(calls[0].args[3]).toEqual({
        locationUid: LOCATOR_UID,
        collectionUid: 100,
      });
      expect(result.factUid).toBe(93001);
    });
  });

  describe('unlocate()', () => {
    it('should remove all existing location relations', async () => {
      const { sdk, mockPortalClient } = buildSdk({
        [OBJECT_UID]: {
          _uid: OBJECT_UID,
          name: { value: 'Object' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locations: [
            { _uid: LOCATOR_UID, name: { value: 'Room' }, _taxonomy: [] },
            { _uid: LOCATOR_ALT_UID, name: { value: 'City' }, _taxonomy: [] },
          ],
        },
      });

      await sdk.physicalObjectOps.unlocate(OBJECT_UID);

      const calls = mockPortalClient.getCallsTo('unrelate');
      expect(calls).toHaveLength(2);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(OBJECT_UID);
      expect(calls[0].args[2]).toBe(IS_LOCATED_IN);
      expect(calls[0].args[3]).toBe(LOCATOR_UID);
      expect(calls[1].args[1]).toBe(OBJECT_UID);
      expect(calls[1].args[2]).toBe(IS_LOCATED_IN);
      expect(calls[1].args[3]).toBe(LOCATOR_ALT_UID);
    });

    it('should not call unrelate when no locations exist', async () => {
      const { sdk, mockPortalClient } = buildSdk({
        [OBJECT_UID]: {
          _uid: OBJECT_UID,
          name: { value: 'Object' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locations: [],
        },
      });

      await sdk.physicalObjectOps.unlocate(OBJECT_UID);

      const calls = mockPortalClient.getCallsTo('unrelate');
      expect(calls).toHaveLength(0);
    });
  });

  describe('isLocatedIn()', () => {
    it('should return located true with factUids when relation exists', async () => {
      const { sdk } = buildSdk({
        [OBJECT_UID]: {
          _uid: OBJECT_UID,
          name: { value: 'Object' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locations: [
            { _uid: LOCATOR_UID, _factUid: 9001, name: { value: 'Room' }, _taxonomy: [] },
            { _uid: LOCATOR_ALT_UID, _factUid: 9002, name: { value: 'City' }, _taxonomy: [] },
          ],
        },
      });

      const result = await sdk.physicalObjectOps.isLocatedIn(OBJECT_UID, LOCATOR_UID);

      expect(result.located).toBe(true);
      expect(result.factUids).toEqual([9001]);
    });

    it('should return located false when relation does not exist', async () => {
      const { sdk } = buildSdk({
        [OBJECT_UID]: {
          _uid: OBJECT_UID,
          name: { value: 'Object' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locations: [{ _uid: LOCATOR_ALT_UID, name: { value: 'City' }, _taxonomy: [] }],
        },
      });

      const result = await sdk.physicalObjectOps.isLocatedIn(OBJECT_UID, LOCATOR_UID);

      expect(result.located).toBe(false);
      expect(result.factUids).toBeUndefined();
    });
  });

  describe('getLocation()', () => {
    it('should return the first location when multiple exist', async () => {
      const { sdk } = buildSdk({
        [OBJECT_UID]: {
          _uid: OBJECT_UID,
          name: { value: 'Object' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locations: [
            { _uid: LOCATOR_UID, name: { value: 'Room' }, _taxonomy: [] },
            { _uid: LOCATOR_ALT_UID, name: { value: 'City' }, _taxonomy: [] },
          ],
        },
      });

      const result = await sdk.physicalObjectOps.getLocation(OBJECT_UID);

      expect(result?._uid).toBe(LOCATOR_UID);
    });

    it('should return null when no locations exist', async () => {
      const { sdk } = buildSdk({
        [OBJECT_UID]: {
          _uid: OBJECT_UID,
          name: { value: 'Object' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locations: [],
        },
      });

      const result = await sdk.physicalObjectOps.getLocation(OBJECT_UID);

      expect(result).toBeNull();
    });
  });

  describe('getLocatedIn()', () => {
    it('should return entities located in the locator', async () => {
      const { sdk } = buildSdk({
        [LOCATOR_UID]: {
          _uid: LOCATOR_UID,
          name: { value: 'Room' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locatedIn: [
            { _uid: OBJECT_UID, name: { value: 'Object' }, _taxonomy: [KIND_UID] },
          ],
        },
      });

      const result = await sdk.physicalObjectOps.getLocatedIn(LOCATOR_UID);

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(OBJECT_UID);
    });

    it('should filter located entities by kind when specified', async () => {
      const { sdk } = buildSdk({
        [LOCATOR_UID]: {
          _uid: LOCATOR_UID,
          name: { value: 'Room' },
          _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
          locatedIn: [
            { _uid: OBJECT_UID, name: { value: 'Object' }, _taxonomy: [KIND_UID] },
            { _uid: LOCATOR_ALT_UID, name: { value: 'Other' }, _taxonomy: [] },
          ],
        },
      });

      const result = await sdk.physicalObjectOps.getLocatedIn(LOCATOR_UID, { kindUid: KIND_UID });

      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(OBJECT_UID);
    });
  });
});
