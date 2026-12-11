/**
 * Dates, periods and reanchors (#185 §6)
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';
import type { Uid } from '@corpus-relica/sdk-protocol';

function createSdk(data: any) {
  const mockPortal = createTestPortalClient({ invokeMethodResult: data });
  const sdk = new RelicaBackendSDK(mockPortal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(
    TEST_USER_TOKEN
  );
  return { sdk, mockPortal };
}

function onlyInvoke(mockPortal: ReturnType<typeof createTestPortalClient>) {
  const calls = mockPortal.getCallsTo('invokeMethod');
  expect(calls).toHaveLength(1);
  const [, entityUid, methodName, params] = calls[0].args;
  return { entityUid, methodName, params };
}

const hydrated = (uid: Uid) => ({ uid, quintType: 'aspect', nature: 'individual', model: { _uid: uid } });

describe('dates and periods', () => {
  it('setDate dates the occurrence', async () => {
    const { sdk, mockPortal } = createSdk({ createdFacts: ['7001'] });

    await expect(sdk.occurrences.setDate('44001', 2026, 10, 13)).resolves.toEqual({ factUids: ['7001'] });
    expect(onlyInvoke(mockPortal)).toEqual({
      entityUid: '44001',
      methodName: 'setDate',
      params: { year: 2026, month: 10, day: 13 },
    });
  });

  it('findOrCreateDate invokes on the date kind and answers the date UID', async () => {
    const { sdk, mockPortal } = createSdk({ createdFacts: [], returnMap: { date: hydrated('20261013') } });

    await expect(sdk.occurrences.findOrCreateDate(2026, 10, 13)).resolves.toBe('20261013');
    expect(onlyInvoke(mockPortal)).toEqual(expect.objectContaining({ entityUid: '550571', methodName: 'findOrCreateDate' }));
  });

  it('openPeriod invokes on the period kind and answers the period UID', async () => {
    const { sdk, mockPortal } = createSdk({ createdFacts: ['1', '2'], returnMap: { period: hydrated('1900001') } });

    await expect(sdk.occurrences.openPeriod(1791950000000)).resolves.toBe('1900001');
    expect(onlyInvoke(mockPortal)).toEqual({
      entityUid: '2064',
      methodName: 'openPeriod',
      params: { beginMs: 1791950000000 },
    });
  });

  it('openPeriod throws when no period comes back', async () => {
    const { sdk } = createSdk({ createdFacts: [] });

    await expect(sdk.occurrences.openPeriod(1)).rejects.toThrow('answered no period');
  });

  it('closePeriod ends the period', async () => {
    const { sdk, mockPortal } = createSdk({ createdFacts: ['3'] });

    await expect(sdk.occurrences.closePeriod('1900001', 1791953600000)).resolves.toEqual({ factUids: ['3'] });
    expect(onlyInvoke(mockPortal)).toEqual({
      entityUid: '1900001',
      methodName: 'closePeriod',
      params: { endMs: 1791953600000 },
    });
  });
});

describe('reanchors', () => {
  it.each(['reanchorBegin', 'reanchorEnd', 'reanchorPoint'] as const)(
    '%s invokes on the state and answers the new point',
    async (method) => {
      const { sdk, mockPortal } = createSdk({ createdFacts: ['8001'], returnMap: { point: hydrated('550099') } });

      await expect(sdk.states[method]('87001', 1791950000000)).resolves.toEqual({ factUids: ['8001'], pointUid: '550099' });
      expect(onlyInvoke(mockPortal)).toEqual({ entityUid: '87001', methodName: method, params: { atMs: 1791950000000 } });
    }
  );

  it('answers no point when the guard skipped it', async () => {
    const { sdk } = createSdk({ createdFacts: [] });

    await expect(sdk.states.reanchorBegin('87001', 1)).resolves.toEqual({ factUids: [], pointUid: undefined });
  });
});
