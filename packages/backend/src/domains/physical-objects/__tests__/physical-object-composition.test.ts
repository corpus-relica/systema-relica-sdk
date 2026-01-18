/**
 * Physical Object Composition Operations Tests
 *
 * TDD tests for composition operations using relation UID 1190 ("is part of")
 * Tests directional part-whole relationships between physical entities.
 *
 * Note: All relations are directional in expression (lh_object → rh_object).
 * IS_PART_OF has clear semantic directionality (part is part of whole),
 * while IS_CONNECTED_TO expresses bidirectional connectivity conceptually
 * but is still stored with specific lh/rh ordering.
 */

import { PhysicalObjectOperations } from '../physical-object-operations';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

// Relation UID for "is part of" (directional: part → whole)
const IS_PART_OF = 1190;

// Test entity UIDs - using a real-world example hierarchy
const SCREW_UID = 20001; // Part
const WHEEL_UID = 20002; // Whole for screw, part for car
const CAR_UID = 20003; // Whole
const ENGINE_UID = 20004; // Another part of car
const BOLT_UID = 20005; // Another screw-level part

describe('PhysicalObjectOperations - Composition Operations', () => {
  describe('makePartOf()', () => {
    it('should call portal.relate with correct arguments (part, IS_PART_OF, whole)', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({});
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.makePartOf(SCREW_UID, WHEEL_UID);

      // Assert
      const calls = mockPortalClient.getCallsTo('relate');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(SCREW_UID); // Left-hand: part
      expect(calls[0].args[2]).toBe(IS_PART_OF); // Relation type
      expect(calls[0].args[3]).toBe(WHEEL_UID); // Right-hand: whole
      expect(result).toHaveProperty('factUid');
    });
  });

  describe('addPart()', () => {
    it('should be an alias for makePartOf with reversed argument order', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({});
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - addPart(whole, part) should create same fact as makePartOf(part, whole)
      const result = await sdk.physicalObjectOps.addPart(WHEEL_UID, SCREW_UID);

      // Assert - same fact should be created: SCREW is part of WHEEL
      const calls = mockPortalClient.getCallsTo('relate');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(SCREW_UID); // Part (left-hand)
      expect(calls[0].args[2]).toBe(IS_PART_OF);
      expect(calls[0].args[3]).toBe(WHEEL_UID); // Whole (right-hand)
      expect(result).toHaveProperty('factUid');
    });
  });

  describe('removePart()', () => {
    it('should call portal.unrelate with correct arguments', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({});
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - removePart(whole, part) removes the part from the whole
      await sdk.physicalObjectOps.removePart(WHEEL_UID, SCREW_UID);

      // Assert
      const calls = mockPortalClient.getCallsTo('unrelate');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(SCREW_UID); // Part (left-hand)
      expect(calls[0].args[2]).toBe(IS_PART_OF);
      expect(calls[0].args[3]).toBe(WHEEL_UID); // Whole (right-hand)
    });
  });

  describe('isPartOf()', () => {
    it('should return true when part-whole relationship exists', async () => {
      // Arrange - SCREW is part of WHEEL
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [{ _uid: WHEEL_UID, name: { value: 'Wheel' }, _taxonomy: [] }],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.isPartOf(SCREW_UID, WHEEL_UID);

      // Assert
      expect(result.isPartOf).toBe(true);
    });

    it('should return false when part-whole relationship does not exist', async () => {
      // Arrange - SCREW is NOT part of CAR (directly)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [], // No direct wholes
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.isPartOf(SCREW_UID, CAR_UID);

      // Assert
      expect(result.isPartOf).toBe(false);
    });

    it('should return false when wholes array is undefined', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            // wholes property missing
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.isPartOf(SCREW_UID, WHEEL_UID);

      // Assert
      expect(result.isPartOf).toBe(false);
    });
  });

  describe('getParts()', () => {
    it('should return direct parts (depth 1) using reverse relation', async () => {
      // Arrange - WHEEL has SCREW and BOLT as parts
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [WHEEL_UID]: {
            _uid: WHEEL_UID,
            name: { value: 'Wheel' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            parts: [
              { _uid: SCREW_UID, name: { value: 'Screw #1' }, _taxonomy: [] },
              { _uid: BOLT_UID, name: { value: 'Bolt #1' }, _taxonomy: [] },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getParts(WHEEL_UID);

      // Assert
      expect(result).toHaveLength(2);
      expect(result.map((p) => p._uid)).toContain(SCREW_UID);
      expect(result.map((p) => p._uid)).toContain(BOLT_UID);
    });

    it('should filter parts by kindUid when specified', async () => {
      // Arrange
      const SCREW_KIND_UID = 100001;
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [WHEEL_UID]: {
            _uid: WHEEL_UID,
            name: { value: 'Wheel' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            parts: [
              {
                _uid: SCREW_UID,
                name: { value: 'Screw #1' },
                _taxonomy: [SCREW_KIND_UID],
              },
              {
                _uid: BOLT_UID,
                name: { value: 'Bolt #1' },
                _taxonomy: [100002], // Different kind
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - only get screws
      const result = await sdk.physicalObjectOps.getParts(WHEEL_UID, {
        kindUid: SCREW_KIND_UID,
      });

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(SCREW_UID);
    });

    it('should return empty array when no parts exist', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            parts: [], // Screw has no parts
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getParts(SCREW_UID);

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should traverse nested parts with depth > 1', async () => {
      // Arrange - CAR contains WHEEL, WHEEL contains SCREW (multi-level)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CAR_UID]: {
            _uid: CAR_UID,
            name: { value: 'Car' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            parts: [
              {
                _uid: WHEEL_UID,
                name: { value: 'Wheel' },
                _taxonomy: [],
                parts: [
                  { _uid: SCREW_UID, name: { value: 'Screw #1' }, _taxonomy: [] },
                ],
              },
              {
                _uid: ENGINE_UID,
                name: { value: 'Engine' },
                _taxonomy: [],
                parts: [],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - get 2 levels deep
      const result = await sdk.physicalObjectOps.getParts(CAR_UID, { depth: 2 });

      // Assert - should contain WHEEL, ENGINE, and SCREW (nested)
      expect(result).toHaveLength(3);
      expect(result.map((p) => p._uid)).toContain(WHEEL_UID);
      expect(result.map((p) => p._uid)).toContain(ENGINE_UID);
      expect(result.map((p) => p._uid)).toContain(SCREW_UID);
    });

    it('should detect and prevent circular composition', async () => {
      // Arrange - Circular: A contains B, B contains C, C contains A
      const A_UID = 30001;
      const B_UID = 30002;
      const C_UID = 30003;

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [A_UID]: {
            _uid: A_UID,
            name: { value: 'Part A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            parts: [
              {
                _uid: B_UID,
                name: { value: 'Part B' },
                _taxonomy: [],
                parts: [
                  {
                    _uid: C_UID,
                    name: { value: 'Part C' },
                    _taxonomy: [],
                    parts: [
                      // Circular reference back to A
                      { _uid: A_UID, name: { value: 'Part A' }, _taxonomy: [] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getParts(A_UID, { depth: 3 });

      // Assert - should only return B and C, not duplicate A
      expect(result).toHaveLength(2);
      expect(result.map((p) => p._uid)).toContain(B_UID);
      expect(result.map((p) => p._uid)).toContain(C_UID);
      expect(result.map((p) => p._uid)).not.toContain(A_UID);
    });
  });

  describe('getWholes()', () => {
    it('should return direct wholes (containers) for a part', async () => {
      // Arrange - SCREW is part of WHEEL
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [{ _uid: WHEEL_UID, name: { value: 'Wheel' }, _taxonomy: [] }],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getWholes(SCREW_UID);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(WHEEL_UID);
    });

    it('should traverse upward with depth > 1', async () => {
      // Arrange - SCREW → WHEEL → CAR (upward traversal)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [
              {
                _uid: WHEEL_UID,
                name: { value: 'Wheel' },
                _taxonomy: [],
                wholes: [{ _uid: CAR_UID, name: { value: 'Car' }, _taxonomy: [] }],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - get 2 levels up
      const result = await sdk.physicalObjectOps.getWholes(SCREW_UID, { depth: 2 });

      // Assert - should contain WHEEL and CAR
      expect(result).toHaveLength(2);
      expect(result.map((w) => w._uid)).toContain(WHEEL_UID);
      expect(result.map((w) => w._uid)).toContain(CAR_UID);
    });

    it('should return empty array when part has no wholes', async () => {
      // Arrange - CAR is top-level, has no containing whole
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CAR_UID]: {
            _uid: CAR_UID,
            name: { value: 'Car' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getWholes(CAR_UID);

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should detect and prevent circular upward traversal', async () => {
      // Arrange - Circular upward: A→B→C→A
      const A_UID = 30001;
      const B_UID = 30002;
      const C_UID = 30003;

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [A_UID]: {
            _uid: A_UID,
            name: { value: 'Part A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [
              {
                _uid: B_UID,
                name: { value: 'Part B' },
                _taxonomy: [],
                wholes: [
                  {
                    _uid: C_UID,
                    name: { value: 'Part C' },
                    _taxonomy: [],
                    wholes: [
                      // Circular reference back to A
                      { _uid: A_UID, name: { value: 'Part A' }, _taxonomy: [] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getWholes(A_UID, { depth: 3 });

      // Assert - should only return B and C, not duplicate A
      expect(result).toHaveLength(2);
      expect(result.map((w) => w._uid)).toContain(B_UID);
      expect(result.map((w) => w._uid)).toContain(C_UID);
      expect(result.map((w) => w._uid)).not.toContain(A_UID);
    });
  });

  describe('multi-whole support', () => {
    it('should support a part belonging to multiple wholes', async () => {
      // Arrange - SCREW is part of both WHEEL and ENGINE
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [
              { _uid: WHEEL_UID, name: { value: 'Wheel' }, _taxonomy: [] },
              { _uid: ENGINE_UID, name: { value: 'Engine' }, _taxonomy: [] },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getWholes(SCREW_UID);

      // Assert - SCREW should belong to both WHEEL and ENGINE
      expect(result).toHaveLength(2);
      expect(result.map((w) => w._uid)).toContain(WHEEL_UID);
      expect(result.map((w) => w._uid)).toContain(ENGINE_UID);
    });
  });

  describe('multi-level hierarchy (screw → wheel → car)', () => {
    it('should query full part tree from top-level entity', async () => {
      // Arrange - CAR → [WHEEL, ENGINE], WHEEL → [SCREW, BOLT]
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CAR_UID]: {
            _uid: CAR_UID,
            name: { value: 'Car' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            parts: [
              {
                _uid: WHEEL_UID,
                name: { value: 'Wheel' },
                _taxonomy: [],
                parts: [
                  { _uid: SCREW_UID, name: { value: 'Screw #1' }, _taxonomy: [] },
                  { _uid: BOLT_UID, name: { value: 'Bolt #1' }, _taxonomy: [] },
                ],
              },
              {
                _uid: ENGINE_UID,
                name: { value: 'Engine' },
                _taxonomy: [],
                parts: [],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - get all parts at all levels
      const result = await sdk.physicalObjectOps.getParts(CAR_UID, { depth: 3 });

      // Assert - should contain WHEEL, ENGINE, SCREW, and BOLT
      expect(result).toHaveLength(4);
      expect(result.map((p) => p._uid)).toContain(WHEEL_UID);
      expect(result.map((p) => p._uid)).toContain(ENGINE_UID);
      expect(result.map((p) => p._uid)).toContain(SCREW_UID);
      expect(result.map((p) => p._uid)).toContain(BOLT_UID);
    });

    it('should query full container chain from leaf entity', async () => {
      // Arrange - SCREW → WHEEL → CAR (upward)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [SCREW_UID]: {
            _uid: SCREW_UID,
            name: { value: 'Screw #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            wholes: [
              {
                _uid: WHEEL_UID,
                name: { value: 'Wheel' },
                _taxonomy: [],
                wholes: [
                  {
                    _uid: CAR_UID,
                    name: { value: 'Car' },
                    _taxonomy: [],
                    wholes: [], // CAR is top-level
                  },
                ],
              },
            ],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - get full container chain
      const result = await sdk.physicalObjectOps.getWholes(SCREW_UID, { depth: 3 });

      // Assert - should contain WHEEL and CAR
      expect(result).toHaveLength(2);
      expect(result.map((w) => w._uid)).toContain(WHEEL_UID);
      expect(result.map((w) => w._uid)).toContain(CAR_UID);
    });
  });
});
