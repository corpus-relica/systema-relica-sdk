/**
 * Shared fixtures for the goal suites (#204): the intention's values, the
 * relation "intended being in state", and the GEL queries GoalOperations runs.
 */

import { Fact, INTENTION } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { MockPortalConfig, MockQueryAnswer } from '../../../adapters/__mocks__/portal-adapter.mock';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import type { Uid } from '@corpus-relica/sdk-protocol';

export const ACTIVE = '1900000801';
export const FULFILLED = '1900000802';
export const ABANDONED = '1900000803';
export const INTENDED_BEING_IN_STATE = '1900000900';

export const GOAL = '1900000501';
export const INTENTION_UID = '1900000502';
export const STATE_KIND = '1900000503';
export const SUBJECT = '1900000504';

export const QUALIFICATIONS_QUERY = `? > 1726 > =${INTENTION}`;
export const RELATION_QUERY = '? > 1146 > 4658';

export function intentionQuery(goalUid: Uid): string {
  return `?1.intention > 1225 > ${INTENTION}\n${goalUid} > 1727 > ?1.intention\n?1.intention > 5020 > ?2.value`;
}

/** A query answer of these fact rows, which need only the columns a test reads. */
export function facts(...rows: Array<Record<string, unknown>>): MockQueryAnswer {
  return { success: true, data: { facts: rows as unknown as Fact[], totalCount: rows.length } };
}

/** The intention's three values, as `? > 1726 > =790700` answers them. */
export const QUALIFICATIONS: MockQueryAnswer = facts(
  { fact_uid: '1', lh_object_uid: ACTIVE, lh_object_name: 'active', rel_type_uid: '1726', rh_object_uid: INTENTION },
  { fact_uid: '2', lh_object_uid: FULFILLED, lh_object_name: 'fulfilled', rel_type_uid: '1726', rh_object_uid: INTENTION },
  { fact_uid: '3', lh_object_uid: ABANDONED, lh_object_name: 'abandoned', rel_type_uid: '1726', rh_object_uid: INTENTION }
);

/** A goal's intention with its value, as the intention query answers it. */
export function intentionWith(value: string, intentionUid = INTENTION_UID): MockQueryAnswer {
  return facts({
    fact_uid: '10',
    lh_object_uid: intentionUid,
    lh_object_name: 'Be debt-free-intention',
    rel_type_uid: '5020',
    rh_object_uid: { active: ACTIVE, fulfilled: FULFILLED, abandoned: ABANDONED }[value] ?? 1,
    rh_object_name: value,
  });
}

export function setup(config: MockPortalConfig = {}) {
  const portal = createTestPortalClient({
    ...config,
    queryExecuteResults: { [QUALIFICATIONS_QUERY]: QUALIFICATIONS, ...config.queryExecuteResults },
  });
  const cache = createTestCacheAdapter();
  const invalidate = jest.spyOn(cache, 'invalidate');
  const sdk = new RelicaBackendSDK(portal, cache, createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { portal, sdk, invalidate };
}
