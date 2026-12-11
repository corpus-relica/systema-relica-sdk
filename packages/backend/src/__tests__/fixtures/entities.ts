/**
 * Test Fixtures: Entity Instances
 *
 * Common entity instances used across backend tests.
 * UIDs match existing test expectations (73, 87, 91, etc.)
 */

import { EntityData } from '@corpus-relica/sdk-protocol';
import { createTestJwtToken } from '../utils/auth-token';

/**
 * BLOCK_73: Physical block entity
 *
 * Used in block-spec.test.ts as the main test entity.
 * Has multiple temporal states (STATE_87, STATE_91).
 */
export const BLOCK_73: EntityData = {
  _uid: '73',
  name: { value: 'block-001' },
  _taxonomy: ['730000', '730044', '1000001'], // ANYTHING -> PHYSICAL_OBJECT -> block
};

/**
 * STATE_87: First temporal state of BLOCK_73
 *
 * Effective from 2024-01-15T10:00:00Z
 * Predecessor state (is changed into STATE_91)
 */
export const STATE_87: EntityData = {
  _uid: '87',
  name: { value: 'block-001-state-1' },
  _taxonomy: ['730000', '790229', '790123'], // ANYTHING -> ASPECT -> STATE
  _metadata: {
    effective_from: '2024-01-15T10:00:00Z',
    created_at: '2024-01-15T10:00:00Z',
    latest_update: '2024-01-15T10:30:00Z',
    updated_at: '2024-01-15T10:30:00Z',
  },
  displacement: {
    value: '30,0,20',
  },
  successor: {
    _uid: '91',
  },
};

/**
 * STATE_91: Second temporal state of BLOCK_73
 *
 * Effective from 2024-01-15T11:00:00Z
 * Current state (no successor)
 */
export const STATE_91: EntityData = {
  _uid: '91',
  name: { value: 'block-001-state-2' },
  _taxonomy: ['730000', '790229', '790123'], // ANYTHING -> ASPECT -> STATE
  _metadata: {
    effective_from: '2024-01-15T11:00:00Z',
    created_at: '2024-01-15T11:00:00Z',
    latest_update: '2024-01-15T11:00:00Z',
    updated_at: '2024-01-15T11:00:00Z',
  },
  successor: null,
};

/**
 * BLOCK_73_WITH_STATES: BLOCK_73 with both states populated
 *
 * Complete fixture for block-spec.test.ts tests that need
 * the full entity graph with temporal states.
 */
export const BLOCK_73_WITH_STATES: EntityData = {
  ...BLOCK_73,
  states: [STATE_87, STATE_91],
};

/**
 * TEST_USER_TOKEN: Standard test authentication token
 *
 * Used across all physical object tests for authentication.
 */
export const TEST_USER_TOKEN = createTestJwtToken({
  userId: 'test-user',
  defaultCollectionId: '100',
  visibleCollections: ['100'],
  environmentId: 'test-env',
});

/**
 * PUMP_KIND: Physical object kind for pumps
 */
export const PUMP_KIND: EntityData = {
  _uid: '100001',
  name: { value: 'Pump' },
  _taxonomy: ['730000', '730044', '100001'], // ANYTHING -> PHYSICAL_OBJECT -> Pump
};

/**
 * VALVE_KIND: Physical object kind for valves
 */
export const VALVE_KIND: EntityData = {
  _uid: '100003',
  name: { value: 'Valve' },
  _taxonomy: ['730000', '730044', '100003'], // ANYTHING -> PHYSICAL_OBJECT -> Valve
};

/**
 * TEMPERATURE_ASPECT_KIND: Aspect kind for temperature measurements
 */
export const TEMPERATURE_ASPECT_KIND: EntityData = {
  _uid: '200001',
  name: { value: 'temperature' },
  _taxonomy: ['730000', '790229', '553729', '200001'], // ANYTHING -> ASPECT -> QUANTIFIED_ASPECT -> temperature
};

/**
 * PHYSICAL_OBJECT_KINDS: Collection of physical object kind UIDs for testing
 */
export const PHYSICAL_OBJECT_KINDS = [100001, 100002, 100003, 100004];
