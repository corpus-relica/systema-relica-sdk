/**
 * PortalClient.search (#185 §4)
 *
 * GET /generalSearch/hybrid takes `query` (not `searchTerm`) and a typed
 * `filter`; there is no `kindUID` or `individualsOf` parameter (Portal
 * ignores unknown ones). A refusal is a 200 { success: false, error }.
 */

import axios from 'axios';
import { PortalClient, searchParamsOf } from '../adapters/portal-client';
import { PortalRequestError } from '@corpus-relica/sdk-protocol';

jest.mock('axios');

const mockGet = jest.fn();

(axios.create as jest.Mock).mockReturnValue({
  get: mockGet,
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
});

const TOKEN = 'test-user-token';

function makeClient(): PortalClient {
  return new PortalClient({ baseUrl: 'http://portal.test' });
}

describe('searchParamsOf', () => {
  it('sends only the query when no options are given', () => {
    expect(searchParamsOf('pump')).toBe('query=pump');
  });

  it('sends the filter as JSON and every other option by its Portal name', () => {
    const params = new URLSearchParams(
      searchParamsOf('pump', {
        filter: { type: 'individuals-of', uid: '730044', exclude: ['4'], withoutValues: true },
        valuesOf: '5',
        collectionUid: '1000000007',
        limit: 3,
        vectors: false,
      })
    );

    expect(JSON.parse(params.get('filter')!)).toEqual({
      type: 'individuals-of',
      uid: '730044',
      exclude: ['4'],
      withoutValues: true,
    });
    expect(params.get('valuesOf')).toBe('5');
    expect(params.get('collectionUID')).toBe('1000000007');
    expect(params.get('limit')).toBe('3');
    expect(params.get('vectors')).toBe('false');
    expect(params.has('kindUID')).toBe(false);
  });
});

describe('PortalClient.search', () => {
  beforeEach(() => mockGet.mockReset());

  it('answers the bare { hits, retrieval } body', async () => {
    const result = { hits: [{ uid: '1', name: 'pump' }], retrieval: { vectors: 'used' } };
    mockGet.mockResolvedValueOnce({ status: 200, data: result });

    await expect(makeClient().search(TOKEN, 'pump', { limit: 1 })).resolves.toEqual(result);
    expect(mockGet.mock.calls[0][0]).toBe('/generalSearch/hybrid?query=pump&limit=1');
  });

  it('throws on a 200 refusal', async () => {
    mockGet.mockResolvedValueOnce({
      status: 200,
      data: { success: false, error: 'collectionUID 9 is not one of your collections' },
    });

    const failure = await makeClient()
      .search(TOKEN, 'pump', { collectionUid: '9' })
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.message).toBe('Search failed: collectionUID 9 is not one of your collections');
  });
});
