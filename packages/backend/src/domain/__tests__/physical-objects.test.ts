/**
 * Physical Objects Domain Tests
 *
 * TDD tests for PhysicalObjectsDomain methods
 */

import { PhysicalObjectsDomain } from '../physical-objects';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { createTestPortalClient } from '../../__tests__/utils/test-helpers';
import {
  PHYSICAL_OBJECT_KINDS,
  PUMP_KIND,
  VALVE_KIND,
  TEST_USER_TOKEN,
} from '../../__tests__/fixtures/entities';

describe('PhysicalObjectsDomain', () => {
  describe('getKinds()', () => {
    it('should return all Physical Object kinds', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: PHYSICAL_OBJECT_KINDS,
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKinds();

      // Assert
      expect(result).toHaveLength(4);
      expect(result).toEqual(PHYSICAL_OBJECT_KINDS);

      // Verify Portal API was called correctly
      const calls = mockPortalClient.getCallsTo('classified');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
    });

    it('should return empty array when no kinds exist', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [],
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKinds();

      // Assert
      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it('should use correct PHYSICAL_OBJECT constant', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [PUMP_KIND, VALVE_KIND],
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      await domain.getKinds();

      // Assert - verify the constant value is correct
      const calls = mockPortalClient.getCallsTo('classified');
      expect(calls[0].args[1]).toBe(730044); // PHYSICAL_OBJECT UID
    });

    it('should return kinds with proper structure', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        classifiedData: {
          [QuintessentialTypes.PHYSICAL_OBJECT]: [PUMP_KIND],
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKinds();

      // Assert - verify entity structure
      expect(result[0]).toHaveProperty('_uid');
      expect(result[0]).toHaveProperty('name');
      expect(result[0]).toHaveProperty('_taxonomy');
      expect(result[0]._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
    });
  });
});
