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
import { PortalClient } from '../adapters/portal-client';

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

  it('stitches _queryFactUid onto returnMap array entries from raw.queryResults', async () => {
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

    const weather = result.data?.returnMap?.currentWeather as any[];
    expect(weather.map((e) => e._queryFactUid)).toEqual([880001, 880002]);
    // Scalar returnMap value not present in queryResults passes through untouched
    expect(result.data?.returnMap?.anchor).toEqual(POINT_ENTITY);
    // entities array stitching is unaffected by the returnMap stitching
    expect((result.data?.entities as any[]).map((e) => e._queryFactUid)).toEqual([
      880001, 880002,
    ]);
    // stitching copies — the shared fixture objects are not mutated
    expect((STATE_ENTITIES[0] as any)._queryFactUid).toBeUndefined();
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
