/**
 * PortalClient collections (#185 §5)
 *
 * The list is a bare array; the /api/collections routes answer
 * { success, data } and refuse with 403/404/400/409/422.
 */

import axios from 'axios';
import { PortalClient } from '../adapters/portal-client';
import { PortalRequestError } from '@corpus-relica/sdk-protocol';

jest.mock('axios');

const mockGet = jest.fn();
const mockPost = jest.fn();
const mockDelete = jest.fn();

(axios.create as jest.Mock).mockReturnValue({
  get: mockGet,
  post: mockPost,
  put: jest.fn(),
  delete: mockDelete,
});

const TOKEN = 'test-user-token';

function makeClient(): PortalClient {
  return new PortalClient({ baseUrl: 'http://portal.test' });
}

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockDelete.mockReset();
});

describe('PortalClient collections', () => {
  it('lists the collections from the bare array, marks included', async () => {
    const collections = [
      { uid: '1', name: 'mine', isOwned: true, isDefault: true, isPublic: false, writable: true, factCount: 3 },
    ];
    mockGet.mockResolvedValueOnce({ status: 200, data: collections });

    await expect(makeClient().listCollections(TOKEN)).resolves.toEqual(collections);
    expect(mockGet.mock.calls[0][0]).toBe('/retrieveEntity/collections');
  });

  it('creates a collection and answers it', async () => {
    mockPost.mockResolvedValueOnce({ status: 201, data: { success: true, data: { uid: '9', name: 'scratch' } } });

    await expect(makeClient().createCollection(TOKEN, 'scratch')).resolves.toEqual({ uid: '9', name: 'scratch' });
    expect(mockPost.mock.calls[0][0]).toBe('/api/collections');
    expect(mockPost.mock.calls[0][1]).toEqual({ name: 'scratch' });
  });

  it('reads references', async () => {
    mockGet.mockResolvedValueOnce({ status: 200, data: { success: true, data: { uid: '9', count: 0, examples: [] } } });

    await expect(makeClient().collectionReferences(TOKEN, '9')).resolves.toEqual({ uid: '9', count: 0, examples: [] });
    expect(mockGet.mock.calls[0][0]).toBe('/api/collections/9/references');
  });

  it('empties with confirmReferences in the query', async () => {
    mockPost.mockResolvedValueOnce({ status: 201, data: { success: true, data: { uid: '9', name: 'scratch', deletedFactCount: 4 } } });

    const emptied = await makeClient().emptyCollection(TOKEN, '9', { confirmReferences: true });

    expect(emptied.deletedFactCount).toBe(4);
    expect(mockPost.mock.calls[0][0]).toBe('/api/collections/9/empty?confirmReferences=true');
  });

  it('a still-referenced empty is a 409 PortalRequestError', async () => {
    mockPost.mockRejectedValueOnce({
      message: 'Request failed',
      response: {
        status: 409,
        statusText: 'Conflict',
        data: { statusCode: 409, message: 'Collection is still referenced: facts in other collections use things defined in it; confirm to delete anyway' },
      },
    });

    const failure = await makeClient()
      .emptyCollection(TOKEN, '9')
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.statusCode).toBe(409);
    expect(failure.message).toContain('still referenced');
    expect(mockPost.mock.calls[0][0]).toBe('/api/collections/9/empty');
  });

  it('drops a collection', async () => {
    const dropped = { deletedCollection: { uid: '9', name: 'scratch' }, affectedFacts: { count: 4, action: 'deleted' } };
    mockDelete.mockResolvedValueOnce({ status: 200, data: { success: true, data: dropped } });

    await expect(makeClient().dropCollection(TOKEN, '9')).resolves.toEqual(dropped);
    expect(mockDelete.mock.calls[0][0]).toBe('/api/collections/9');
  });
});
