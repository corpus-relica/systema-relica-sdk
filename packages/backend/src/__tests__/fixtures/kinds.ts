/**
 * Test Fixtures: Kind Entities
 *
 * Common kind definitions used across backend tests.
 * UIDs are real Gellish quintessential type UIDs.
 */

import { EntityData } from '@corpus-relica/sdk-protocol';

/**
 * STATE kind (UID: '790123')
 *
 * Quintessential type for state entities.
 * Used in primitives.test.ts and state-operations.test.ts
 */
export const STATE_KIND: EntityData = {
  _uid: '790123',
  name: { value: 'state' },
  _taxonomy: ['730000', '790229', '790123'], // ANYTHING -> ASPECT -> STATE
};

/**
 * BLOCK kind (UID: '1000001')
 *
 * Test kind for physical block entities.
 * Used in block-spec.test.ts
 */
export const BLOCK_KIND: EntityData = {
  _uid: '1000001',
  name: { value: 'block' },
  _taxonomy: ['730000', '730044', '1000001'], // ANYTHING -> PHYSICAL_OBJECT -> block
};

/**
 * QUANTIFIED ASPECT kind (UID: '553729')
 *
 * Used for aspects with quantified values.
 * Used in state-operations.test.ts
 */
export const QUANTIFIED_ASPECT_KIND: EntityData = {
  _uid: '553729',
  name: { value: 'quantified aspect' },
  _taxonomy: ['730000', '790229', '553729'], // ANYTHING -> ASPECT -> QUANTIFIED_ASPECT
};
