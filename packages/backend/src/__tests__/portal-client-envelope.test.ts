/**
 * PortalClient reads answers through Portal's envelope (#185 §1).
 *
 * Portal answers most REST routes as `{ success, data }`, refuses with a 2xx
 * `{ success: false, … }`, and answers some routes raw. The client must
 * treat a 2xx refusal as a failure, answer an enveloped payload at
 * `res.data`, and pass raw bodies through.
 */

import axios from 'axios';
import { PortalClient, unwrapPortalBody } from '../adapters/portal-client';
import { PortalRequestError } from '@corpus-relica/sdk-protocol';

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

function makeClient(): PortalClient {
  return new PortalClient({ baseUrl: 'http://portal.test' });
}

describe('unwrapPortalBody', () => {
  it('answers the inner data of a { success: true, data } envelope', () => {
    expect(unwrapPortalBody({ success: true, data: { facts: [1] } }, 201)).toEqual({
      success: true,
      data: { facts: [1] },
    });
  });

  it('treats a 2xx { success: false } as a failure and keeps the whole body', () => {
    const body = { success: false, message: 'The triple is stored 2 times', matches: [11, 12] };

    expect(unwrapPortalBody(body, 201)).toEqual({
      success: false,
      error: 'The triple is stored 2 times',
      statusCode: 201,
      data: body,
    });
  });

  it.each([
    ['a body with success but no data (model pull)', { success: true, result: { _uid: '1' } }],
    ['a bare array (collections)', [{ uid: '1', isOwned: true }]],
    ['a raw object (search)', { hits: [], retrieval: { vectors: 'used' } }],
    ['a method invoke result', { type: 'resolved', entities: [], raw: { createdFacts: [] } }],
  ])('passes %s through', (_label, body) => {
    expect(unwrapPortalBody(body, 200)).toEqual({ success: true, data: body });
  });
});

describe('PortalClient routes through the envelope', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('answers query facts at data.facts, one level', async () => {
    mockPost.mockResolvedValueOnce({
      status: 201,
      data: { success: true, data: { facts: [{ fact_uid: '1' }], totalCount: 1 } },
    });

    const response = await makeClient().queryExecute(TOKEN, '?1 > 1146 > 730044');

    expect(response).toEqual({ success: true, data: { facts: [{ fact_uid: '1' }], totalCount: 1 } });
  });

  it('answers a refused query as a failure, not an empty success', async () => {
    mockPost.mockResolvedValueOnce({
      status: 201,
      data: { success: false, error: 'GEL Query parsing failed' },
    });

    const response = await makeClient().queryExecute(TOKEN, 'nonsense');

    expect(response.success).toBe(false);
    expect(response.error).toBe('GEL Query parsing failed');
  });

  it('submitBatch throws on a 201 refusal, keeping the body', async () => {
    const body = { success: false, error: 'pump > 1225 > pump kind already exists', facts: [], summary: null };
    mockPost.mockResolvedValueOnce({ status: 201, data: body });

    const failure = await makeClient()
      .submitBatch(TOKEN, [])
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.message).toBe('Failed to submit fact batch: pump > 1225 > pump kind already exists');
    expect(failure.statusCode).toBe(201);
    expect(failure.body).toEqual(body);
  });

  it('proxyRequest answers an enveloped payload at data', async () => {
    mockGet.mockResolvedValueOnce({
      status: 200,
      data: { success: true, data: { entityUid: '730044', methods: [] } },
    });

    const response = await makeClient().proxyRequest('GET', '/method/list/730044', TOKEN);

    expect(response.data).toEqual({ entityUid: '730044', methods: [] });
  });
});
