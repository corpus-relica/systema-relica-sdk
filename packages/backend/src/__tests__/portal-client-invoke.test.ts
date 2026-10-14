/**
 * PortalClient.invokeMethod response unwrap (#181).
 *
 * Exercises the real axios-backed client against fixture responses shaped
 * like Portal's POST /method/invoke envelope (archivist resolution layer:
 * { type, entities, facts, returnMap, raw }). Verifies that a method's
 * hydrated returnMap survives the unwrap onto MethodInvokeResult, and that
 * the write-method contract (createdFacts/deletedFacts/entityUid) is
 * untouched.
 */

import axios from 'axios';
import { PortalClient, reasonOf } from '../adapters/portal-client';
import {
  MethodInvokeError,
  MethodRuntimeUnavailableError,
  PortalRequestError,
} from '@corpus-relica/sdk-protocol';

jest.mock('axios');

const mockPost = jest.fn();

(axios.create as jest.Mock).mockReturnValue({
  get: jest.fn(),
  post: mockPost,
  put: jest.fn(),
  delete: jest.fn(),
});

const TOKEN = 'test-user-token';
const ENTITY_UID = 990001;

const POINT_ENTITY = {
  uid: 990101,
  quintType: 'physicalObject',
  nature: 'individual',
  model: { _uid: 990101, name: 'anchor point' },
};

const STATE_ENTITIES = [
  {
    uid: 990201,
    quintType: 'state',
    nature: 'individual',
    model: { _uid: 990201, name: 'raining' },
  },
  {
    uid: 990202,
    quintType: 'state',
    nature: 'individual',
    model: { _uid: 990202, name: 'overcast' },
  },
];

function makeClient(): PortalClient {
  return new PortalClient({ baseUrl: 'http://portal.test' });
}

function mockInvokeResponse(envelope: unknown) {
  mockPost.mockResolvedValueOnce({ status: 200, data: envelope });
}

describe('PortalClient.invokeMethod unwrap', () => {
  beforeEach(() => {
    mockPost.mockReset();
  });

  it('preserves a scalar returnMap entry from a read method', async () => {
    mockInvokeResponse({
      type: 'resolved',
      entities: [POINT_ENTITY],
      facts: [],
      returnMap: { point: POINT_ENTITY },
      raw: { returnMap: { point: POINT_ENTITY.uid } },
    });

    const result = await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'reanchorPoint');

    expect(mockPost).toHaveBeenCalledWith(
      '/method/invoke',
      { entityUid: ENTITY_UID, methodName: 'reanchorPoint', params: undefined },
      expect.anything()
    );
    expect(result.success).toBe(true);
    expect(result.data?.returnMap).toEqual({ point: POINT_ENTITY });
  });

  it('preserves a query-result array returnMap entry', async () => {
    mockInvokeResponse({
      type: 'resolved',
      entities: STATE_ENTITIES,
      facts: [],
      returnMap: { currentWeather: STATE_ENTITIES },
      raw: { returnMap: { currentWeather: STATE_ENTITIES.map((e) => e.uid) } },
    });

    const result = await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'getCurrentWeather');

    expect(result.data?.returnMap).toEqual({ currentWeather: STATE_ENTITIES });
  });

  it('leaves the write-method contract untouched when no returnMap is present', async () => {
    mockInvokeResponse({
      type: 'resolved',
      entities: [],
      facts: [],
      raw: {
        createdFacts: ['5001', '5002'],
        deletedFacts: ['4001'],
        entityUid: '990555',
      },
    });

    const result = await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'enterState', {
      stateKindUid: 123,
    });

    expect(result.success).toBe(true);
    expect(result.data?.createdFacts).toEqual([5001, 5002]);
    expect(result.data?.deletedFacts).toEqual([4001]);
    expect(result.data?.entityUid).toBe(990555);
    expect(result.data?.returnMap).toBeUndefined();
  });

  it('passes returnMap and entities through unchanged, adding no fact UIDs', async () => {
    mockInvokeResponse({
      type: 'resolved',
      entities: STATE_ENTITIES,
      facts: [],
      returnMap: { currentWeather: STATE_ENTITIES, anchor: POINT_ENTITY },
      raw: {
        returnMap: { currentWeather: STATE_ENTITIES.map((e) => e.uid) },
        queryResults: {
          $states: [
            { uid: STATE_ENTITIES[0].uid, factUid: 880001 },
            { uid: STATE_ENTITIES[1].uid, factUid: 880002 },
          ],
        },
      },
    });

    const result = await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'getCurrentWeather');

    // Removes take the other thing, never a fact UID (#184), so the query
    // results' fact UIDs are no longer stitched onto entities (#151)
    expect(result.data?.returnMap).toEqual({ currentWeather: STATE_ENTITIES, anchor: POINT_ENTITY });
    expect(result.data?.entities).toEqual(STATE_ENTITIES);
  });

  it('handles the legacy flat response shape without a returnMap', async () => {
    mockInvokeResponse({ createdFacts: ['7001'], deletedFacts: [] });

    const result = await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'connect');

    expect(result.data?.createdFacts).toEqual([7001]);
    expect(result.data?.returnMap).toBeUndefined();
  });
});

describe('PortalClient.invokeMethod collectionUid (#183)', () => {
  const WRITE_RESPONSE = { type: 'resolved', entities: [], facts: [], raw: { createdFacts: ['5001'] } };

  beforeEach(() => {
    mockPost.mockReset();
  });

  function sentBody(): Record<string, unknown> {
    return mockPost.mock.calls[0][1];
  }

  it('sends collectionUid in the request body, not in params', async () => {
    mockInvokeResponse(WRITE_RESPONSE);

    await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'recordWeather', { atMs: 1 }, undefined, {
      collectionUid: 4242,
    });

    expect(sentBody()).toEqual({
      entityUid: ENTITY_UID,
      methodName: 'recordWeather',
      params: { atMs: 1 },
      collectionUid: 4242,
    });
  });

  it('omits the collectionUid key when no options are given', async () => {
    mockInvokeResponse(WRITE_RESPONSE);

    await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'recordWeather', { atMs: 1 });

    expect(sentBody()).not.toHaveProperty('collectionUid');
  });

  it('omits the collectionUid key when options.collectionUid is undefined', async () => {
    mockInvokeResponse(WRITE_RESPONSE);

    await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'recordWeather', {}, undefined, {
      collectionUid: undefined,
    });

    expect(sentBody()).not.toHaveProperty('collectionUid');
  });

  it('sends collectionUid 0 rather than treating it as absent', async () => {
    mockInvokeResponse(WRITE_RESPONSE);

    await makeClient().invokeMethod(TOKEN, ENTITY_UID, 'recordWeather', {}, undefined, {
      collectionUid: 0,
    });

    expect(sentBody()).toHaveProperty('collectionUid', 0);
  });
});

describe('PortalClient failure reasons (#185 §1)', () => {
  beforeEach(() => {
    mockPost.mockReset();
  });

  function rejectWith(status: number, data: unknown, statusText = 'Error') {
    mockPost.mockRejectedValueOnce({ message: 'Request failed', response: { status, statusText, data } });
  }

  it('keeps a 403 reason from message, not the Forbidden status text in error', async () => {
    rejectWith(403, {
      statusCode: 403,
      message: 'You may only write to your default collection or one you own',
      error: 'Forbidden',
    });

    const failure = await makeClient()
      .invokeMethod(TOKEN, ENTITY_UID, 'relateTo', {})
      .catch((e) => e);

    expect(failure).toBeInstanceOf(MethodInvokeError);
    expect(failure.message).toBe('You may only write to your default collection or one you own');
    expect(failure.statusCode).toBe(403);
    expect(failure.refusals).toEqual([]);
  });

  it('parses a 422 refusal into per-fact reasons', async () => {
    rejectWith(422, {
      statusCode: 422,
      message: [
        "Submit's check refuses what this method would write. Nothing was written.",
        'pump / is classified as / pump kind: pump is classified as pump kind already exists (fact 77)',
      ].join('\n'),
    });

    const failure = await makeClient()
      .invokeMethod(TOKEN, ENTITY_UID, 'relateTo', {})
      .catch((e) => e);

    expect(failure.statusCode).toBe(422);
    expect(failure.refusals).toEqual([
      {
        lh: 'pump',
        rel: 'is classified as',
        rh: 'pump kind',
        reason: 'pump is classified as pump kind already exists (fact 77)',
      },
    ]);
  });

  it('joins a ValidationPipe message list', async () => {
    rejectWith(400, { statusCode: 400, message: ['methodName must be a string', 'entityUid must be a number'], error: 'Bad Request' });

    const failure = await makeClient()
      .invokeMethod(TOKEN, ENTITY_UID, 'relateTo', {})
      .catch((e) => e);

    expect(failure.message).toBe('methodName must be a string; entityUid must be a number');
    expect(failure.statusCode).toBe(400);
  });

  it('still answers a 404 as the method runtime being unavailable', async () => {
    rejectWith(404, { statusCode: 404, message: 'Cannot POST /method/invoke', error: 'Not Found' }, 'Not Found');

    await expect(makeClient().invokeMethod(TOKEN, ENTITY_UID, 'relateTo', {})).rejects.toBeInstanceOf(
      MethodRuntimeUnavailableError
    );
  });

  it('falls back to error, then to the status text', () => {
    expect(reasonOf({ error: 'legacy reason' })).toBe('legacy reason');
    expect(reasonOf({ message: '', error: 'Forbidden' })).toBe('Forbidden');
    expect(reasonOf('plain text')).toBe('plain text');
    expect(reasonOf(undefined)).toBeUndefined();
  });

  it('submitBatch throws a PortalRequestError carrying the status and the body', async () => {
    const body = { statusCode: 400, message: 'facts must be an array', error: 'Bad Request' };
    rejectWith(400, body);

    const failure = await makeClient()
      .submitBatch(TOKEN, [])
      .catch((e) => e);

    expect(failure).toBeInstanceOf(PortalRequestError);
    expect(failure.message).toBe('Failed to submit fact batch: facts must be an array');
    expect(failure.statusCode).toBe(400);
    expect(failure.body).toEqual(body);
  });
});
