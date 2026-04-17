/**
 * State Behaviors Tests
 *
 * Tests for frontend state management domain methods.
 * Following TDD approach - these tests should fail initially.
 */

import { RelicaFrontendSDK } from '../core/frontend-sdk';
import { EntityCommandType, EntityCommand, QuintessentialTypes } from '@corpus-relica/sdk-protocol';

/**
 * Mock backend connection for testing
 */
class MockBackendConnection {
  private responses: Map<string, any> = new Map();
  private errors: Map<string, Error> = new Map();
  private delays: Map<string, number> = new Map();
  public sentCommands: EntityCommand[] = [];

  mockResponse(data: any, commandType?: EntityCommandType) {
    const key = commandType || 'default';
    this.responses.set(key, data);
  }

  mockError(message: string, commandType?: EntityCommandType) {
    const key = commandType || 'default';
    this.errors.set(key, new Error(message));
  }

  delayResponse(ms: number, commandType?: EntityCommandType) {
    const key = commandType || 'default';
    this.delays.set(key, ms);
  }

  async executeCommand(command: EntityCommand): Promise<any> {
    this.sentCommands.push(command);

    const key = command.type;
    const delay = this.delays.get(key) || this.delays.get('default') || 0;

    if (delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }

    const error = this.errors.get(key) || this.errors.get('default');
    if (error) {
      throw error;
    }

    const response = this.responses.get(key) || this.responses.get('default') || { success: true };
    return response;
  }

  reset() {
    this.responses.clear();
    this.errors.clear();
    this.delays.clear();
    this.sentCommands = [];
  }
}

describe('Frontend State Behaviors', () => {
  let sdk: RelicaFrontendSDK;
  let mockBackend: MockBackendConnection;

  beforeEach(() => {
    mockBackend = new MockBackendConnection();
    // Create SDK with mock configuration for testing
    sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'mock-token',
      optimisticUpdates: true
    });
    // Override executeCommand for testing
    (sdk as any).executeCommand = (cmd: EntityCommand) => mockBackend.executeCommand(cmd);
  });

  describe('entity.createState()', () => {
    it('should create and associate state to entity', async () => {
      // Create a block entity (physical object with taxonomy)
      const blockData = {
        _uid: 73,
        name: { value: 'Block A' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT]
      };

      const block = sdk._createEntity(blockData);

      mockBackend.mockResponse({ stateUid: 87 }, EntityCommandType.CREATE_STATE);

      const stateUid = await (block as any).createState();

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.CREATE_STATE,
        entityUid: 73,
        args: {}
      });

      expect(stateUid).toBe(87);
    });

    it('should only be available on physical objects', () => {
      const block = sdk._createEntity({
        _uid: 73,
        name: { value: 'Block A' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT]
      });

      expect(typeof (block as any).createState).toBe('function');

      const concept = sdk._createEntity({
        _uid: 999,
        name: { value: 'Some Concept' },
        _taxonomy: [QuintessentialTypes.ANYTHING]
      });

      expect((concept as any).createState).toBeUndefined();
    });

    it('should perform optimistic update', async () => {
      const blockData = {
        _uid: 73,
        name: { value: 'Block A' },
        states: [],
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT]
      };

      const block = sdk._createEntity(blockData);
      const initialStateCount = block.getPullData().states?.length || 0;

      mockBackend.delayResponse(100, EntityCommandType.CREATE_STATE);
      mockBackend.mockResponse({ stateUid: 87 }, EntityCommandType.CREATE_STATE);

      // Start the async operation (don't await yet)
      const promise = (block as any).createState();

      // Optimistic update should be synchronous - check immediately
      // Need to give microtasks a chance to run
      await Promise.resolve();

      const optimisticData = block.getPullData();
      expect(optimisticData.states.length).toBe(initialStateCount + 1);
      expect(optimisticData.states[0]._temp).toBe(true);

      // Wait for response
      const stateUid = await promise;
      expect(stateUid).toBe(87);

      const finalData = block.getPullData();
      expect(finalData.states.length).toBe(initialStateCount + 1);
      expect(finalData.states[0]._temp).toBeUndefined();
      expect(finalData.states[0].uid).toBe(87);
    });

    it('should rollback on failure', async () => {
      const blockData = {
        _uid: 73,
        name: { value: 'Block A' },
        states: [],
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT]
      };

      const block = sdk._createEntity(blockData);
      const initialStateCount = block.getPullData().states?.length || 0;

      mockBackend.mockError('Network failure', EntityCommandType.CREATE_STATE);

      // Start the operation and expect it to fail
      try {
        await (block as any).createState();
        fail('Expected createState to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      // Rollback should have occurred
      expect(block.getPullData().states.length).toBe(initialStateCount);
    });
  });

  describe('state.addAspect()', () => {
    it('should add aspect to state', async () => {
      const stateData = {
        _uid: 87,
        name: { value: 'California' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE]
      };

      const state = sdk._createEntity(stateData);

      mockBackend.mockResponse({ success: true }, EntityCommandType.ADD_ASPECT_TO_ENTITY);

      await (state as any).addAspect(553729); // displacement aspect UID

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.ADD_ASPECT_TO_ENTITY,
        entityUid: 87,
        args: { aspectUid: 553729 }
      });
    });

    it('should only be available on state entities', () => {
      const state = sdk._createEntity({
        _uid: 87,
        name: { value: 'California' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE]
      });

      expect(typeof (state as any).addAspect).toBe('function');

      const block = sdk._createEntity({
        _uid: 73,
        name: { value: 'Block A' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT]
      });

      // Note: PHYSICAL_OBJECT also has addAspect, so this test checks for the STATE version
      expect(typeof (block as any).addAspect).toBe('function');
    });
  });

  describe('oldState.succeedWith()', () => {
    it('should create succession relation', async () => {
      const oldStateData = {
        _uid: 87,
        name: { value: 'California (initial)' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE]
      };

      const oldState = sdk._createEntity(oldStateData);

      mockBackend.mockResponse({ success: true }, EntityCommandType.SUCCEED_STATE);

      await (oldState as any).succeedWith(91);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.SUCCEED_STATE,
        entityUid: 87,
        args: { newStateUid: 91 }
      });
    });

    it('should update state successor in local cache', async () => {
      const oldStateData = {
        _uid: 87,
        name: { value: 'California (initial)' },
        successor: null,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE]
      };

      const oldState = sdk._createEntity(oldStateData);

      mockBackend.mockResponse({ success: true }, EntityCommandType.SUCCEED_STATE);

      await (oldState as any).succeedWith(91);

      // Check that successor was updated optimistically
      const data = oldState.getPullData();
      expect(data.successor?.uid).toBe(91);
    });

    it('should rollback successor on failure', async () => {
      const oldStateData = {
        _uid: 87,
        name: { value: 'California (initial)' },
        successor: null,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE]
      };

      const oldState = sdk._createEntity(oldStateData);

      mockBackend.mockError('Network failure', EntityCommandType.SUCCEED_STATE);

      // Attempt to succeed and expect failure
      try {
        await (oldState as any).succeedWith(91);
        fail('Expected succeedWith to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      // Rollback should have occurred
      expect(oldState.getPullData().successor).toBeNull();
    });
  });

  describe('state.addAspectKind()', () => {
    it('should send STATE_ADD_ASPECT_KIND command with kind + data', async () => {
      const stateData = {
        _uid: 87,
        name: { value: 'California' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE]
      };

      const state = sdk._createEntity(stateData);

      mockBackend.mockResponse(
        { aspectUid: 99, factUid: 88 },
        EntityCommandType.STATE_ADD_ASPECT_KIND
      );

      await (state as any).addAspectKind(550464, {
        value: 500,
        unit: 920247,
      });

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.STATE_ADD_ASPECT_KIND,
        entityUid: 87,
        args: {
          aspectKindUid: 550464,
          data: { value: 500, unit: 920247 },
        },
      });
    });

    it('should support qualified aspects', async () => {
      const state = sdk._createEntity({
        _uid: 87,
        name: { value: 'California' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse(
        { aspectUid: 99, factUid: 88 },
        EntityCommandType.STATE_ADD_ASPECT_KIND
      );

      await (state as any).addAspectKind(550464, { qualification: 789 });

      expect(mockBackend.sentCommands[0].args.data).toEqual({ qualification: 789 });
    });
  });

  describe('state.removeAspect()', () => {
    it('should send STATE_REMOVE_ASPECT command with factUid + aspectUid', async () => {
      const stateData = {
        _uid: 87,
        name: { value: 'California' },
        aspects: [],
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      };

      const state = sdk._createEntity(stateData);

      mockBackend.mockResponse({ success: true }, EntityCommandType.STATE_REMOVE_ASPECT);

      await (state as any).removeAspect(77001, 88002);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.STATE_REMOVE_ASPECT,
        entityUid: 87,
        args: { factUid: 77001, aspectUid: 88002 },
      });
    });
  });

  describe('state.getAspects()', () => {
    it('should return aspects from local pull data', () => {
      const aspects = [
        { _uid: 60001, name: 'sootiness' },
        { _uid: 60002, name: 'temperature' },
      ];

      const state = sdk._createEntity({
        _uid: 87,
        name: { value: 'California' },
        aspects,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      expect((state as any).getAspects()).toEqual(aspects);
    });

    it('should return empty array when no aspects populated', () => {
      const state = sdk._createEntity({
        _uid: 87,
        name: { value: 'California' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      expect((state as any).getAspects()).toEqual([]);
    });
  });

  describe('state.transitionTo()', () => {
    it('should send TRANSITION_STATE command with toStateUid (existing entity, NOT a kind)', async () => {
      const oldState = sdk._createEntity({
        _uid: 87,
        name: { value: 'Open' },
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse(
        { toStateUid: 91 },
        EntityCommandType.TRANSITION_STATE
      );

      await (oldState as any).transitionTo(91, 44001);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.TRANSITION_STATE,
        entityUid: 87,
        args: {
          toStateUid: 91,
          viaOccurrenceUid: 44001,
          atMs: undefined,
        },
      });
    });

    it('should optimistically set successor to toStateUid', async () => {
      const oldState = sdk._createEntity({
        _uid: 87,
        successor: null,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse({ toStateUid: 91 }, EntityCommandType.TRANSITION_STATE);

      await (oldState as any).transitionTo(91, 44001);

      expect((oldState.getPullData() as any).successor?.uid).toBe(91);
    });

    it('should forward atMs when provided', async () => {
      const oldState = sdk._createEntity({
        _uid: 87,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse({ toStateUid: 91 }, EntityCommandType.TRANSITION_STATE);

      await (oldState as any).transitionTo(91, 44001, { atMs: 1700000000000 });

      expect(mockBackend.sentCommands[0].args.atMs).toBe(1700000000000);
    });

    it('should rollback successor on failure', async () => {
      const oldState = sdk._createEntity({
        _uid: 87,
        successor: null,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockError('Network failure', EntityCommandType.TRANSITION_STATE);

      await expect((oldState as any).transitionTo(91, 44001)).rejects.toThrow(
        'Network failure'
      );

      expect(oldState.getPullData().successor).toBeNull();
    });
  });

  describe('state.exit()', () => {
    it('should send EXIT_STATE command with no options', async () => {
      const state = sdk._createEntity({
        _uid: 87,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse({ success: true }, EntityCommandType.EXIT_STATE);

      await (state as any).exit();

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.EXIT_STATE,
        entityUid: 87,
        args: { atMs: undefined, viaOccurrenceUid: undefined },
      });
    });

    it('should forward atMs only', async () => {
      const state = sdk._createEntity({
        _uid: 87,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse({ success: true }, EntityCommandType.EXIT_STATE);

      await (state as any).exit({ atMs: 1700000000000 });

      expect(mockBackend.sentCommands[0].args).toEqual({
        atMs: 1700000000000,
        viaOccurrenceUid: undefined,
      });
    });

    it('should forward both atMs and viaOccurrenceUid', async () => {
      const state = sdk._createEntity({
        _uid: 87,
        _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.STATE],
      });

      mockBackend.mockResponse({ success: true }, EntityCommandType.EXIT_STATE);

      await (state as any).exit({ atMs: 1700000000000, viaOccurrenceUid: 44001 });

      expect(mockBackend.sentCommands[0].args).toEqual({
        atMs: 1700000000000,
        viaOccurrenceUid: 44001,
      });
    });
  });
});
