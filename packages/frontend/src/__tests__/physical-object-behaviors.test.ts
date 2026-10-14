/**
 * Physical Object Behaviors Tests
 *
 * Tests for frontend physical object domain methods.
 * Following TDD approach - these tests should fail initially.
 */

import { RelicaFrontendSDK } from '../core/frontend-sdk';
import { EntityCommand, EntityCommandType, QuintessentialTypes } from '@corpus-relica/sdk-protocol';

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

describe('Frontend Physical Object Behaviors', () => {
  let sdk: RelicaFrontendSDK;
  let mockBackend: MockBackendConnection;

  beforeEach(() => {
    mockBackend = new MockBackendConnection();
    sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'mock-token',
      optimisticUpdates: true
    });
    (sdk as any).executeCommand = (cmd: EntityCommand) => mockBackend.executeCommand(cmd);
  });

  const createPhysicalObject = (overrides: Record<string, any> = {}) => {
    return sdk._createEntity({
      _uid: 73,
      name: { value: 'Block A' },
      _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT],
      connections: [],
      contents: [],
      containers: [],
      locations: [],
      ...overrides
    });
  };

  describe('method availability', () => {
    it('should expose physical object behaviors only on physical objects', () => {
      const physical = createPhysicalObject();

      expect(typeof (physical as any).connect).toBe('function');
      expect(typeof (physical as any).disconnect).toBe('function');
      expect(typeof (physical as any).getConnections).toBe('function');
      expect(typeof (physical as any).putIn).toBe('function');
      expect(typeof (physical as any).takeOut).toBe('function');
      expect(typeof (physical as any).putInto).toBe('function');
      expect(typeof (physical as any).removeFrom).toBe('function');
      expect(typeof (physical as any).unlocate).toBe('function');
      expect(typeof (physical as any).removeFromLocation).toBe('function');

      const concept = sdk._createEntity({
        _uid: 999,
        name: { value: 'Some Concept' },
        _taxonomy: [QuintessentialTypes.ANYTHING]
      });

      expect((concept as any).connect).toBeUndefined();
      expect((concept as any).disconnect).toBeUndefined();
      expect((concept as any).getConnections).toBeUndefined();
      expect((concept as any).putIn).toBeUndefined();
      expect((concept as any).takeOut).toBeUndefined();
      expect((concept as any).putInto).toBeUndefined();
      expect((concept as any).removeFrom).toBeUndefined();
      expect((concept as any).unlocate).toBeUndefined();
    });
  });

  describe('entity.getConnections()', () => {
    it('should return connections from pull data when present', () => {
      const block = createPhysicalObject({
        connections: [{ _uid: 200, name: { value: 'Target' } }]
      });

      const connections = (block as any).getConnections();
      expect(connections).toEqual([{ _uid: 200, name: { value: 'Target' } }]);
    });

    it('should return empty array when connections are missing', () => {
      const block = createPhysicalObject({ connections: undefined });

      const connections = (block as any).getConnections();
      expect(connections).toEqual([]);
    });
  });

  describe('entity.connect()', () => {
    it('should send connect command with targetUid', async () => {
      const block = createPhysicalObject();
      const commandType = EntityCommandType.CONNECT;

      mockBackend.mockResponse({ success: true }, commandType);

      await (block as any).connect(200);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { targetUid: 200 }
      });
    });

    it('should optimistically add connection and confirm on success', async () => {
      const block = createPhysicalObject();
      const commandType = EntityCommandType.CONNECT;

      mockBackend.delayResponse(100, commandType);
      mockBackend.mockResponse({ success: true }, commandType);

      const promise = (block as any).connect(200);
      await Promise.resolve();

      const optimisticData = block.getPullData() as any;
      expect(optimisticData.connections.length).toBe(1);
      expect(optimisticData.connections[0]._optimistic).toBe(true);

      await promise;

      const finalData = block.getPullData() as any;
      expect(finalData.connections.length).toBe(1);
      expect(finalData.connections[0]._optimistic).toBeUndefined();
    });

    it('should rollback optimistic connection on failure', async () => {
      const block = createPhysicalObject();
      const commandType = EntityCommandType.CONNECT;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (block as any).connect(200);
        fail('Expected connect to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = block.getPullData() as any;
      expect(data.connections.length).toBe(0);
    });
  });

  describe('entity.removePart()', () => {
    it('should send removePart command with partUid', async () => {
      const whole = createPhysicalObject({
        parts: [{ _uid: 300, name: { value: 'Wheel' } }, { _uid: 301, name: { value: 'Door' } }]
      });

      mockBackend.mockResponse({ removed: [] }, EntityCommandType.REMOVE_PART);

      await (whole as any).removePart(300);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.REMOVE_PART,
        entityUid: 73,
        args: { partUid: 300 }
      });
      const data = whole.getPullData() as any;
      expect(data.parts.map((p: any) => p._uid)).toEqual([301]);
    });

    it('should roll back the optimistic removal on failure', async () => {
      const whole = createPhysicalObject({
        parts: [{ _uid: 300, name: { value: 'Wheel' } }]
      });

      mockBackend.mockError('Network failure', EntityCommandType.REMOVE_PART);

      await expect((whole as any).removePart(300)).rejects.toThrow('Network failure');

      const data = whole.getPullData() as any;
      expect(data.parts.length).toBe(1);
    });
  });

  describe('entity.disconnect()', () => {
    it('should send disconnect command with targetUid', async () => {
      const block = createPhysicalObject({
        connections: [{ _uid: 200, _factUid: 5001, name: { value: 'Target' } }]
      });
      const commandType = EntityCommandType.DISCONNECT;

      mockBackend.mockResponse({ removed: [] }, commandType);

      await (block as any).disconnect(200);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { targetUid: 200 }
      });
    });

    it('should optimistically remove the target from connections and connected', async () => {
      const block = createPhysicalObject({
        connections: [{ _uid: 200, name: { value: 'Target' } }, { _uid: 201, name: { value: 'Other' } }],
        connected: [{ _uid: 200, name: { value: 'Target' } }]
      });

      mockBackend.mockResponse({ removed: [] }, EntityCommandType.DISCONNECT);

      await (block as any).disconnect(200);

      const data = block.getPullData() as any;
      expect(data.connections.map((c: any) => c._uid)).toEqual([201]);
      expect(data.connected).toEqual([]);
    });

    it('should roll back both arrays on failure', async () => {
      const block = createPhysicalObject({
        connections: [{ _uid: 200, name: { value: 'Target' } }],
        connected: [{ _uid: 200, name: { value: 'Target' } }]
      });
      const commandType = EntityCommandType.DISCONNECT;

      mockBackend.mockError('Network failure', commandType);

      await expect((block as any).disconnect(200)).rejects.toThrow('Network failure');

      const data = block.getPullData() as any;
      expect(data.connections.length).toBe(1);
      expect(data.connected.length).toBe(1);
    });
  });

  describe('entity.putIn()', () => {
    it('should send putIn command with itemUid and containerUid', async () => {
      const container = createPhysicalObject();
      const commandType = EntityCommandType.PUT_IN;

      mockBackend.mockResponse({ success: true }, commandType);

      await (container as any).putIn(300);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { itemUid: 300, containerUid: 73 }
      });
    });

    it('should optimistically add contents and rollback on failure', async () => {
      const container = createPhysicalObject();
      const commandType = EntityCommandType.PUT_IN;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (container as any).putIn(300);
        fail('Expected putIn to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = container.getPullData() as any;
      expect(data.contents.length).toBe(0);
    });
  });

  describe('entity.takeOut()', () => {
    it('should send takeOut command with factUid', async () => {
      const container = createPhysicalObject({
        contents: [{ _uid: 300, _factUid: 5002, name: { value: 'Tool' } }]
      });
      const commandType = EntityCommandType.TAKE_OUT;

      mockBackend.mockResponse({ success: true }, commandType);

      await (container as any).takeOut(5002);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { factUid: 5002 }
      });
    });

    it('should optimistically remove contents by factUid and rollback on failure', async () => {
      const container = createPhysicalObject({
        contents: [{ _uid: 300, _factUid: 5002, name: { value: 'Tool' } }]
      });
      const commandType = EntityCommandType.TAKE_OUT;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (container as any).takeOut(5002);
        fail('Expected takeOut to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = container.getPullData() as any;
      expect(data.contents.length).toBe(1);
    });
  });

  describe('entity.putInto()', () => {
    it('should send putIn command with itemUid and containerUid', async () => {
      const item = createPhysicalObject();
      const commandType = EntityCommandType.PUT_IN;

      mockBackend.mockResponse({ success: true }, commandType);

      await (item as any).putInto(300);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { itemUid: 73, containerUid: 300 }
      });
    });

    it('should optimistically add container and rollback on failure', async () => {
      const item = createPhysicalObject();
      const commandType = EntityCommandType.PUT_IN;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (item as any).putInto(300);
        fail('Expected putInto to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = item.getPullData() as any;
      expect(data.containers.length).toBe(0);
    });
  });

  describe('entity.removeFrom()', () => {
    it('should send takeOut command with factUid', async () => {
      const item = createPhysicalObject({
        containers: [{ _uid: 300, _factUid: 5003, name: { value: 'Drawer' } }]
      });
      const commandType = EntityCommandType.TAKE_OUT;

      mockBackend.mockResponse({ success: true }, commandType);

      await (item as any).removeFrom(5003);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { factUid: 5003 }
      });
    });

    it('should optimistically remove container by factUid and rollback on failure', async () => {
      const item = createPhysicalObject({
        containers: [{ _uid: 300, _factUid: 5003, name: { value: 'Drawer' } }]
      });
      const commandType = EntityCommandType.TAKE_OUT;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (item as any).removeFrom(5003);
        fail('Expected removeFrom to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = item.getPullData() as any;
      expect(data.containers.length).toBe(1);
    });
  });

  describe('entity.unlocate()', () => {
    it('should send unlocate command', async () => {
      const block = createPhysicalObject();
      const commandType = EntityCommandType.UNLOCATE;

      mockBackend.mockResponse({ success: true }, commandType);

      await (block as any).unlocate();

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: {}
      });
    });

    it('should optimistically clear locations and rollback on failure', async () => {
      const block = createPhysicalObject({
        locations: [{ _uid: 400, name: { value: 'Room' } }]
      });
      const commandType = EntityCommandType.UNLOCATE;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (block as any).unlocate();
        fail('Expected unlocate to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = block.getPullData() as any;
      expect(data.locations.length).toBe(1);
    });
  });

  describe('entity.removeFromLocation()', () => {
    it('should send removeFromLocation command with locationUid', async () => {
      const block = createPhysicalObject({
        locations: [{ _uid: 400, name: { value: 'Room' } }]
      });
      const commandType = EntityCommandType.REMOVE_FROM_LOCATION;

      mockBackend.mockResponse({ success: true }, commandType);

      await (block as any).removeFromLocation(400);

      expect(mockBackend.sentCommands).toContainEqual({
        type: commandType,
        entityUid: 73,
        args: { locationUid: 400 }
      });
    });

    it('should optimistically remove specific location and rollback on failure', async () => {
      const block = createPhysicalObject({
        locations: [
          { _uid: 400, name: { value: 'Room A' } },
          { _uid: 401, name: { value: 'Room B' } }
        ]
      });
      const commandType = EntityCommandType.REMOVE_FROM_LOCATION;

      mockBackend.mockError('Network failure', commandType);

      try {
        await (block as any).removeFromLocation(400);
        fail('Expected removeFromLocation to throw');
      } catch (error: any) {
        expect(error.message).toBe('Network failure');
      }

      const data = block.getPullData() as any;
      expect(data.locations.length).toBe(2);
    });
  });

  describe('physicalObject.enterState()', () => {
    it('should send ENTER_STATE command with stateKindUid', async () => {
      const block = createPhysicalObject({ states: [] });

      mockBackend.mockResponse({ stateUid: 87001 }, EntityCommandType.ENTER_STATE);

      const result = await (block as any).enterState(790124);

      expect(mockBackend.sentCommands).toContainEqual({
        type: EntityCommandType.ENTER_STATE,
        entityUid: 73,
        args: { stateKindUid: 790124, beginAtMs: undefined },
      });
      expect(result).toBe(87001);
    });

    it('should forward beginAtMs when provided', async () => {
      const block = createPhysicalObject({ states: [] });

      mockBackend.mockResponse({ stateUid: 87002 }, EntityCommandType.ENTER_STATE);

      await (block as any).enterState(790124, { beginAtMs: 1700000000000 });

      expect(mockBackend.sentCommands[0].args).toEqual({
        stateKindUid: 790124,
        beginAtMs: 1700000000000,
      });
    });

    it('should optimistically expose the new state via getStates() before confirm', async () => {
      const block = createPhysicalObject({ states: [] });

      mockBackend.delayResponse(50, EntityCommandType.ENTER_STATE);
      mockBackend.mockResponse({ stateUid: 87003 }, EntityCommandType.ENTER_STATE);

      const promise = (block as any).enterState(790124);

      // Microtask tick so the optimistic update lands before we assert
      await Promise.resolve();

      const optimisticStates = (block as any).getStates();
      expect(optimisticStates.length).toBe(1);
      expect(optimisticStates[0]._temp).toBe(true);

      const stateUid = await promise;
      expect(stateUid).toBe(87003);

      const finalStates = (block as any).getStates();
      expect(finalStates[0].uid).toBe(87003);
      expect(finalStates[0]._temp).toBeUndefined();
    });

    it('should rollback optimistic state on failure', async () => {
      const block = createPhysicalObject({ states: [] });
      const initialLength = (block as any).getStates().length;

      mockBackend.mockError('Network failure', EntityCommandType.ENTER_STATE);

      await expect((block as any).enterState(790124)).rejects.toThrow('Network failure');

      expect((block as any).getStates().length).toBe(initialLength);
    });
  });
});
