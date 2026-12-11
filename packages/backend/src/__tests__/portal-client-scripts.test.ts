/**
 * PortalClient dry runs and scripts (#185 §2)
 *
 * POST /method/dry-run, /method/dry-run-script and /method/commit-script.
 * Portal envelopes each answer as { success, data }. A failing script step
 * and every commit outcome are data (201), not errors. All three may take
 * up to Portal's 120 s, so they carry a timeout; nothing else does.
 */

import axios from 'axios';
import { PortalClient, SCRIPT_TIMEOUT_MS } from '../adapters/portal-client';
import { MethodInvokeError, PortalRequestError, ScriptStep } from '@corpus-relica/sdk-protocol';

jest.mock('axios');

const mockGet = jest.fn();
const mockPost = jest.fn();

(axios.create as jest.Mock).mockReturnValue({
  get: mockGet,
  post: mockPost,
  put: jest.fn(),
  delete: jest.fn(),
});

const TOKEN = 'test-user-token';

const STEPS: ScriptStep[] = [
  { let: 'pump', target: '730044', method: 'create', args: { name: 'P-101' } },
  { target: '$pump', method: 'rename', args: { name: 'P-102' } },
];

const VALIDATION = { valid: true, validationErrors: [], checked: 2 };

function makeClient(): PortalClient {
  return new PortalClient({ baseUrl: 'http://portal.test' });
}

function answer(data: unknown) {
  mockPost.mockResolvedValueOnce({ status: 201, data: { success: true, data } });
}

function sent() {
  const [url, body, config] = mockPost.mock.calls[0];
  return { url, body, config };
}

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
});

describe('PortalClient.dryRun', () => {
  it('posts the call with its collection and the script timeout, and answers the result', async () => {
    const result = { wouldCreate: [{ fact_uid: '1' }], wouldDelete: [], validation: VALIDATION };
    answer(result);

    await expect(
      makeClient().dryRun(TOKEN, '730044', 'create', { name: 'P-101' }, undefined, { collectionUid: '77' })
    ).resolves.toEqual(result);

    expect(sent().url).toBe('/method/dry-run');
    expect(sent().body).toEqual({ entityUid: '730044', methodName: 'create', params: { name: 'P-101' }, collectionUid: '77' });
    expect(sent().config.timeout).toBe(SCRIPT_TIMEOUT_MS);
  });

  it('throws a MethodInvokeError with the status when the method fails', async () => {
    mockPost.mockRejectedValueOnce({
      message: 'Request failed',
      response: { status: 422, statusText: 'Unprocessable Entity', data: { statusCode: 422, message: 'Unknown method nope' } },
    });

    const failure = await makeClient()
      .dryRun(TOKEN, '730044', 'nope')
      .catch((e) => e);

    expect(failure).toBeInstanceOf(MethodInvokeError);
    expect(failure.message).toBe('Unknown method nope');
    expect(failure.statusCode).toBe(422);
  });
});

describe('PortalClient.dryRunScript', () => {
  it('posts the steps, omitting collectionUid when none is given', async () => {
    answer({ ok: true, steps: [], wouldCreate: [], wouldDelete: [], key: 'k1' });

    const result = await makeClient().dryRunScript(TOKEN, STEPS);

    expect(result.key).toBe('k1');
    expect(sent().url).toBe('/method/dry-run-script');
    expect(sent().body).toEqual({ steps: STEPS });
    expect(sent().config.timeout).toBe(SCRIPT_TIMEOUT_MS);
  });

  it('answers a failing step as data, not an error', async () => {
    const failedStep = { index: 1, target: '$pump', method: 'rename', message: 'name is required' };
    answer({ ok: false, steps: [], failedStep, wouldCreate: [], wouldDelete: [], validation: VALIDATION });

    const result = await makeClient().dryRunScript(TOKEN, STEPS);

    expect(result.ok).toBe(false);
    expect(result.failedStep).toEqual(failedStep);
    expect(result.key).toBeUndefined();
  });

  it('throws a PortalRequestError on a malformed script', async () => {
    const body = { statusCode: 400, message: 'steps.0: Unrecognized key: "extra"' };
    mockPost.mockRejectedValueOnce({ message: 'Request failed', response: { status: 400, statusText: 'Bad Request', data: body } });

    const failure = await makeClient()
      .dryRunScript(TOKEN, STEPS)
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.statusCode).toBe(400);
    expect(failure.body).toEqual(body);
  });
});

describe('PortalClient.commitScript', () => {
  it('posts the steps with the key and answers the outcome', async () => {
    const committed = { outcome: 'committed', steps: [], created: [{ fact_uid: '9' }], deleted: [], validation: VALIDATION };
    answer(committed);

    const result = await makeClient().commitScript(TOKEN, STEPS, 'k1', undefined, { collectionUid: '1000000007' });

    expect(result).toEqual(committed);
    expect(sent().url).toBe('/method/commit-script');
    expect(sent().body).toEqual({ steps: STEPS, key: 'k1', collectionUid: '1000000007' });
    expect(sent().config.timeout).toBe(SCRIPT_TIMEOUT_MS);
  });

  it('answers a refusal as data', async () => {
    answer({ outcome: 'refused', reason: 'changed', message: 'The script changed since its dry run' });

    const result = await makeClient().commitScript(TOKEN, STEPS, 'k1');

    expect(result).toEqual({ outcome: 'refused', reason: 'changed', message: 'The script changed since its dry run' });
  });

  it('answers uncertain when Portal never answers, since the commit may have run', async () => {
    mockPost.mockRejectedValueOnce({ message: 'timeout of 150000ms exceeded', code: 'ECONNABORTED' });

    const result = await makeClient().commitScript(TOKEN, STEPS, 'k1');

    expect(result.outcome).toBe('uncertain');
    expect((result as { message: string }).message).toContain('timeout of 150000ms exceeded');
  });

  it('throws a PortalRequestError when Portal refuses before running', async () => {
    mockPost.mockRejectedValueOnce({
      message: 'Request failed',
      response: { status: 400, statusText: 'Bad Request', data: { statusCode: 400, message: 'key: Required' } },
    });

    const failure = await makeClient()
      .commitScript(TOKEN, STEPS, '')
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.statusCode).toBe(400);
  });
});

describe('request timeout (#185 §2)', () => {
  it('sends no timeout on other calls', async () => {
    mockPost.mockResolvedValueOnce({ status: 201, data: { type: 'resolved', entities: [] } });

    await makeClient().invokeMethod(TOKEN, '1', 'getEntity', {});

    expect(sent().config).not.toHaveProperty('timeout');
  });
});

describe('PortalClient.listMethods (#185 §3)', () => {
  it('answers the list at data, asking for individuals when told to', async () => {
    const methods = [
      { name: 'rename', definedOn: 730000, params: [], inherited: true, returns: [{ key: 'name' }] },
    ];
    mockGet.mockResolvedValueOnce({ status: 200, data: { success: true, data: { entityUid: '730044', methods } } });

    const list = await makeClient().listMethods(TOKEN, '730044', { forIndividuals: true });

    expect(list).toEqual({ entityUid: '730044', methods });
    expect(mockGet.mock.calls[0][0]).toBe('/method/list/730044?forIndividuals=true');
  });

  it('asks for the kind side by default', async () => {
    mockGet.mockResolvedValueOnce({ status: 200, data: { success: true, data: { entityUid: '730044', methods: [] } } });

    await makeClient().listMethods(TOKEN, '730044');

    expect(mockGet.mock.calls[0][0]).toBe('/method/list/730044');
  });
});
