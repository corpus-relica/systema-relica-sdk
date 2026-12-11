/**
 * Mock Portal: an invoke refusal is thrown (#195)
 *
 * The real PortalClient never answers a refused invoke, it throws
 * MethodInvokeError. The mock refuses the same way: a configured `Error`
 * is thrown, so a refusal test goes through the path a live one takes.
 */

import { MethodInvokeError } from '@corpus-relica/sdk-protocol';
import { RelicaBackendSDK } from '../core/backend-sdk';
import { createTestPortalClient, createTestCacheAdapter, createTestPubSubAdapter } from './utils/test-helpers';
import { TEST_USER_TOKEN } from './fixtures/entities';

const FLANGE_UID = '30001';
const PUMP_UID = '30002';

describe('Mock Portal invoke refusals (#195)', () => {
  it('throws a configured Error instead of answering it', async () => {
    const refusal = new MethodInvokeError('Not written: a > 1487 > b already exists (fact 9)', 'connect', FLANGE_UID, 422);
    const portal = createTestPortalClient({ invokeMethodResult: refusal });

    await expect(portal.invokeMethod(TEST_USER_TOKEN, FLANGE_UID, 'connect', { targetUid: PUMP_UID })).rejects.toBe(refusal);
    expect(portal.getCallsTo('invokeMethod')).toHaveLength(1);
  });

  it('a per-method refusal takes precedence, and other methods still answer', async () => {
    const refusal = new MethodInvokeError('You do not own collection 7', 'connect', FLANGE_UID, 403);
    const portal = createTestPortalClient({
      invokeMethodResult: { createdFacts: ['1'] },
      invokeMethodResults: { connect: refusal },
    });

    await expect(portal.invokeMethod(TEST_USER_TOKEN, FLANGE_UID, 'connect')).rejects.toBe(refusal);
    await expect(portal.invokeMethod(TEST_USER_TOKEN, FLANGE_UID, 'rename')).resolves.toEqual({ createdFacts: ['1'] });
  });

  it('a domain operation surfaces the refusal with its status', async () => {
    const portal = createTestPortalClient({
      invokeMethodResults: { connect: new MethodInvokeError('Refused', 'connect', FLANGE_UID, 422) },
    });
    const sdk = new RelicaBackendSDK(portal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);

    const error = await sdk.physicalObjectOps.connect(FLANGE_UID, PUMP_UID).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(MethodInvokeError);
    expect((error as MethodInvokeError).statusCode).toBe(422);
  });
});
