/**
 * PortalClient's configured `apiToken` is the token a call sends when it
 * passes none of its own; a token passed to the call wins. With neither,
 * a call that needs a token throws before anything is sent.
 */

import axios from 'axios';
import { PortalClient } from '../adapters/portal-client';
import { AuthenticationError } from '@corpus-relica/sdk-protocol';

jest.mock('axios');

const mockGet = jest.fn();

(axios.create as jest.Mock).mockReturnValue({
  get: mockGet,
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
});

function authorizationOfLastCall(): string | undefined {
  const config = mockGet.mock.calls[mockGet.mock.calls.length - 1][1];
  return config.headers.Authorization;
}

describe('PortalClient apiToken', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockResolvedValue({ status: 200, data: { success: true, data: { hits: [] } } });
  });

  it('sends the configured token when a call passes none', async () => {
    const client = new PortalClient({ baseUrl: 'http://portal.test', apiToken: 'srt_configured' });

    await client.search(undefined, 'pump');
    expect(authorizationOfLastCall()).toBe('Bearer srt_configured');

    await client.getModel('730044', undefined);
    expect(authorizationOfLastCall()).toBe('Bearer srt_configured');
  });

  it("sends the call's own token over the configured one", async () => {
    const client = new PortalClient({ baseUrl: 'http://portal.test', apiToken: 'srt_configured' });

    await client.search('jwt-of-the-caller', 'pump');

    expect(authorizationOfLastCall()).toBe('Bearer jwt-of-the-caller');
  });

  it('throws before sending anything when there is no token at all', async () => {
    const client = new PortalClient({ baseUrl: 'http://portal.test' });

    await expect(client.search(undefined, 'pump')).rejects.toThrow(AuthenticationError);
    await expect(client.getModel('730044', undefined)).rejects.toThrow(AuthenticationError);
    expect(mockGet).not.toHaveBeenCalled();
  });
});
