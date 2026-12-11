/**
 * PortalClient model preview and submit (#185 §7)
 *
 * previewModel posted the model as the whole body, so Portal answered 400
 * "Valid model data is required"; it now sends { model }. Submit answers
 * every outcome with 201, `refused` and `uncertain` with success: false.
 */

import axios from 'axios';
import { PortalClient, SCRIPT_TIMEOUT_MS } from '../adapters/portal-client';
import { ModellingPayload, PortalRequestError } from '@corpus-relica/sdk-protocol';

jest.mock('axios');

const mockPost = jest.fn();

(axios.create as jest.Mock).mockReturnValue({
  get: jest.fn(),
  post: mockPost,
  put: jest.fn(),
  delete: jest.fn(),
});

const TOKEN = 'test-user-token';
const MODEL: ModellingPayload = { modelType: 'name', meta: { collection: { uid: '9', name: 'scratch' } } };

function makeClient(): PortalClient {
  return new PortalClient({ baseUrl: 'http://portal.test' });
}

beforeEach(() => mockPost.mockReset());

describe('PortalClient.previewModel', () => {
  it('sends the model under model and answers the preview', async () => {
    const preview = { modelType: 'name', facts: [{ fact_uid: '1' }], key: 'k1' };
    mockPost.mockResolvedValueOnce({ status: 201, data: preview });

    await expect(makeClient().previewModel(TOKEN, MODEL)).resolves.toEqual(preview);
    expect(mockPost.mock.calls[0][0]).toBe('/model/preview');
    expect(mockPost.mock.calls[0][1]).toEqual({ model: MODEL });
  });

  it('throws on a refused preview', async () => {
    mockPost.mockResolvedValueOnce({
      status: 201,
      data: { success: false, error: 'Unknown modelType', facts: [], summary: null },
    });

    const failure = await makeClient()
      .previewModel(TOKEN, MODEL)
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.message).toBe('Model preview failed: Unknown modelType');
  });
});

describe('PortalClient.submitModel', () => {
  it('sends the model and previewKey with the long timeout, and answers written', async () => {
    mockPost.mockResolvedValueOnce({
      status: 201,
      data: { success: true, outcome: 'written', preview: { modelType: 'name', facts: [] }, facts: [], factIds: [5] },
    });

    const result = await makeClient().submitModel(TOKEN, MODEL, 'k1');

    expect(result).toEqual({ outcome: 'written', preview: { modelType: 'name', facts: [] }, facts: [], factIds: [5] });
    expect(mockPost.mock.calls[0][0]).toBe('/model/submit');
    expect(mockPost.mock.calls[0][1]).toEqual({ model: MODEL, previewKey: 'k1' });
    expect(mockPost.mock.calls[0][2].timeout).toBe(SCRIPT_TIMEOUT_MS);
  });

  it.each([
    [{ success: false, outcome: 'refused', message: 'Refused', reasons: ['name is empty'] }],
    [{ success: false, outcome: 'uncertain', message: 'May have been written' }],
  ])('answers a success:false outcome as data', async (body) => {
    mockPost.mockResolvedValueOnce({ status: 201, data: body });

    const { success: _s, ...expected } = body;
    await expect(makeClient().submitModel(TOKEN, MODEL)).resolves.toEqual(expected);
  });

  it('answers uncertain when Portal never answers', async () => {
    mockPost.mockRejectedValueOnce({ message: 'socket hang up' });

    const result = await makeClient().submitModel(TOKEN, MODEL);

    expect(result.outcome).toBe('uncertain');
  });

  it('throws a PortalRequestError on a denial', async () => {
    mockPost.mockRejectedValueOnce({
      message: 'Request failed',
      response: { status: 403, statusText: 'Forbidden', data: { statusCode: 403, message: 'Write access denied' } },
    });

    const failure = await makeClient()
      .submitModel(TOKEN, MODEL)
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.statusCode).toBe(403);
  });
});
