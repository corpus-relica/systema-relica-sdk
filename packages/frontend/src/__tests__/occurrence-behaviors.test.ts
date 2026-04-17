/**
 * Occurrence Behaviors Tests
 *
 * Tests for frontend OCCURRENCE domain methods introduced alongside the
 * state lifecycle work (issue #160): setBegin / setEnd passthroughs to the
 * archivist time-point helpers.
 */

import { RelicaFrontendSDK } from '../core/frontend-sdk';
import { EntityCommand, EntityCommandType, QuintessentialTypes } from '@corpus-relica/sdk-protocol';

class MockBackendConnection {
  public sentCommands: EntityCommand[] = [];
  private responses: Map<string, any> = new Map();

  mockResponse(data: any, commandType?: EntityCommandType) {
    const key = commandType || 'default';
    this.responses.set(key, data);
  }

  async executeCommand(command: EntityCommand): Promise<any> {
    this.sentCommands.push(command);
    return this.responses.get(command.type) || this.responses.get('default') || { success: true };
  }
}

describe('Frontend Occurrence Behaviors', () => {
  let sdk: RelicaFrontendSDK;
  let mockBackend: MockBackendConnection;

  beforeEach(() => {
    mockBackend = new MockBackendConnection();
    sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'mock-token',
      optimisticUpdates: true,
    });
    (sdk as any).executeCommand = (cmd: EntityCommand) => mockBackend.executeCommand(cmd);
  });

  const createOccurrence = (overrides: Record<string, any> = {}) =>
    sdk._createEntity({
      _uid: 44001,
      name: { value: 'Closing Event' },
      _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.OCCURRENCE],
      ...overrides,
    });

  describe('occurrence.setBegin()', () => {
    it('should send SET_OCCURRENCE_BEGIN with atMs', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: [77001] }, EntityCommandType.SET_OCCURRENCE_BEGIN);

      await (occ as any).setBegin(1700000000000);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.SET_OCCURRENCE_BEGIN,
        entityUid: 44001,
        args: { atMs: 1700000000000, timeUnit: undefined },
      });
    });

    it('should forward explicit timeUnit', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: [77001] }, EntityCommandType.SET_OCCURRENCE_BEGIN);

      await (occ as any).setBegin(1700000000000, 999);

      expect(mockBackend.sentCommands[0].args).toEqual({
        atMs: 1700000000000,
        timeUnit: 999,
      });
    });
  });

  describe('occurrence.setEnd()', () => {
    it('should send SET_OCCURRENCE_END with atMs', async () => {
      const occ = createOccurrence();
      mockBackend.mockResponse({ factUids: [77002] }, EntityCommandType.SET_OCCURRENCE_END);

      await (occ as any).setEnd(1700000003600);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.SET_OCCURRENCE_END,
        entityUid: 44001,
        args: { atMs: 1700000003600, timeUnit: undefined },
      });
    });
  });

  describe('method availability', () => {
    it('should not expose setBegin / setEnd on non-occurrence entities', () => {
      const block = sdk._createEntity({
        _uid: 73,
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
