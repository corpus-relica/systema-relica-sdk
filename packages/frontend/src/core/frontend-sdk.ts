/**
 * Frontend SDK - Consumer Implementation
 *
 * Provides rich semantic entity objects with domain methods.
 * Communicates with backend SDK via REST + WebSocket.
 */

import {
  EntityConsumer,
  EntityData,
  EntitySpec,
  EntityCommand,
  EntityEvent,
  UnsubscribeFn,
} from '@corpus-relica/sdk-protocol';
import { SemanticEntity } from './semantic-entity.js';
import { io } from 'socket.io-client';

export interface FrontendSDKConfig {
  token: string;
  optimisticUpdates?: boolean;
  debug?: boolean;
  staleTTL?: number;
}

export class RelicaFrontendSDK implements EntityConsumer {
  private cache: Map<number, SemanticEntity> = new Map();
  private eventHandlers: Set<(entity: SemanticEntity) => void> = new Set();
  private wsClient: WebSocketClient | null = null;
  private tempUidCounter: number = 1;

  constructor(
    private backendUrl: string,
    private config: FrontendSDKConfig
  ) {
    console.log('[RelicaFrontendSDK] Constructor called');
    console.log('[RelicaFrontendSDK] backendUrl:', backendUrl);
    console.log('[RelicaFrontendSDK] typeof window:', typeof window);

    // Initialize WebSocket in browser environments
    if (typeof window !== 'undefined') {
      console.log('[RelicaFrontendSDK] Browser environment detected, calling setupWebSocket()');
      this.setupWebSocket();
    } else {
      console.log('[RelicaFrontendSDK] NOT a browser environment, skipping WebSocket setup');
    }
  }

  /**
   * Get rich semantic entity
   */
  async get(uid: number, spec?: EntitySpec): Promise<SemanticEntity> {
    // Check local cache first
    if (this.cache.has(uid)) {
      const cached = this.cache.get(uid)!;

      // Optionally refresh if stale
      if (this.isStale(cached)) {
        this.debug('Entity stale, refreshing:', uid);
        await cached.refresh();
      }

      return cached;
    }

    this.debug('Fetching entity from backend:', uid);

    // Fetch from backend
    const specParam = spec
      ? `?spec=${encodeURIComponent(typeof spec === 'string' ? spec : JSON.stringify(spec))}`
      : '';
    const response = await fetch(`${this.backendUrl}/entities/${uid}${specParam}`, {
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch entity ${uid}: ${response.statusText}`);
    }

    const data: EntityData = await response.json();

    // Wrap in SemanticEntity
    const entity = new SemanticEntity(data, this);

    // Cache it
    this.cache.set(uid, entity);

    // Subscribe to updates via WebSocket
    this.subscribeToEntity(uid);

    return entity;
  }

  /**
   * Query entities by kind
   */
  async getByKind(kindUid: number, spec?: EntitySpec): Promise<SemanticEntity[]> {
    this.debug('Querying entities of kind:', kindUid);

    const specParam = spec
      ? `&spec=${encodeURIComponent(typeof spec === 'string' ? spec : JSON.stringify(spec))}`
      : '';
    const response = await fetch(
      `${this.backendUrl}/entities?kindUid=${kindUid}${specParam}`,
      { headers: this.getHeaders() }
    );

    if (!response.ok) {
      throw new Error(`Failed to query kind ${kindUid}: ${response.statusText}`);
    }

    const entities: EntityData[] = await response.json();

    // Subscribe to this kind to receive creation events
    this.subscribeToKind(kindUid);

    return entities.map(data => {
      const entity = new SemanticEntity(data, this);
      this.cache.set(data._uid, entity);
      this.subscribeToEntity(data._uid);
      return entity;
    });
  }

  /**
   * Create new entity
   */
  async create(kindUid: number, data: any, spec?: EntitySpec): Promise<SemanticEntity> {
    this.debug('Creating entity of kind:', kindUid);

    const response = await fetch(`${this.backendUrl}/entities`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ kindUid, data, spec })
    });

    if (!response.ok) {
      throw new Error(`Failed to create entity: ${response.statusText}`);
    }

    const entityData: EntityData = await response.json();
    const entity = new SemanticEntity(entityData, this);

    this.cache.set(entity.getUid(), entity);
    this.subscribeToEntity(entity.getUid());

    return entity;
  }

  /**
   * Delete entity
   */
  async delete(uid: number | number[]): Promise<void> {
    const uids = Array.isArray(uid) ? uid : [uid];

    this.debug('Deleting entities:', uids);

    await fetch(`${this.backendUrl}/entities`, {
      method: 'DELETE',
      headers: this.getHeaders(),
      body: JSON.stringify({ uids })
    });

    // Remove from cache
    uids.forEach(u => this.cache.delete(u));
  }

  /**
   * Execute command (called internally by entity methods)
   * Returns command result data
   */
  async executeCommand(command: EntityCommand): Promise<any> {
    const entity = this.cache.get(command.entityUid);

    // Optimistic update
    if (entity && this.config.optimisticUpdates) {
      entity._markOptimistic();
      this.debug('Optimistic update for:', command.entityUid);
    }

    try {
      const response = await fetch(`${this.backendUrl}/entities/commands`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(command)
      });

      if (!response.ok) {
        throw new Error(`Command failed: ${response.statusText}`);
      }

      const result = await response.json();

      // Command succeeded - wait for WebSocket confirmation
      this.debug('Command executed successfully:', command.type);

      return result;
    } catch (error) {
      // Command failed - rollback optimistic update
      if (entity) {
        this.debug('Command failed, rolling back:', command.entityUid);
        await entity.refresh();
      }
      throw error;
    }
  }

  /**
   * Generate temporary UID for optimistic updates
   * Uses simple counter (1, 2, 3, ...)
   */
  generateTempUid(): number {
    return this.tempUidCounter++;
  }

  /**
   * Create entity wrapper for testing
   * Internal helper used by tests to create SemanticEntity instances
   */
  _createEntity(data: EntityData): SemanticEntity {
    return new SemanticEntity(data, this);
  }

  /**
   * Register handler for entity updates
   */
  onEntityUpdate(callback: (entity: SemanticEntity) => void): UnsubscribeFn {
    this.eventHandlers.add(callback);
    return () => this.eventHandlers.delete(callback);
  }

  /**
   * Setup WebSocket for real-time updates
   */
  private setupWebSocket() {
    console.log('[RelicaFrontendSDK] setupWebSocket called');
    console.log('[RelicaFrontendSDK] backendUrl:', this.backendUrl);
    const wsUrl = this.backendUrl.replace(/^http/, 'ws');
    console.log('[RelicaFrontendSDK] WebSocket URL:', wsUrl);
    console.log('[RelicaFrontendSDK] Token length:', this.config.token.length);
    console.log('[RelicaFrontendSDK] Creating WebSocketClient...');
    this.wsClient = new WebSocketClient(wsUrl, this.config.token);

    this.wsClient.on('entity:created', async (event: EntityEvent) => {
      console.log('[RelicaFrontendSDK] entity:created event received:', event);

      // Fetch the new entity
      const entity = await this.get(event.entityUid);
      console.log('[RelicaFrontendSDK] Fetched created entity:');
      console.log('  - UID:', entity.getUid());
      console.log('  - _kindUid:', entity._data._kindUid);
      console.log('  - _taxonomy:', entity._data._taxonomy);
      console.log('  - Full _data:', entity._data);

      // Notify handlers
      console.log('[RelicaFrontendSDK] Notifying', this.eventHandlers.size, 'handlers');
      this.eventHandlers.forEach(handler => handler(entity));
    });

    this.wsClient.on('entity:updated', async (event: EntityEvent) => {
      this.debug('Entity updated via WebSocket:', event.entityUid);

      const entity = this.cache.get(event.entityUid);
      if (entity) {
        await entity.refresh();

        // Notify handlers
        this.eventHandlers.forEach(handler => handler(entity));
      }
    });

    this.wsClient.on('entity:deleted', (event: EntityEvent) => {
      this.debug('Entity deleted via WebSocket:', event.entityUid);
      this.cache.delete(event.entityUid);
    });
  }

  /**
   * Subscribe to entity updates via WebSocket
   */
  private subscribeToEntity(uid: number) {
    if (this.wsClient) {
      this.wsClient.send('subscribe', { entityUid: uid });
    }
  }

  /**
   * Subscribe to kind updates via WebSocket
   */
  private subscribeToKind(kindUid: number) {
    console.log('[RelicaFrontendSDK] subscribeToKind called for kind:', kindUid);
    if (this.wsClient) {
      console.log('[RelicaFrontendSDK] Sending subscribeToKind message to WebSocket');
      this.wsClient.send('subscribeToKind', { kindUid });
    } else {
      console.log('[RelicaFrontendSDK] WARNING: wsClient is null, cannot subscribe to kind');
    }
  }

  /**
   * Get HTTP headers
   */
  private getHeaders(): HeadersInit {
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.config.token}`
    };
  }

  /**
   * Check if entity is stale
   */
  private isStale(entity: SemanticEntity): boolean {
    const age = Date.now() - entity._lastFetched;
    return age > (this.config.staleTTL || 60000); // 1 min default
  }

  /**
   * Debug logging
   */
  private debug(...args: any[]) {
    if (this.config.debug) {
      console.log('[RelicaFrontendSDK]', ...args);
    }
  }
}

/**
 * Socket.io client wrapper (backend uses socket.io, not raw WebSocket)
 */
class WebSocketClient {
  private socket: any = null;
  private handlers: Map<string, Set<Function>> = new Map();
  private messageQueue: Array<{ event: string; data: any }> = [];

  constructor(
    private url: string,
    private token: string
  ) {
    console.log('[WebSocketClient] Constructor called');
    console.log('[WebSocketClient] URL:', this.url);
    console.log('[WebSocketClient] Token present:', !!this.token);
    this.connect();
  }

  private connect() {
    console.log('[WebSocketClient] connect() called, creating socket.io connection');
    console.log('[WebSocketClient] io function available:', typeof io);
    this.socket = io(this.url, {
      query: { token: this.token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 3000,
    });
    console.log('[WebSocketClient] Socket created:', !!this.socket);

    this.socket.on('connect', () => {
      console.log('[WebSocket] Connected');

      // Flush queued messages
      while (this.messageQueue.length > 0) {
        const msg = this.messageQueue.shift()!;
        console.log('[WebSocket] Sending queued message:', msg.event, msg.data);
        this.socket.emit(msg.event, msg.data);
      }
    });

    // Catch-all listener to see ALL events from server
    this.socket.onAny((eventName: string, ...args: any[]) => {
      console.log('[WebSocketClient] Received event from server:', eventName, 'args:', args);
    });

    this.socket.on('disconnect', () => {
      console.log('[WebSocket] Disconnected');
    });

    this.socket.on('error', (error: any) => {
      console.error('[WebSocket] Error:', error);
    });

    // Listen for entity events
    this.socket.on('entity:created', (event: any) => {
      console.log('[WebSocketClient] Received entity:created from server:', event);
      this.emit('entity:created', event);
    });

    this.socket.on('entity:updated', (event: any) => {
      console.log('[WebSocketClient] Received entity:updated from server:', event);
      this.emit('entity:updated', event);
    });

    this.socket.on('entity:deleted', (event: any) => {
      console.log('[WebSocketClient] Received entity:deleted from server:', event);
      this.emit('entity:deleted', event);
    });
  }

  private emit(type: string, data: any) {
    const handlers = this.handlers.get(type);
    if (handlers) {
      handlers.forEach(h => h(data));
    }
  }

  send(event: string, data: any) {
    console.log('[WebSocketClient] send() called - event:', event, 'data:', data, 'connected:', this.socket?.connected);
    if (this.socket?.connected) {
      console.log('[WebSocketClient] Socket connected, emitting:', event, data);
      this.socket.emit(event, data);
    } else {
      console.log('[WebSocketClient] Socket NOT connected, queueing message:', event, data);
      this.messageQueue.push({ event, data });
    }
  }

  on(event: string, handler: Function) {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
  }
}
