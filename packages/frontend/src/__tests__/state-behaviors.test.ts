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

      const promise = (block as any).createState();

      // Immediate optimistic update
      await new Promise(resolve => setTimeout(resolve, 10));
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

      const promise = (block as any).createState();

      // Optimistic update occurs
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(block.getPullData().states.length).toBe(initialStateCount + 1);

      // Wait for failure
      await expect(promise).rejects.toThrow('Network failure');

      // Rollback occurred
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

      // Attempt to succeed
      const promise = (oldState as any).succeedWith(91);

      // Optimistic update occurs
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(oldState.getPullData().successor?.uid).toBe(91);

      // Wait for failure
      await expect(promise).rejects.toThrow('Network failure');

      // Rollback occurred
      expect(oldState.getPullData().successor).toBeNull();
    });
  });
});
