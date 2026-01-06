/**
 * Test Fixtures - Entity Data
 *
 * Reusable entity data for unit tests
 */

import { EntityData } from '@corpus-relica/sdk-protocol';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';

/**
 * Sample Physical Object Kinds
 */
export const PUMP_KIND: EntityData = {
  _uid: 100001,
  name: { value: 'Pump' },
  kindUid: QuintessentialTypes.PHYSICAL_OBJECT,
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100001],
};

export const CENTRIFUGAL_PUMP_KIND: EntityData = {
  _uid: 100002,
  name: { value: 'Centrifugal Pump' },
  kindUid: QuintessentialTypes.PHYSICAL_OBJECT,
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100001, 100002],
};

export const VALVE_KIND: EntityData = {
  _uid: 100003,
  name: { value: 'Valve' },
  kindUid: QuintessentialTypes.PHYSICAL_OBJECT,
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100003],
};

export const TABLE_KIND: EntityData = {
  _uid: 100004,
  name: { value: 'Table' },
  kindUid: QuintessentialTypes.PHYSICAL_OBJECT,
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100004],
};

/**
 * Sample Physical Object Instances
 */
export const PUMP_42: EntityData = {
  _uid: 200001,
  name: { value: 'Pump-42' },
  kindUid: 100001, // PUMP_KIND
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100001],
};

export const VALVE_7: EntityData = {
  _uid: 200002,
  name: { value: 'Valve-7' },
  kindUid: 100003, // VALVE_KIND
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT, 100003],
};

/**
 * Collections of test data
 */
export const PHYSICAL_OBJECT_KINDS = [
  PUMP_KIND,
  CENTRIFUGAL_PUMP_KIND,
  VALVE_KIND,
  TABLE_KIND,
];

export const PHYSICAL_OBJECT_INSTANCES = [
  PUMP_42,
  VALVE_7,
];

/**
 * Entity that is NOT a Physical Object (for negative testing)
 */
export const TEMPERATURE_ASPECT_KIND: EntityData = {
  _uid: 300001,
  name: { value: 'Temperature' },
  kindUid: QuintessentialTypes.ASPECT,
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.ASPECT, 300001],
};

/**
 * Mock user tokens for testing
 */
export const TEST_USER_TOKEN = 'test-user-token-12345';
export const ADMIN_USER_TOKEN = 'admin-user-token-67890';
