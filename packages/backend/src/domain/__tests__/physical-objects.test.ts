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
  TEMPERATURE_ASPECT_KIND,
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

  describe('getKind()', () => {
    it('should fetch a Physical Object kind by UID', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [PUMP_KIND._uid]: PUMP_KIND,
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKind(PUMP_KIND._uid);

      // Assert
      expect(result).toEqual(PUMP_KIND);
      expect(result._uid).toBe(PUMP_KIND._uid);
      expect(result.name).toEqual({ value: 'Pump' });

      // Verify Portal API was called correctly
      const calls = mockPortalClient.getCallsTo('modelPull');
      expect(calls).toHaveLength(1);
      expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
      expect(calls[0].args[1]).toBe(PUMP_KIND._uid);
    });

    it('should throw error when kind not found', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [999999]: null, // Not found
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act & Assert
      await expect(domain.getKind(999999)).rejects.toThrow('Physical Object kind not found');
    });

    it('should throw error when entity is not a Physical Object', async () => {
      // Arrange - TEMPERATURE_ASPECT_KIND is an Aspect, not a Physical Object
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [TEMPERATURE_ASPECT_KIND._uid]: TEMPERATURE_ASPECT_KIND,
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act & Assert
      await expect(domain.getKind(TEMPERATURE_ASPECT_KIND._uid)).rejects.toThrow(
        'Entity is not a Physical Object kind'
      );
    });

    it('should validate taxonomy includes PHYSICAL_OBJECT', async () => {
      // Arrange
      const mockPortalClient = createTestPortalClient({
        pullData: {
          [VALVE_KIND._uid]: VALVE_KIND,
        },
      });

      const domain = new PhysicalObjectsDomain(mockPortalClient, TEST_USER_TOKEN);

      // Act
      const result = await domain.getKind(VALVE_KIND._uid);

      // Assert - verify taxonomy validation
      expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
      expect(result._taxonomy).toContain(730044); // Explicit UID check
    });
  });
});
