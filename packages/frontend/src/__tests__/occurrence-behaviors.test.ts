/**
 * Occurrence Behaviors Tests
 *
 * Tests for frontend OCCURRENCE domain methods introduced alongside the
 * state lifecycle work (issue #160): setBegin / setEnd passthroughs to the
 * archivist time-point helpers.
 */

import { RelicaFrontendSDK } from '../core/frontend-sdk';
import { MockBackendConnection } from './utils/mock-backend';
import { EntityCommand, EntityCommandType, QuintessentialTypes } from '@corpus-relica/sdk-protocol';

describe('Frontend Occurrence Behaviors', () => {
  let sdk: RelicaFrontendSDK;
  let mockBackend: MockBackendConnection;

  beforeEach(() => {
    mockBackend = new MockBackendConnection();
    sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'mock-token',
      optimisticUpdates: true,
    });
    mockBackend.attachTo(sdk);
  });

  const createOccurrence = (overrides: Record<string, any> = {}) =>
    sdk._createEntity({
      _uid: '44001',
      name: { value: 'Closing Event' },
      _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.OCCURRENCE],
      ...overrides,
    });

  describe('occurrence.setBegin()', () => {
    it('should send SET_OCCURRENCE_BEGIN with atMs', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: ['77001'] }, EntityCommandType.SET_OCCURRENCE_BEGIN);

      await (occ as any).setBegin(1700000000000);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.SET_OCCURRENCE_BEGIN,
        entityUid: '44001',
        args: { atMs: 1700000000000 },
      });
    });
  });

  describe('occurrence.setEnd()', () => {
    it('should send SET_OCCURRENCE_END with atMs', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: ['77002'] }, EntityCommandType.SET_OCCURRENCE_END);

      await (occ as any).setEnd(1700000003600);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.SET_OCCURRENCE_END,
        entityUid: '44001',
        args: { atMs: 1700000003600 },
      });
    });
  });

  describe('occurrence.setPeriod() / setPointInTime()', () => {
    // The SET_PERIOD and SET_POINT_IN_TIME aliases are gone (#193)
    it('setPeriod sends SET_OCCURRENCE_PERIOD with beginMs and endMs', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: ['77003'] }, EntityCommandType.SET_OCCURRENCE_PERIOD);

      await (occ as any).setPeriod(1700000000000, 1700000003600);

      expect(mockBackend.sentCommands).toEqual([
        {
          type: EntityCommandType.SET_OCCURRENCE_PERIOD,
          entityUid: '44001',
          args: { beginMs: 1700000000000, endMs: 1700000003600 },
        },
      ]);
    });

    it('setPointInTime sends SET_OCCURRENCE_POINT with atMs', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: ['77004'] }, EntityCommandType.SET_OCCURRENCE_POINT);

      await (occ as any).setPointInTime(1700000000000);

      expect(mockBackend.sentCommands).toEqual([
        { type: EntityCommandType.SET_OCCURRENCE_POINT, entityUid: '44001', args: { atMs: 1700000000000 } },
      ]);
    });
  });

  describe('occurrence.addParticipant()', () => {
    it('sends ADD_PARTICIPANT with only participantUid', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: ['77005'] }, EntityCommandType.ADD_PARTICIPANT);

      await (occ as any).addParticipant('50002');

      expect(mockBackend.sentCommands).toEqual([
        { type: EntityCommandType.ADD_PARTICIPANT, entityUid: '44001', args: { participantUid: '50002' } },
      ]);
    });
  });

  describe('method availability', () => {
    it('should not expose setBegin / setEnd on non-occurrence entities', () => {
      const block = sdk._createEntity({
        _uid: '73',
        name: { value: 'Block A' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT],
      });

      expect((block as any).setBegin).toBeUndefined();
      expect((block as any).setEnd).toBeUndefined();
    });

    it('should expose setBegin / setEnd on occurrence entities', () => {
      const occ = createOccurrence();

      expect(typeof (occ as any).setBegin).toBe('function');
      expect(typeof (occ as any).setEnd).toBe('function');
    });
  });
});
