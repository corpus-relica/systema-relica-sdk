/**
 * Physical Object Containment Operations Tests
 *
 * TDD tests for containment operations using relation UID 4692 ("is contained by")
 * Tests spatial enclosure relationships between physical entities.
 *
 * Note: All relations are directional in expression (lh_object → rh_object).
 * IS_CONTAINED_BY expresses that an item is spatially inside a container.
 * Containment (4692) is temporary spatial enclosure, unlike Composition (1190)
 * which represents permanent structural part-whole relationships.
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

// Relation UID for "is contained by" (directional: item → container)
const IS_CONTAINED_BY = 4692;

// Test entity UIDs - nested containment hierarchy
const TOOL_UID = 30001; // Item (lowest level)
const DRAWER_UID = 30002; // Container for tool, contained by toolbox
const TOOLBOX_UID = 30003; // Container for drawer, contained by cabinet
const CABINET_UID = 30004; // Top-level container
const WRENCH_UID = 30005; // Another tool

describe('PhysicalObjectOperations - Containment Operations', () => {
  describe('putIn()', () => {
    it('should call portal.relate with correct arguments (item, IS_CONTAINED_BY, container)', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({});
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - putIn(container, item) creates item IS_CONTAINED_BY container
      const result = await sdk.physicalObjectOps.putIn(DRAWER_UID, TOOL_UID);

      // Assert
      const calls = mockPortalClient.getCallsTo('relate');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(TOOL_UID); // Left-hand: item
      expect(calls[0].args[2]).toBe(IS_CONTAINED_BY); // Relation type
      expect(calls[0].args[3]).toBe(DRAWER_UID); // Right-hand: container
      expect(result).toHaveProperty('factUid');
    });
  });

  describe('putInto()', () => {
    it('should be an alias for putIn with reversed argument order', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({});
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - putInto(item, container) should create same fact as putIn(container, item)
      const result = await sdk.physicalObjectOps.putInto(TOOL_UID, DRAWER_UID);

      // Assert - same fact should be created: TOOL is contained by DRAWER
      const calls = mockPortalClient.getCallsTo('relate');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[1]).toBe(TOOL_UID); // Item (left-hand)
      expect(calls[0].args[2]).toBe(IS_CONTAINED_BY);
      expect(calls[0].args[3]).toBe(DRAWER_UID); // Container (right-hand)
      expect(result).toHaveProperty('factUid');
    });
  });

  describe('takeOut()', () => {
    it('should call portal.unrelate with correct arguments', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({});
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act - takeOut(container, item) removes the item from the container
      await sdk.physicalObjectOps.takeOut(DRAWER_UID, TOOL_UID);

      // Assert
      const calls = mockPortalClient.getCallsTo('unrelate');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(TOOL_UID); // Item (left-hand)
      expect(calls[0].args[2]).toBe(IS_CONTAINED_BY);
      expect(calls[0].args[3]).toBe(DRAWER_UID); // Container (right-hand)
    });
  });

  describe('contains()', () => {
    it('should return true when containment relationship exists', async () => {
      // Arrange - TOOL is contained by DRAWER
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [DRAWER_UID]: {
            _uid: DRAWER_UID,
            name: { value: 'Drawer #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [{ _uid: TOOL_UID, name: { value: 'Tool' }, _taxonomy: [] }],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.contains(DRAWER_UID, TOOL_UID);

      // Assert
      expect(result.contains).toBe(true);
    });

    it('should return false when containment relationship does not exist', async () => {
      // Arrange - TOOL is NOT contained by CABINET (directly)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CABINET_UID]: {
            _uid: CABINET_UID,
            name: { value: 'Cabinet' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [], // No direct contents
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.contains(CABINET_UID, TOOL_UID);

      // Assert
      expect(result.contains).toBe(false);
    });

    it('should return false when contents array is undefined', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [DRAWER_UID]: {
            _uid: DRAWER_UID,
            name: { value: 'Drawer #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            // contents property missing
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.contains(DRAWER_UID, TOOL_UID);

      // Assert
      expect(result.contains).toBe(false);
    });
  });

  describe('getContents()', () => {
    it('should return direct contents (depth 1) using reverse relation', async () => {
      // Arrange - DRAWER contains TOOL and WRENCH
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [DRAWER_UID]: {
            _uid: DRAWER_UID,
            name: { value: 'Drawer #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [
              { _uid: TOOL_UID, name: { value: 'Tool' }, _taxonomy: [] },
              { _uid: WRENCH_UID, name: { value: 'Wrench' }, _taxonomy: [] },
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
      const result = await sdk.physicalObjectOps.getContents(DRAWER_UID);

      // Assert
      expect(result).toHaveLength(2);
      expect(result.map((c) => c._uid)).toContain(TOOL_UID);
      expect(result.map((c) => c._uid)).toContain(WRENCH_UID);
    });

    it('should filter contents by kindUid when specified', async () => {
      // Arrange
      const TOOL_KIND_UID = 100001;
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [DRAWER_UID]: {
            _uid: DRAWER_UID,
            name: { value: 'Drawer #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [
              {
                _uid: TOOL_UID,
                name: { value: 'Tool' },
                _taxonomy: [TOOL_KIND_UID],
              },
              {
                _uid: WRENCH_UID,
                name: { value: 'Wrench' },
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

      // Act - only get tools
      const result = await sdk.physicalObjectOps.getContents(DRAWER_UID, {
        kindUid: TOOL_KIND_UID,
      });

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(TOOL_UID);
    });

    it('should return empty array when no contents exist', async () => {
      // Arrange - Empty drawer
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [DRAWER_UID]: {
            _uid: DRAWER_UID,
            name: { value: 'Drawer #1' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [], // Empty container
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getContents(DRAWER_UID);

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should traverse nested containers with depth > 1', async () => {
      // Arrange - CABINET contains TOOLBOX, TOOLBOX contains DRAWER, DRAWER contains TOOL (multi-level)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CABINET_UID]: {
            _uid: CABINET_UID,
            name: { value: 'Cabinet' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [
              {
                _uid: TOOLBOX_UID,
                name: { value: 'Toolbox' },
                _taxonomy: [],
                contents: [
                  {
                    _uid: DRAWER_UID,
                    name: { value: 'Drawer' },
                    _taxonomy: [],
                    contents: [
                      { _uid: TOOL_UID, name: { value: 'Tool' }, _taxonomy: [] },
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

      // Act - get 3 levels deep
      const result = await sdk.physicalObjectOps.getContents(CABINET_UID, { depth: 3 });

      // Assert - should contain TOOLBOX, DRAWER, and TOOL (nested)
      expect(result).toHaveLength(3);
      expect(result.map((c) => c._uid)).toContain(TOOLBOX_UID);
      expect(result.map((c) => c._uid)).toContain(DRAWER_UID);
      expect(result.map((c) => c._uid)).toContain(TOOL_UID);
    });

    it('should detect and prevent circular containment', async () => {
      // Arrange - Circular: A contains B, B contains C, C contains A
      const A_UID = 40001;
      const B_UID = 40002;
      const C_UID = 40003;

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [A_UID]: {
            _uid: A_UID,
            name: { value: 'Container A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [
              {
                _uid: B_UID,
                name: { value: 'Container B' },
                _taxonomy: [],
                contents: [
                  {
                    _uid: C_UID,
                    name: { value: 'Container C' },
                    _taxonomy: [],
                    contents: [
                      // Circular reference back to A
                      { _uid: A_UID, name: { value: 'Container A' }, _taxonomy: [] },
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
      const result = await sdk.physicalObjectOps.getContents(A_UID, { depth: 3 });

      // Assert - should only return B and C, not duplicate A
      expect(result).toHaveLength(2);
      expect(result.map((c) => c._uid)).toContain(B_UID);
      expect(result.map((c) => c._uid)).toContain(C_UID);
      expect(result.map((c) => c._uid)).not.toContain(A_UID);
    });
  });

  describe('getContainers()', () => {
    it('should return direct containers for an item', async () => {
      // Arrange - TOOL is contained by DRAWER
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TOOL_UID]: {
            _uid: TOOL_UID,
            name: { value: 'Tool' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            containers: [
              { _uid: DRAWER_UID, name: { value: 'Drawer #1' }, _taxonomy: [] },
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
      const result = await sdk.physicalObjectOps.getContainers(TOOL_UID);

      // Assert
      expect(result).toHaveLength(1);
      expect(result[0]._uid).toBe(DRAWER_UID);
    });

    it('should traverse upward with depth > 1', async () => {
      // Arrange - TOOL → DRAWER → TOOLBOX → CABINET (upward traversal)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TOOL_UID]: {
            _uid: TOOL_UID,
            name: { value: 'Tool' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            containers: [
              {
                _uid: DRAWER_UID,
                name: { value: 'Drawer #1' },
                _taxonomy: [],
                containers: [
                  {
                    _uid: TOOLBOX_UID,
                    name: { value: 'Toolbox' },
                    _taxonomy: [],
                    containers: [
                      {
                        _uid: CABINET_UID,
                        name: { value: 'Cabinet' },
                        _taxonomy: [],
                      },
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

      // Act - get 3 levels up
      const result = await sdk.physicalObjectOps.getContainers(TOOL_UID, { depth: 3 });

      // Assert - should contain DRAWER, TOOLBOX, and CABINET
      expect(result).toHaveLength(3);
      expect(result.map((c) => c._uid)).toContain(DRAWER_UID);
      expect(result.map((c) => c._uid)).toContain(TOOLBOX_UID);
      expect(result.map((c) => c._uid)).toContain(CABINET_UID);
    });

    it('should return empty array when item has no containers', async () => {
      // Arrange - CABINET is top-level, not contained by anything
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CABINET_UID]: {
            _uid: CABINET_UID,
            name: { value: 'Cabinet' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            containers: [],
          },
        },
      });
      const mockCache = createTestCacheAdapter();
      const mockPubSub = createTestPubSubAdapter();

      const sdk = new RelicaBackendSDK(mockPortalClient, mockCache, mockPubSub, {
        userToken: TEST_USER_TOKEN,
      });

      // Act
      const result = await sdk.physicalObjectOps.getContainers(CABINET_UID);

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should detect and prevent circular upward traversal', async () => {
      // Arrange - Circular upward: A→B→C→A
      const A_UID = 40001;
      const B_UID = 40002;
      const C_UID = 40003;

      const mockPortalClient = createTestPortalClient({
        pullData: {
          [A_UID]: {
            _uid: A_UID,
            name: { value: 'Container A' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            containers: [
              {
                _uid: B_UID,
                name: { value: 'Container B' },
                _taxonomy: [],
                containers: [
                  {
                    _uid: C_UID,
                    name: { value: 'Container C' },
                    _taxonomy: [],
                    containers: [
                      // Circular reference back to A
                      { _uid: A_UID, name: { value: 'Container A' }, _taxonomy: [] },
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
      const result = await sdk.physicalObjectOps.getContainers(A_UID, { depth: 3 });

      // Assert - should only return B and C, not duplicate A
      expect(result).toHaveLength(2);
      expect(result.map((c) => c._uid)).toContain(B_UID);
      expect(result.map((c) => c._uid)).toContain(C_UID);
      expect(result.map((c) => c._uid)).not.toContain(A_UID);
    });
  });

  describe('multi-container support', () => {
    it('should support an item being in multiple containers simultaneously', async () => {
      // Arrange - TOOL is contained by both DRAWER and TOOLBOX
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TOOL_UID]: {
            _uid: TOOL_UID,
            name: { value: 'Tool' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            containers: [
              { _uid: DRAWER_UID, name: { value: 'Drawer #1' }, _taxonomy: [] },
              { _uid: TOOLBOX_UID, name: { value: 'Toolbox' }, _taxonomy: [] },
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
      const result = await sdk.physicalObjectOps.getContainers(TOOL_UID);

      // Assert - TOOL should be in both DRAWER and TOOLBOX
      expect(result).toHaveLength(2);
      expect(result.map((c) => c._uid)).toContain(DRAWER_UID);
      expect(result.map((c) => c._uid)).toContain(TOOLBOX_UID);
    });
  });

  describe('multi-level hierarchy (cabinet → toolbox → drawer → tool)', () => {
    it('should query full contents tree from top-level container', async () => {
      // Arrange - CABINET → TOOLBOX, TOOLBOX → [DRAWER, WRENCH], DRAWER → TOOL
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [CABINET_UID]: {
            _uid: CABINET_UID,
            name: { value: 'Cabinet' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            contents: [
              {
                _uid: TOOLBOX_UID,
                name: { value: 'Toolbox' },
                _taxonomy: [],
                contents: [
                  {
                    _uid: DRAWER_UID,
                    name: { value: 'Drawer' },
                    _taxonomy: [],
                    contents: [
                      { _uid: TOOL_UID, name: { value: 'Tool' }, _taxonomy: [] },
                    ],
                  },
                  {
                    _uid: WRENCH_UID,
                    name: { value: 'Wrench' },
                    _taxonomy: [],
                    contents: [],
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

      // Act - get all contents at all levels
      const result = await sdk.physicalObjectOps.getContents(CABINET_UID, {
        depth: 4,
      });

      // Assert - should contain TOOLBOX, DRAWER, WRENCH, and TOOL
      expect(result).toHaveLength(4);
      expect(result.map((c) => c._uid)).toContain(TOOLBOX_UID);
      expect(result.map((c) => c._uid)).toContain(DRAWER_UID);
      expect(result.map((c) => c._uid)).toContain(WRENCH_UID);
      expect(result.map((c) => c._uid)).toContain(TOOL_UID);
    });

    it('should query full container chain from leaf item', async () => {
      // Arrange - TOOL → DRAWER → TOOLBOX → CABINET (upward)
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TOOL_UID]: {
            _uid: TOOL_UID,
            name: { value: 'Tool' },
            _taxonomy: [QuintessentialTypes.PHYSICAL_OBJECT],
            containers: [
              {
                _uid: DRAWER_UID,
                name: { value: 'Drawer' },
                _taxonomy: [],
                containers: [
                  {
                    _uid: TOOLBOX_UID,
                    name: { value: 'Toolbox' },
                    _taxonomy: [],
                    containers: [
                      {
                        _uid: CABINET_UID,
                        name: { value: 'Cabinet' },
                        _taxonomy: [],
                        containers: [], // CABINET is top-level
                      },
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

      // Act - get full container chain
      const result = await sdk.physicalObjectOps.getContainers(TOOL_UID, { depth: 4 });

      // Assert - should contain DRAWER, TOOLBOX, and CABINET
      expect(result).toHaveLength(3);
      expect(result.map((c) => c._uid)).toContain(DRAWER_UID);
      expect(result.map((c) => c._uid)).toContain(TOOLBOX_UID);
      expect(result.map((c) => c._uid)).toContain(CABINET_UID);
    });
  });
});
