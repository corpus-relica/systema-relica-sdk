# Dual SDK Architecture: Distributed Semantic Entity System

## Executive Summary

A **distributed SDK architecture** where backend and frontend are specialized, complementary components that communicate via a shared protocol. The backend handles data persistence, authorization, and real-time synchronization, while the frontend provides a rich semantic object model with domain methods.

**Architecture Pattern**: Producer-Consumer with Real-Time Sync

```
┌─────────────────────┐         ┌─────────────────────┐
│  Frontend SDK       │◄────────┤  Backend SDK        │
│  (Consumer)         │ Protocol│  (Producer)         │
├─────────────────────┤         ├─────────────────────┤
│ • Rich object model │         │ • Portal API client │
│ • Domain methods    │         │ • Persistence       │
│ • Optimistic updates│         │ • Authorization     │
│ • UI bindings       │         │ • Caching (Redis)   │
│ • Local cache       │         │ • Real-time pub/sub │
└─────────────────────┘         └─────────────────────┘
         ▲                               ▲
         │                               │
         └───────── WebSocket ───────────┘
              (Real-time sync)
```

**Benefits**:
- ✅ Separation of concerns (data vs presentation)
- ✅ Real-time collaboration out of the box
- ✅ Optimistic updates for snappy UI
- ✅ Backend enforces security/authorization
- ✅ Shared protocol, different implementations
- ✅ Same developer experience as single SDK

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Protocol Definition](#protocol-definition)
3. [Backend SDK Specification](#backend-sdk-specification)
4. [Frontend SDK Specification](#frontend-sdk-specification)
5. [Communication Patterns](#communication-patterns)
6. [Implementation Phases](#implementation-phases)
7. [Code Examples](#code-examples)
8. [Security Model](#security-model)
9. [Performance Optimization](#performance-optimization)
10. [Migration Path](#migration-path)

---

## Architecture Overview

### Core Principles

1. **Backend SDK = Data Layer**
   - Owns Portal API communication
   - Manages persistence and caching
   - Enforces authorization rules
   - Publishes entity state changes
   - NO business logic or domain methods

2. **Frontend SDK = Presentation Layer**
   - Consumes entity data from backend
   - Provides rich semantic object model
   - Implements domain methods (addParticipant, setPeriod, etc.)
   - Handles optimistic updates
   - Manages UI state and reactivity

3. **Shared Protocol**
   - Type-safe interface definitions
   - Command/Event messaging pattern
   - Platform-agnostic data structures
   - Versioned for evolution

### Why This Split?

| Concern | Backend SDK | Frontend SDK |
|---------|-------------|--------------|
| **Data Fetching** | ✅ Owns it | ❌ Consumes it |
| **Caching** | ✅ Redis/Memory | ✅ In-memory |
| **Authorization** | ✅ Enforces | ❌ Trusts backend |
| **Domain Methods** | ❌ Pass-through | ✅ Implements |
| **Optimistic Updates** | ❌ N/A | ✅ Implements |
| **Real-time Sync** | ✅ Broadcasts | ✅ Receives |
| **Validation** | ✅ Schema/Auth | ✅ UX/Types |

---

## Protocol Definition

### Package: `@relica/sdk-protocol`

The shared contract between backend and frontend.

#### Core Interfaces

```typescript
/**
 * Raw entity data from Portal Pull API
 */
export interface EntityData {
  _uid: number;
  _taxonomy: number[];
  name?: FactValue<string>;
  [key: string]: any; // Pull spec fields
}

/**
 * Fact value wrapper from Pull API V2
 */
export interface FactValue<T = any> {
  _factUid?: number;
  value: T;
}

/**
 * Pull specification for entity queries
 */
export interface EntitySpec {
  [key: string]: SpecField | SpecRelation;
}

export interface SpecField {
  _field: string;
}

export interface SpecRelation {
  _via: number;
  _array?: boolean;
  [key: string]: any;
}

/**
 * Entity command - request to modify an entity
 */
export interface EntityCommand {
  type: EntityCommandType;
  entityUid: number;
  args: Record<string, any>;
  metadata?: {
    userId?: number;
    timestamp?: number;
    correlationId?: string;
  };
}

export enum EntityCommandType {
  // Universal
  SET_NAME = 'entity.setName',
  CLASSIFY = 'entity.classify',

  // Physical Object
  SET_LOCATION = 'physicalObject.setLocation',
  ADD_PART = 'physicalObject.addPart',
  REMOVE_PART = 'physicalObject.removePart',
  ADD_ASPECT = 'physicalObject.addAspect',

  // Occurrence
  ADD_PARTICIPANT = 'occurrence.addParticipant',
  REMOVE_PARTICIPANT = 'occurrence.removeParticipant',
  SET_PERIOD = 'occurrence.setPeriod',
  SET_POINT_IN_TIME = 'occurrence.setPointInTime',

  // Generic relation
  RELATE = 'entity.relate',
  UNRELATE = 'entity.unrelate',
}

/**
 * Entity event - notification of state change
 */
export interface EntityEvent {
  type: EntityEventType;
  entityUid: number;
  data?: any;
  metadata: {
    userId?: number;
    timestamp: number;
    correlationId?: string;
  };
}

export enum EntityEventType {
  CREATED = 'entity.created',
  UPDATED = 'entity.updated',
  DELETED = 'entity.deleted',
  REFRESHED = 'entity.refreshed',
}

/**
 * Query for entities by kind
 */
export interface EntityQuery {
  kindUid: number;
  spec?: EntitySpec;
  filters?: Record<string, any>;
  limit?: number;
  offset?: number;
}

/**
 * Backend SDK interface (Producer)
 */
export interface EntityProducer {
  // Query operations
  get(uid: number, spec?: EntitySpec): Promise<EntityData>;
  getByKind(query: EntityQuery): Promise<EntityData[]>;

  // Write operations
  create(kindUid: number, data: any, spec?: EntitySpec): Promise<EntityData>;
  delete(uid: number | number[]): Promise<void>;

  // Command execution
  execute(command: EntityCommand): Promise<void>;

  // Real-time subscriptions
  subscribe(entityUid: number, callback: (event: EntityEvent) => void): () => void;
  subscribeToKind(kindUid: number, callback: (event: EntityEvent) => void): () => void;
}

/**
 * Frontend SDK interface (Consumer)
 */
export interface EntityConsumer {
  // Get rich entity objects
  get(uid: number, spec?: EntitySpec): Promise<SemanticEntity>;
  getByKind(kindUid: number, spec?: EntitySpec): Promise<SemanticEntity[]>;

  // Create/delete
  create(kindUid: number, data: any, spec?: EntitySpec): Promise<SemanticEntity>;
  delete(uid: number | number[]): Promise<void>;

  // Real-time updates
  onEntityUpdate(callback: (entity: SemanticEntity) => void): () => void;
}
```

#### Protocol Versioning

```typescript
export const PROTOCOL_VERSION = '1.0.0';

export interface ProtocolMessage {
  version: string;
  type: 'command' | 'event' | 'query' | 'response';
  payload: EntityCommand | EntityEvent | EntityQuery | any;
  id?: string; // For request/response correlation
}
```

---

## Backend SDK Specification

### Package: `@relica/sdk-backend`

**Role**: Data layer - handles Portal API, persistence, caching, real-time pub/sub.

### Core Components

```typescript
import { EntityProducer, EntityData, EntityCommand, EntityEvent } from '@relica/sdk-protocol';

/**
 * Backend SDK - Producer implementation
 */
export class RelicaBackendSDK implements EntityProducer {
  constructor(
    private portalClient: PortalAPIClient,
    private cache: CacheAdapter,
    private pubsub: PubSubAdapter,
    private authz: AuthorizationService,
    private config: BackendSDKConfig
  ) {}

  /**
   * Get entity data (with caching)
   */
  async get(uid: number, spec?: EntitySpec): Promise<EntityData> {
    // Check cache first
    const cacheKey = this.getCacheKey(uid, spec);
    const cached = await this.cache.get(cacheKey);
    if (cached) return cached;

    // Fetch from Portal
    const response = await this.portalClient.modelPull(uid, spec);
    const entityData = response.data.result;

    // Cache it
    await this.cache.set(cacheKey, entityData, this.config.cacheTTL);

    return entityData;
  }

  /**
   * Query entities by kind
   */
  async getByKind(query: EntityQuery): Promise<EntityData[]> {
    // Classified query to Portal
    const classifiedResponse = await this.portalClient.classified(query.kindUid);
    const uids = classifiedResponse.data.facts.map(f => f.lh_object_uid);

    // Batch pull (with caching)
    const entities = await Promise.all(
      uids.map(uid => this.get(uid, query.spec))
    );

    return entities;
  }

  /**
   * Execute domain command
   */
  async execute(command: EntityCommand, context?: ExecutionContext): Promise<void> {
    // Authorization check
    await this.authz.assertCanExecute(command, context?.user);

    // Translate command to Portal operations
    const portalOps = this.translateCommand(command);

    // Execute against Portal
    for (const op of portalOps) {
      await this.executePortalOperation(op);
    }

    // Invalidate cache
    await this.cache.invalidate(command.entityUid);

    // Broadcast event
    const event: EntityEvent = {
      type: EntityEventType.UPDATED,
      entityUid: command.entityUid,
      metadata: {
        userId: context?.user?.id,
        timestamp: Date.now(),
        correlationId: command.metadata?.correlationId,
      }
    };

    await this.pubsub.publish(`entity:${command.entityUid}`, event);
    await this.pubsub.publish(`entity:all`, event);
  }

  /**
   * Translate command to Portal API operations
   */
  private translateCommand(command: EntityCommand): PortalOperation[] {
    switch (command.type) {
      case EntityCommandType.ADD_PARTICIPANT:
        return [{
          type: 'relate',
          lhUid: command.entityUid,
          relTypeUid: 5644, // INVOLVEMENT_AS_PARTICIPANT
          rhUid: command.args.participantUid
        }];

      case EntityCommandType.SET_NAME:
        return [{
          type: 'addAspect',
          entityUid: command.entityUid,
          aspectKind: 5117, // HAS_AS_NAME
          value: command.args.name
        }];

      case EntityCommandType.SET_PERIOD:
        return [{
          type: 'scaffold',
          spec: this.buildPeriodSpec(command.args.startMs, command.args.endMs),
          persist: true
        }];

      // ... more command translations
    }
  }

  /**
   * Subscribe to entity changes
   */
  subscribe(entityUid: number, callback: (event: EntityEvent) => void): () => void {
    const channel = `entity:${entityUid}`;
    return this.pubsub.subscribe(channel, callback);
  }

  /**
   * Subscribe to all entities of a kind
   */
  subscribeToKind(kindUid: number, callback: (event: EntityEvent) => void): () => void {
    // Subscribe to all entity changes, filter by kind
    return this.pubsub.subscribe('entity:all', async (event) => {
      // Fetch entity to check kind
      const entity = await this.get(event.entityUid);
      if (entity._taxonomy?.includes(kindUid)) {
        callback(event);
      }
    });
  }
}
```

### Cache Adapter Interface

```typescript
export interface CacheAdapter {
  get(key: string): Promise<EntityData | null>;
  set(key: string, value: EntityData, ttl?: number): Promise<void>;
  invalidate(entityUid: number): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Redis implementation
 */
export class RedisCacheAdapter implements CacheAdapter {
  constructor(private redis: RedisClient) {}

  async get(key: string): Promise<EntityData | null> {
    const data = await this.redis.get(key);
    return data ? JSON.parse(data) : null;
  }

  async set(key: string, value: EntityData, ttl = 300): Promise<void> {
    await this.redis.setex(key, ttl, JSON.stringify(value));
  }

  async invalidate(entityUid: number): Promise<void> {
    // Find all cache keys for this entity
    const pattern = `entity:${entityUid}:*`;
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }
}

/**
 * In-memory implementation (for dev/testing)
 */
export class InMemoryCacheAdapter implements CacheAdapter {
  private cache = new Map<string, { data: EntityData; expires: number }>();

  async get(key: string): Promise<EntityData | null> {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    return entry.data;
  }

  async set(key: string, value: EntityData, ttl = 300): Promise<void> {
    this.cache.set(key, {
      data: value,
      expires: Date.now() + ttl * 1000
    });
  }

  async invalidate(entityUid: number): Promise<void> {
    const pattern = new RegExp(`^entity:${entityUid}:`);
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        this.cache.delete(key);
      }
    }
  }
}
```

### PubSub Adapter Interface

```typescript
export interface PubSubAdapter {
  publish(channel: string, event: EntityEvent): Promise<void>;
  subscribe(channel: string, callback: (event: EntityEvent) => void): () => void;
}

/**
 * Redis PubSub implementation
 */
export class RedisPubSubAdapter implements PubSubAdapter {
  private subscribers = new Map<string, Set<Function>>();

  constructor(
    private publisher: RedisClient,
    private subscriber: RedisClient
  ) {
    // Set up Redis subscriber
    this.subscriber.on('message', (channel, message) => {
      const callbacks = this.subscribers.get(channel);
      if (callbacks) {
        const event = JSON.parse(message);
        callbacks.forEach(cb => cb(event));
      }
    });
  }

  async publish(channel: string, event: EntityEvent): Promise<void> {
    await this.publisher.publish(channel, JSON.stringify(event));
  }

  subscribe(channel: string, callback: (event: EntityEvent) => void): () => void {
    if (!this.subscribers.has(channel)) {
      this.subscribers.set(channel, new Set());
      this.subscriber.subscribe(channel);
    }

    this.subscribers.get(channel)!.add(callback);

    // Return unsubscribe function
    return () => {
      const callbacks = this.subscribers.get(channel);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.subscriber.unsubscribe(channel);
          this.subscribers.delete(channel);
        }
      }
    };
  }
}

/**
 * WebSocket implementation (for browser clients)
 */
export class WebSocketPubSubAdapter implements PubSubAdapter {
  private wss: WebSocketServer;
  private channelSubscribers = new Map<string, Set<WebSocket>>();

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server });

    this.wss.on('connection', (ws) => {
      ws.on('message', (data) => {
        const message = JSON.parse(data.toString());

        if (message.type === 'subscribe') {
          this.addSubscriber(message.channel, ws);
        } else if (message.type === 'unsubscribe') {
          this.removeSubscriber(message.channel, ws);
        }
      });

      ws.on('close', () => {
        // Remove from all channels
        this.channelSubscribers.forEach((subs) => subs.delete(ws));
      });
    });
  }

  async publish(channel: string, event: EntityEvent): Promise<void> {
    const subscribers = this.channelSubscribers.get(channel);
    if (subscribers) {
      const message = JSON.stringify({ channel, event });
      subscribers.forEach(ws => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(message);
        }
      });
    }
  }

  subscribe(channel: string, callback: (event: EntityEvent) => void): () => void {
    // This is for server-side subscriptions
    // Not typically used in WebSocket adapter
    throw new Error('Use WebSocket client to subscribe');
  }

  private addSubscriber(channel: string, ws: WebSocket) {
    if (!this.channelSubscribers.has(channel)) {
      this.channelSubscribers.set(channel, new Set());
    }
    this.channelSubscribers.get(channel)!.add(ws);
  }

  private removeSubscriber(channel: string, ws: WebSocket) {
    const subscribers = this.channelSubscribers.get(channel);
    if (subscribers) {
      subscribers.delete(ws);
      if (subscribers.size === 0) {
        this.channelSubscribers.delete(channel);
      }
    }
  }
}
```

### NestJS Integration

```typescript
// backend-sdk.module.ts
import { Module } from '@nestjs/common';
import { RelicaBackendSDK } from '@relica/sdk-backend';

@Module({
  providers: [
    {
      provide: 'BACKEND_SDK',
      useFactory: (
        portalClient: PortalAPIClient,
        redisClient: RedisClient,
      ) => {
        const cache = new RedisCacheAdapter(redisClient);
        const pubsub = new RedisPubSubAdapter(redisClient, redisClient);

        return new RelicaBackendSDK(portalClient, cache, pubsub, {
          cacheTTL: 300,
          debug: true
        });
      },
      inject: [PortalAPIClient, 'REDIS_CLIENT']
    }
  ],
  exports: ['BACKEND_SDK']
})
export class BackendSDKModule {}

// entities.controller.ts
@Controller('entities')
export class EntitiesController {
  constructor(
    @Inject('BACKEND_SDK') private sdk: RelicaBackendSDK
  ) {}

  @Get(':uid')
  async getEntity(@Param('uid') uid: number, @Query('spec') spec?: string) {
    const entitySpec = spec ? JSON.parse(spec) : undefined;
    return this.sdk.get(uid, entitySpec);
  }

  @Post('commands')
  async executeCommand(@Body() command: EntityCommand, @User() user: any) {
    await this.sdk.execute(command, { user });
    return { success: true };
  }
}

// entities.gateway.ts (WebSocket)
@WebSocketGateway()
export class EntitiesGateway {
  constructor(
    @Inject('BACKEND_SDK') private sdk: RelicaBackendSDK
  ) {}

  @SubscribeMessage('subscribe')
  handleSubscribe(client: Socket, payload: { entityUid: number }) {
    const unsubscribe = this.sdk.subscribe(payload.entityUid, (event) => {
      client.emit('entity:updated', event);
    });

    // Clean up on disconnect
    client.on('disconnect', unsubscribe);

    return { subscribed: true };
  }
}
```

---

## Frontend SDK Specification

### Package: `@relica/sdk-frontend`

**Role**: Presentation layer - provides rich semantic object model with domain methods.

### Core Components

```typescript
import {
  EntityConsumer,
  EntityData,
  EntityCommand,
  EntityEvent,
  EntityCommandType
} from '@relica/sdk-protocol';

/**
 * Frontend SDK - Consumer implementation
 */
export class RelicaFrontendSDK implements EntityConsumer {
  private wsClient: WebSocketClient;
  private cache: Map<number, SemanticEntity> = new Map();
  private eventHandlers: Set<(entity: SemanticEntity) => void> = new Set();

  constructor(
    private backendUrl: string,
    private options: FrontendSDKConfig
  ) {
    // Initialize WebSocket for real-time updates
    this.wsClient = new WebSocketClient(backendUrl);
    this.setupRealtimeHandlers();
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
        await cached.refresh();
      }
      return cached;
    }

    // Fetch from backend
    const response = await fetch(
      `${this.backendUrl}/entities/${uid}${spec ? '?spec=' + JSON.stringify(spec) : ''}`,
      { headers: this.getHeaders() }
    );

    const data: EntityData = await response.json();

    // Wrap in SemanticEntity
    const entity = new SemanticEntity(data, this);

    // Cache it
    this.cache.set(uid, entity);

    // Subscribe to updates
    this.subscribeToEntity(uid);

    return entity;
  }

  /**
   * Query entities by kind
   */
  async getByKind(kindUid: number, spec?: EntitySpec): Promise<SemanticEntity[]> {
    const response = await fetch(
      `${this.backendUrl}/entities?kindUid=${kindUid}${spec ? '&spec=' + JSON.stringify(spec) : ''}`,
      { headers: this.getHeaders() }
    );

    const entities: EntityData[] = await response.json();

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
    const response = await fetch(`${this.backendUrl}/entities`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ kindUid, data, spec })
    });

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

    await fetch(`${this.backendUrl}/entities`, {
      method: 'DELETE',
      headers: this.getHeaders(),
      body: JSON.stringify({ uids })
    });

    // Remove from cache
    uids.forEach(u => this.cache.delete(u));
  }

  /**
   * Execute command (internal - called by entity methods)
   */
  async executeCommand(command: EntityCommand): Promise<void> {
    // Optimistic update flag
    const entity = this.cache.get(command.entityUid);
    if (entity && this.options.optimisticUpdates) {
      entity._markOptimistic();
    }

    try {
      await fetch(`${this.backendUrl}/entities/commands`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(command)
      });

      // Command succeeded - wait for real-time update to confirm
    } catch (error) {
      // Command failed - rollback optimistic update
      if (entity) {
        await entity.refresh();
      }
      throw error;
    }
  }

  /**
   * Register handler for entity updates
   */
  onEntityUpdate(callback: (entity: SemanticEntity) => void): () => void {
    this.eventHandlers.add(callback);
    return () => this.eventHandlers.delete(callback);
  }

  /**
   * Setup real-time event handlers
   */
  private setupRealtimeHandlers() {
    this.wsClient.on('entity:updated', async (event: EntityEvent) => {
      const entity = this.cache.get(event.entityUid);
      if (entity) {
        await entity.refresh();

        // Notify handlers
        this.eventHandlers.forEach(handler => handler(entity));
      }
    });

    this.wsClient.on('entity:deleted', (event: EntityEvent) => {
      this.cache.delete(event.entityUid);
    });
  }

  /**
   * Subscribe to entity updates via WebSocket
   */
  private subscribeToEntity(uid: number) {
    this.wsClient.send({
      type: 'subscribe',
      entityUid: uid
    });
  }

  private getHeaders(): HeadersInit {
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.options.token}`
    };
  }

  private isStale(entity: SemanticEntity): boolean {
    const age = Date.now() - entity._lastFetched;
    return age > (this.options.staleTTL || 60000); // 1 min default
  }
}
```

### Semantic Entity (Rich Object Model)

```typescript
/**
 * SemanticEntity - Rich domain object with methods
 *
 * This is what developers interact with in the frontend.
 * Methods are resolved from taxonomy and execute commands via SDK.
 */
export class SemanticEntity {
  private _data: EntityData;
  private _sdk: RelicaFrontendSDK;
  private _methodCache: Map<string, Function> = new Map();
  public _lastFetched: number = Date.now();
  private _optimistic: boolean = false;

  constructor(data: EntityData, sdk: RelicaFrontendSDK) {
    this._data = data;
    this._sdk = sdk;

    // Return Proxy for method resolution
    return new Proxy(this, {
      get(target, prop: string | symbol): any {
        // Internal properties
        if (typeof prop === 'symbol' || prop.startsWith('_')) {
          return (target as any)[prop];
        }

        // Promise compatibility
        if (prop === 'then' || prop === 'catch' || prop === 'finally') {
          return undefined;
        }

        // Built-in methods
        if (prop in target) {
          const value = (target as any)[prop];
          if (typeof value === 'function') {
            return value.bind(target);
          }
          return value;
        }

        // Check cache
        if (target._methodCache.has(prop)) {
          return target._methodCache.get(prop);
        }

        // Resolve from taxonomy
        const method = target._resolveMethod(prop);
        if (method) {
          const bound = method.bind(target);
          target._methodCache.set(prop, bound);
          return bound;
        }

        // Method not found
        throw new Error(
          `Method '${prop}' not available for entity ${target._data._uid}. ` +
          `Available: ${target.getAvailableMethods().join(', ')}`
        );
      }
    });
  }

  // ============ Built-in Methods ============

  getUid(): number {
    return this._data._uid;
  }

  getName(): string | null {
    return this._data.name?.value || this._data.name || null;
  }

  getTaxonomy(): number[] {
    return this._data._taxonomy || [];
  }

  getPullData(): EntityData {
    return this._data;
  }

  async refresh(): Promise<void> {
    const fresh = await this._sdk.get(this._data._uid);
    this._data = fresh._data;
    this._lastFetched = Date.now();
    this._optimistic = false;
    this._methodCache.clear();
  }

  getAvailableMethods(): string[] {
    const methods = new Set<string>();

    for (const kindUid of this._data._taxonomy || []) {
      const behaviors = BehaviorRegistry[kindUid];
      if (behaviors) {
        Object.keys(behaviors).forEach(m => methods.add(m));
      }
    }

    return Array.from(methods).sort();
  }

  isKindOf(kindUid: number): boolean {
    return this._data._taxonomy?.includes(kindUid) || false;
  }

  _markOptimistic() {
    this._optimistic = true;
  }

  isOptimistic(): boolean {
    return this._optimistic;
  }

  // ============ Method Resolution ============

  private _resolveMethod(methodName: string): Function | null {
    for (const kindUid of this._data._taxonomy || []) {
      const behaviors = BehaviorRegistry[kindUid];
      if (behaviors && methodName in behaviors) {
        return behaviors[methodName];
      }
    }
    return null;
  }
}
```

### Frontend Behavior Registry

```typescript
import { QuintessentialTypes } from '@relica/sdk-protocol';

/**
 * Frontend behaviors - execute commands via SDK
 *
 * These look like the old SDK methods, but now they send
 * commands to the backend instead of calling Portal directly.
 */
export const BehaviorRegistry: Record<number, Record<string, Function>> = {
  /**
   * ANYTHING - Universal methods
   */
  [QuintessentialTypes.ANYTHING]: {
    async setName(this: SemanticEntity, name: string) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_NAME,
        entityUid: this.getUid(),
        args: { name }
      };

      await this._sdk.executeCommand(command);
    },

    async classify(this: SemanticEntity, kindUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.CLASSIFY,
        entityUid: this.getUid(),
        args: { kindUid }
      };

      await this._sdk.executeCommand(command);
    }
  },

  /**
   * OCCURRENCE - Event methods
   */
  [QuintessentialTypes.OCCURRENCE]: {
    async addParticipant(this: SemanticEntity, participantUid: number, roleUid?: number) {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_PARTICIPANT,
        entityUid: this.getUid(),
        args: { participantUid, roleUid }
      };

      await this._sdk.executeCommand(command);
    },

    async removeParticipant(this: SemanticEntity, participantUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.REMOVE_PARTICIPANT,
        entityUid: this.getUid(),
        args: { participantUid }
      };

      await this._sdk.executeCommand(command);
    },

    async setPeriod(this: SemanticEntity, startMs: number, endMs: number) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_PERIOD,
        entityUid: this.getUid(),
        args: { startMs, endMs }
      };

      await this._sdk.executeCommand(command);
    },

    async setPointInTime(this: SemanticEntity, timeMs: number) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_POINT_IN_TIME,
        entityUid: this.getUid(),
        args: { timeMs }
      };

      await this._sdk.executeCommand(command);
    },

    getParticipants(this: SemanticEntity) {
      const data = this.getPullData() as any;
      return data.participants || [];
    },

    getTemporal(this: SemanticEntity) {
      const data = this.getPullData() as any;
      return data.period || data.point_in_time || null;
    }
  },

  /**
   * PHYSICAL_OBJECT - Physical entity methods
   */
  [QuintessentialTypes.PHYSICAL_OBJECT]: {
    async setLocation(this: SemanticEntity, locationUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.SET_LOCATION,
        entityUid: this.getUid(),
        args: { locationUid }
      };

      await this._sdk.executeCommand(command);
    },

    async addPart(this: SemanticEntity, partUid: number) {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_PART,
        entityUid: this.getUid(),
        args: { partUid }
      };

      await this._sdk.executeCommand(command);
    },

    async addAspect(this: SemanticEntity, aspectKind: number, value: any, uom?: number) {
      const command: EntityCommand = {
        type: EntityCommandType.ADD_ASPECT,
        entityUid: this.getUid(),
        args: { aspectKind, value, uom }
      };

      await this._sdk.executeCommand(command);
    }
  }
};
```

### React Integration

```typescript
// RelicaSDKContext.tsx
import { createContext, useContext, useMemo, useEffect } from 'react';
import { RelicaFrontendSDK } from '@relica/sdk-frontend';

const SDKContext = createContext<RelicaFrontendSDK | null>(null);

export function RelicaSDKProvider({
  children,
  backendUrl,
  token
}: {
  children: React.ReactNode;
  backendUrl: string;
  token: string;
}) {
  const sdk = useMemo(() => {
    return new RelicaFrontendSDK(backendUrl, {
      token,
      optimisticUpdates: true,
      debug: process.env.NODE_ENV === 'development',
      staleTTL: 60000 // 1 minute
    });
  }, [backendUrl, token]);

  return <SDKContext.Provider value={sdk}>{children}</SDKContext.Provider>;
}

export function useSDK() {
  const sdk = useContext(SDKContext);
  if (!sdk) {
    throw new Error('useSDK must be used within RelicaSDKProvider');
  }
  return sdk;
}
```

```typescript
// useEntity.ts - React hook for entity
import { useState, useEffect } from 'react';
import { useSDK } from './RelicaSDKContext';
import type { SemanticEntity } from '@relica/sdk-frontend';

export function useEntity(uid: number, spec?: any) {
  const sdk = useSDK();
  const [entity, setEntity] = useState<SemanticEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    async function loadEntity() {
      try {
        setLoading(true);
        const e = await sdk.get(uid, spec);
        setEntity(e);

        // Subscribe to updates
        unsubscribe = sdk.onEntityUpdate((updated) => {
          if (updated.getUid() === uid) {
            setEntity(updated);
          }
        });

        setLoading(false);
      } catch (err) {
        setError(err as Error);
        setLoading(false);
      }
    }

    loadEntity();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [sdk, uid, spec]);

  return { entity, loading, error };
}
```

```typescript
// useEntities.ts - React hook for entity list
import { useState, useEffect, useCallback } from 'react';
import { useSDK } from './RelicaSDKContext';
import type { SemanticEntity } from '@relica/sdk-frontend';

export function useEntities(kindUid: number, spec?: any) {
  const sdk = useSDK();
  const [entities, setEntities] = useState<SemanticEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    async function loadEntities() {
      try {
        setLoading(true);
        const list = await sdk.getByKind(kindUid, spec);
        setEntities(list);

        // Subscribe to updates
        unsubscribe = sdk.onEntityUpdate((updated) => {
          setEntities(prev =>
            prev.map(e => e.getUid() === updated.getUid() ? updated : e)
          );
        });

        setLoading(false);
      } catch (err) {
        setError(err as Error);
        setLoading(false);
      }
    }

    loadEntities();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [sdk, kindUid, spec]);

  const createEntity = useCallback(async (data: any) => {
    const entity = await sdk.create(kindUid, data, spec);
    setEntities(prev => [...prev, entity]);
    return entity;
  }, [sdk, kindUid, spec]);

  const deleteEntity = useCallback(async (uid: number) => {
    await sdk.delete(uid);
    setEntities(prev => prev.filter(e => e.getUid() !== uid));
  }, [sdk]);

  return { entities, loading, error, createEntity, deleteEntity };
}
```

### Zustand Integration (Optional)

```typescript
// entityStore.ts
import { create } from 'zustand';
import type { SemanticEntity } from '@relica/sdk-frontend';

interface EntityStore {
  entities: Map<number, SemanticEntity>;
  add: (entity: SemanticEntity) => void;
  update: (entity: SemanticEntity) => void;
  remove: (uid: number) => void;
  get: (uid: number) => SemanticEntity | undefined;
}

export const useEntityStore = create<EntityStore>((set, get) => ({
  entities: new Map(),

  add: (entity) => set((state) => {
    const newEntities = new Map(state.entities);
    newEntities.set(entity.getUid(), entity);
    return { entities: newEntities };
  }),

  update: (entity) => set((state) => {
    const newEntities = new Map(state.entities);
    newEntities.set(entity.getUid(), entity);
    return { entities: newEntities };
  }),

  remove: (uid) => set((state) => {
    const newEntities = new Map(state.entities);
    newEntities.delete(uid);
    return { entities: newEntities };
  }),

  get: (uid) => get().entities.get(uid)
}));
```

---

## Communication Patterns

### Pattern 1: Command-Response

**Use case**: Modify entity, wait for confirmation

```typescript
// Frontend
async function addParticipant(event: SemanticEntity, personUid: number) {
  try {
    // Command sent to backend
    await event.addParticipant(personUid);

    // Wait for WebSocket confirmation before updating UI
    // (handled automatically by SDK)

    console.log('Participant added!');
  } catch (error) {
    console.error('Failed to add participant:', error);
  }
}
```

**Flow**:
1. Frontend calls `event.addParticipant(personUid)`
2. Frontend SDK sends command to backend
3. Backend validates, persists to Portal
4. Backend publishes `entity.updated` event via WebSocket
5. Frontend receives event, refreshes entity
6. UI re-renders with new participant

### Pattern 2: Optimistic Updates

**Use case**: Instant UI feedback, confirm later

```typescript
// Frontend SDK (internal)
async executeCommand(command: EntityCommand) {
  const entity = this.cache.get(command.entityUid);

  // Apply change locally (optimistic)
  if (entity && this.options.optimisticUpdates) {
    this.applyOptimisticUpdate(entity, command);
  }

  try {
    // Send to backend
    await this.sendCommand(command);

    // Backend will broadcast confirmation
    // If it arrives, we keep the optimistic change
    // If it fails, we rollback (handled by error catch)
  } catch (error) {
    // Rollback optimistic update
    if (entity) {
      await entity.refresh();
    }
    throw error;
  }
}

private applyOptimisticUpdate(entity: SemanticEntity, command: EntityCommand) {
  switch (command.type) {
    case EntityCommandType.ADD_PARTICIPANT:
      // Immediately add participant to local data
      const data = entity.getPullData() as any;
      if (!data.participants) data.participants = [];
      data.participants.push({
        rh_object_uid: command.args.participantUid,
        _optimistic: true
      });
      entity._markOptimistic();
      break;

    // ... other optimistic updates
  }
}
```

**UI indication**:
```tsx
function ParticipantBadge({ participant }: { participant: any }) {
  const isOptimistic = participant._optimistic;

  return (
    <div className={isOptimistic ? 'opacity-50' : ''}>
      {participant.name}
      {isOptimistic && <Spinner size="sm" />}
    </div>
  );
}
```

### Pattern 3: Real-Time Collaboration

**Use case**: Multiple users editing same entity

```typescript
// User A adds participant
await eventA.addParticipant(personUid);
  ↓ Backend persists
  ↓ Backend broadcasts to all subscribers

// User B's UI updates automatically
useEffect(() => {
  const unsubscribe = sdk.onEntityUpdate((entity) => {
    if (entity.getUid() === eventB.getUid()) {
      // Re-render with new participant
      setEvent(entity);
    }
  });

  return unsubscribe;
}, [sdk]);
```

### Pattern 4: Batch Operations

**Use case**: Update multiple entities at once

```typescript
// Frontend
async function bulkAddParticipant(eventIds: number[], personUid: number) {
  // Fetch all events
  const events = await Promise.all(
    eventIds.map(id => sdk.get(id))
  );

  // Execute commands in parallel
  await Promise.all(
    events.map(event => event.addParticipant(personUid))
  );

  // Backend handles each command
  // Real-time updates come back individually
}
```

---

## Implementation Phases

### Phase 0: Preparation (2-3 days)

**Goal**: Set up package structure and shared protocol

#### Tasks

1. **Create Protocol Package**
   ```bash
   mkdir -p packages/relica-sdk-protocol/src
   cd packages/relica-sdk-protocol
   yarn init -y
   ```

2. **Define Protocol Types**
   - `EntityData`, `EntityCommand`, `EntityEvent`
   - `EntityProducer`, `EntityConsumer` interfaces
   - Command/Event enums
   - Versioning constants

3. **Create Package Exports**
   ```json
   {
     "name": "@relica/sdk-protocol",
     "version": "1.0.0",
     "main": "dist/index.js",
     "types": "dist/index.d.ts",
     "files": ["dist"]
   }
   ```

4. **Set Up Monorepo**
   ```json
   // Root package.json
   {
     "workspaces": [
       "packages/*"
     ]
   }
   ```

**Deliverables**:
- ✅ `@relica/sdk-protocol` package with type definitions
- ✅ Monorepo structure
- ✅ Build configuration (TypeScript)

---

### Phase 1: Backend SDK (3-4 days)

**Goal**: Implement backend producer with caching and pub/sub

#### Tasks

1. **Create Backend Package**
   ```bash
   mkdir -p packages/relica-sdk-backend/src
   ```

2. **Implement Core Producer**
   - `RelicaBackendSDK` class
   - `get()`, `getByKind()` methods
   - Portal API client integration

3. **Implement Cache Adapters**
   - `CacheAdapter` interface
   - `RedisCacheAdapter` implementation
   - `InMemoryCacheAdapter` for dev

4. **Implement PubSub Adapters**
   - `PubSubAdapter` interface
   - `RedisPubSubAdapter` implementation
   - `WebSocketPubSubAdapter` implementation

5. **Implement Command Execution**
   - Command translator (command → Portal operations)
   - Authorization hooks
   - Cache invalidation

6. **NestJS Integration**
   - `BackendSDKModule`
   - `EntitiesController` (REST endpoints)
   - `EntitiesGateway` (WebSocket)

**Deliverables**:
- ✅ `@relica/sdk-backend` package
- ✅ NestJS module for backend SDK
- ✅ REST API for entity operations
- ✅ WebSocket gateway for real-time

---

### Phase 2: Frontend SDK (4-5 days)

**Goal**: Implement frontend consumer with rich object model

#### Tasks

1. **Create Frontend Package**
   ```bash
   mkdir -p packages/relica-sdk-frontend/src
   ```

2. **Implement Core Consumer**
   - `RelicaFrontendSDK` class
   - `get()`, `getByKind()` methods
   - REST client for backend API

3. **Implement SemanticEntity**
   - Proxy-based method resolution
   - Built-in methods (getUid, getName, etc.)
   - Refresh mechanism

4. **Implement Behavior Registry**
   - Frontend behaviors (send commands)
   - Taxonomy-based resolution
   - All quintessential type methods

5. **WebSocket Client**
   - Connect to backend gateway
   - Subscribe to entity updates
   - Handle reconnection

6. **Optimistic Updates**
   - Local state updates before backend confirms
   - Rollback on failure
   - UI indication of optimistic state

7. **React Integration**
   - `RelicaSDKProvider` context
   - `useEntity()` hook
   - `useEntities()` hook
   - `useSDK()` hook

**Deliverables**:
- ✅ `@relica/sdk-frontend` package
- ✅ React hooks and context
- ✅ WebSocket real-time updates
- ✅ Optimistic update support

---

### Phase 3: Integration & Testing (2-3 days)

**Goal**: Wire up frontend to backend, test end-to-end

#### Tasks

1. **Install Frontend SDK in React App**
   ```bash
   cd lightcone_ts
   yarn add @relica/sdk-frontend
   ```

2. **Set Up SDK Provider**
   ```tsx
   // App.tsx
   <RelicaSDKProvider backendUrl="http://localhost:3000" token={authToken}>
     <EventsPage />
   </RelicaSDKProvider>
   ```

3. **Migrate Events UI**
   - Replace REST calls with `useEntities(MEETING_UID)`
   - Use entity methods instead of API calls
   - Add real-time update handling

4. **Test Scenarios**
   - Single user CRUD operations
   - Multi-user real-time collaboration
   - Optimistic updates (success & failure)
   - WebSocket reconnection
   - Cache behavior

5. **Performance Testing**
   - Measure response times
   - Check WebSocket message frequency
   - Monitor cache hit rates
   - Test with 100+ entities

**Deliverables**:
- ✅ Events UI using frontend SDK
- ✅ Real-time collaboration working
- ✅ Optimistic updates working
- ✅ Performance benchmarks

---

### Phase 4: Backend Cleanup (1-2 days)

**Goal**: Remove old EventsSDKService and simplify backend

#### Tasks

1. **Remove Legacy Code**
   - Delete `EventsSDKService`
   - Delete old EventsController routes
   - Keep only: auth, SDK endpoints, WebSocket

2. **Documentation**
   - Update API documentation
   - Write migration guide
   - Document WebSocket protocol

3. **Monitoring**
   - Add metrics for command execution
   - Track WebSocket connections
   - Monitor cache performance

**Deliverables**:
- ✅ Simplified backend (auth + SDK only)
- ✅ Documentation complete
- ✅ Monitoring in place

---

## Code Examples

### Example 1: Simple Event Display

```tsx
// EventCard.tsx
import { useEntity } from '@/hooks/useEntity';

export function EventCard({ eventUid }: { eventUid: number }) {
  const { entity: event, loading, error } = useEntity(eventUid, EVENT_SPEC);

  if (loading) return <Spinner />;
  if (error) return <Error message={error.message} />;
  if (!event) return null;

  return (
    <Card>
      <h2>{event.getName()}</h2>
      <div>
        {event.isOptimistic() && <Badge>Saving...</Badge>}
      </div>
      <ParticipantList participants={event.getParticipants()} />
    </Card>
  );
}
```

### Example 2: Add Participant with Optimistic Update

```tsx
// AddParticipantButton.tsx
import { useEntity } from '@/hooks/useEntity';
import { useState } from 'react';

export function AddParticipantButton({
  eventUid,
  personUid
}: {
  eventUid: number;
  personUid: number;
}) {
  const { entity: event } = useEntity(eventUid);
  const [adding, setAdding] = useState(false);

  async function handleAdd() {
    if (!event) return;

    setAdding(true);
    try {
      // This triggers optimistic update + backend command
      await event.addParticipant(personUid);

      // UI already updated optimistically
      // WebSocket will confirm when backend finishes
    } catch (error) {
      console.error('Failed:', error);
      // Optimistic update already rolled back by SDK
    } finally {
      setAdding(false);
    }
  }

  return (
    <button onClick={handleAdd} disabled={adding}>
      {adding ? 'Adding...' : 'Add Participant'}
    </button>
  );
}
```

### Example 3: Real-Time Event List

```tsx
// EventsList.tsx
import { useEntities } from '@/hooks/useEntities';

const MEETING_UID = 1000000022;

export function EventsList() {
  const {
    entities: events,
    loading,
    createEvent,
    deleteEvent
  } = useEntities(MEETING_UID, EVENT_SPEC);

  async function handleCreate(data: any) {
    const event = await createEvent(data);
    console.log('Created:', event.getName());
  }

  // Real-time updates handled automatically by useEntities hook
  // When another user adds/modifies an event, it appears here

  return (
    <div>
      <button onClick={() => handleCreate({ name: 'New Meeting' })}>
        Create Event
      </button>

      {loading && <Spinner />}

      {events.map(event => (
        <EventCard
          key={event.getUid()}
          event={event}
          onDelete={() => deleteEvent(event.getUid())}
        />
      ))}
    </div>
  );
}
```

### Example 4: Collaborative Editing

```tsx
// CollaborativeEventEditor.tsx
import { useEntity } from '@/hooks/useEntity';
import { useEffect, useState } from 'react';

export function CollaborativeEventEditor({ eventUid }: { eventUid: number }) {
  const { entity: event } = useEntity(eventUid);
  const [title, setTitle] = useState('');
  const [activeUsers, setActiveUsers] = useState<number[]>([]);

  useEffect(() => {
    if (event) {
      setTitle(event.getName() || '');
    }
  }, [event]);

  // Debounced save
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (event && title !== event.getName()) {
        await event.setName(title);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [title, event]);

  // When another user edits, useEntity hook automatically
  // refreshes the entity, triggering the first useEffect

  return (
    <div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Event title"
      />

      {event?.isOptimistic() && <Spinner size="sm" />}

      <ActiveUsersBadge users={activeUsers} />
    </div>
  );
}
```

### Example 5: Backend Command Handler

```typescript
// backend: custom-commands.service.ts
import { Injectable } from '@nestjs/common';
import { EntityCommand, EntityCommandType } from '@relica/sdk-protocol';

@Injectable()
export class CustomCommandsService {
  /**
   * Add custom business logic to command execution
   */
  async onCommandExecute(command: EntityCommand, context: any) {
    // Example: Send notification when participant added
    if (command.type === EntityCommandType.ADD_PARTICIPANT) {
      await this.sendParticipantNotification(
        command.entityUid,
        command.args.participantUid
      );
    }

    // Example: Validate business rules
    if (command.type === EntityCommandType.SET_PERIOD) {
      const { startMs, endMs } = command.args;
      if (endMs <= startMs) {
        throw new Error('End time must be after start time');
      }
    }

    // Example: Log audit trail
    await this.auditLog.record({
      commandType: command.type,
      entityUid: command.entityUid,
      userId: context.user?.id,
      timestamp: Date.now()
    });
  }

  private async sendParticipantNotification(eventUid: number, personUid: number) {
    // Send email, push notification, etc.
  }
}
```

---

## Security Model

### Authorization Layer

```typescript
// Backend: authorization.service.ts
import { Injectable } from '@nestjs/common';
import { EntityCommand } from '@relica/sdk-protocol';

@Injectable()
export class AuthorizationService {
  /**
   * Check if user can execute command
   */
  async assertCanExecute(command: EntityCommand, user?: any) {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    // Check entity-level permissions
    const entity = await this.getEntity(command.entityUid);

    switch (command.type) {
      case EntityCommandType.ADD_PARTICIPANT:
        // Only event organizer can add participants
        if (!this.isOrganizer(entity, user)) {
          throw new ForbiddenException('Only organizer can add participants');
        }
        break;

      case EntityCommandType.DELETE:
        // Only owner can delete
        if (entity.createdBy !== user.id) {
          throw new ForbiddenException('Only owner can delete');
        }
        break;

      // ... more rules
    }
  }

  private isOrganizer(entity: any, user: any): boolean {
    // Check if user is in organizer role
    return entity.organizers?.some((o: any) => o.uid === user.id);
  }
}
```

### Token Security

```typescript
// Frontend: Token management
class TokenManager {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  async getAccessToken(): Promise<string> {
    if (!this.accessToken) {
      throw new Error('Not authenticated');
    }

    // Check if expired
    if (this.isTokenExpired(this.accessToken)) {
      await this.refreshAccessToken();
    }

    return this.accessToken;
  }

  private async refreshAccessToken() {
    const response = await fetch('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: this.refreshToken })
    });

    const { access_token, refresh_token } = await response.json();
    this.accessToken = access_token;
    this.refreshToken = refresh_token;
  }

  private isTokenExpired(token: string): boolean {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return Date.now() >= payload.exp * 1000;
  }
}
```

### WebSocket Authentication

```typescript
// Backend: WebSocket authentication
@WebSocketGateway()
export class EntitiesGateway implements OnGatewayConnection {
  async handleConnection(client: Socket) {
    // Validate token from handshake
    const token = client.handshake.auth.token;

    try {
      const user = await this.authService.validateToken(token);

      // Store user in client data
      client.data.user = user;

      console.log(`Client connected: ${user.id}`);
    } catch (error) {
      client.disconnect();
      throw new WsException('Invalid token');
    }
  }

  @SubscribeMessage('subscribe')
  async handleSubscribe(client: Socket, payload: { entityUid: number }) {
    const user = client.data.user;

    // Check if user can view this entity
    if (!await this.authz.canView(user, payload.entityUid)) {
      throw new WsException('Forbidden');
    }

    // Subscribe to entity updates
    const unsubscribe = this.sdk.subscribe(payload.entityUid, (event) => {
      client.emit('entity:updated', event);
    });

    client.on('disconnect', unsubscribe);
  }
}
```

---

## Performance Optimization

### Backend Caching Strategy

```typescript
/**
 * Multi-tier cache
 */
class TieredCacheAdapter implements CacheAdapter {
  constructor(
    private l1: InMemoryCacheAdapter,  // Fast, small
    private l2: RedisCacheAdapter       // Larger, shared
  ) {}

  async get(key: string): Promise<EntityData | null> {
    // Try L1 first
    let data = await this.l1.get(key);
    if (data) return data;

    // Try L2
    data = await this.l2.get(key);
    if (data) {
      // Promote to L1
      await this.l1.set(key, data);
      return data;
    }

    return null;
  }

  async set(key: string, value: EntityData, ttl?: number): Promise<void> {
    await Promise.all([
      this.l1.set(key, value, ttl),
      this.l2.set(key, value, ttl)
    ]);
  }
}
```

### Frontend Caching Strategy

```typescript
/**
 * Frontend SDK with aggressive caching
 */
class RelicaFrontendSDK {
  private cache: Map<number, CacheEntry> = new Map();

  async get(uid: number, spec?: EntitySpec): Promise<SemanticEntity> {
    const entry = this.cache.get(uid);

    // Return cached if fresh
    if (entry && !this.isStale(entry)) {
      return entry.entity;
    }

    // Return stale while revalidating in background
    if (entry && this.options.staleWhileRevalidate) {
      this.revalidateInBackground(uid, spec);
      return entry.entity;
    }

    // Fetch fresh
    return this.fetchFresh(uid, spec);
  }

  private async revalidateInBackground(uid: number, spec?: EntitySpec) {
    try {
      const fresh = await this.fetchFresh(uid, spec);
      this.cache.set(uid, {
        entity: fresh,
        timestamp: Date.now()
      });
    } catch (error) {
      console.warn('Background revalidation failed:', error);
    }
  }
}
```

### Batch Operations

```typescript
/**
 * Backend: Batch command execution
 */
class RelicaBackendSDK {
  async executeBatch(commands: EntityCommand[]): Promise<void> {
    // Group commands by type
    const grouped = this.groupCommands(commands);

    // Execute each group in optimized way
    for (const [type, cmds] of Object.entries(grouped)) {
      await this.executeBatchOfType(type, cmds);
    }

    // Single broadcast for all changes
    const affectedUids = [...new Set(commands.map(c => c.entityUid))];
    await this.broadcastBatch(affectedUids);
  }

  private async executeBatchOfType(type: string, commands: EntityCommand[]) {
    // Example: Batch all "addParticipant" into single Portal request
    if (type === EntityCommandType.ADD_PARTICIPANT) {
      const facts = commands.map(cmd => ({
        lh_object_uid: cmd.entityUid,
        rel_type_uid: 5644,
        rh_object_uid: cmd.args.participantUid
      }));

      await this.portalClient.submitFacts(facts);
    }
  }
}
```

---

## Migration Path

### Step 1: Deploy Backend SDK (No Frontend Changes)

```typescript
// Backend SDK deployed alongside old EventsSDKService
// Old frontend still uses REST API
// New backend provides both:
//   - Old REST endpoints (EventsController)
//   - New SDK endpoints (EntitiesController)
```

**Risk**: Low - Just adding new endpoints

### Step 2: Migrate One Feature to Frontend SDK

```typescript
// Migrate just Events to frontend SDK
// Keep People, Places on old REST API

// App.tsx
<RelicaSDKProvider backendUrl="..." token={token}>
  <EventsPage />  {/* Uses frontend SDK */}
</RelicaSDKProvider>

<PeoplePage />  {/* Still uses REST */}
<PlacesPage />  {/* Still uses REST */}
```

**Risk**: Medium - Can rollback if issues

### Step 3: Migrate Remaining Features

```typescript
// Gradually migrate each feature
// Events → People → Places → etc.
```

**Risk**: Low - Proven pattern from step 2

### Step 4: Remove Old REST API

```typescript
// Delete EventsController
// Delete EventsSDKService
// Backend is now just: Auth + SDK
```

**Risk**: Low - All clients migrated

---

## Timeline

| Phase | Duration | Deliverable |
|-------|----------|-------------|
| **Phase 0** | 2-3 days | Protocol package + monorepo |
| **Phase 1** | 3-4 days | Backend SDK + NestJS integration |
| **Phase 2** | 4-5 days | Frontend SDK + React hooks |
| **Phase 3** | 2-3 days | Integration + testing |
| **Phase 4** | 1-2 days | Cleanup + documentation |
| **Total** | **12-17 days** | **Full dual-SDK system** |

---

## Success Criteria

### Technical Metrics

- [ ] **Backend SDK**
  - Response time <100ms for cached gets
  - Cache hit rate >80% after warmup
  - Supports 1000+ concurrent WebSocket connections
  - Command execution <200ms

- [ ] **Frontend SDK**
  - Bundle size <50KB gzipped
  - Optimistic updates feel instant (<50ms)
  - Real-time updates <500ms latency
  - Works offline (queues commands)

- [ ] **Integration**
  - Zero breaking changes for end users
  - All existing features work
  - New real-time collaboration works
  - Performance same or better

### Developer Experience

- [ ] Same API as old single SDK
- [ ] Type-safe with autocomplete
- [ ] Clear error messages
- [ ] Good documentation
- [ ] Easy to add new commands

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| WebSocket reliability | High | Implement reconnection + command queue |
| Cache consistency | Medium | Use TTL + invalidation on write |
| Authorization bypass | High | Backend always validates commands |
| Optimistic update conflicts | Medium | Rollback on failure + user notification |
| Complex debugging | Medium | Correlation IDs + comprehensive logging |

---

## Conclusion

This dual-SDK architecture provides:

✅ **Separation of concerns** - Backend handles data, frontend handles UX
✅ **Real-time collaboration** - Built-in via WebSocket pub/sub
✅ **Optimistic updates** - Snappy UI with backend confirmation
✅ **Security** - Backend enforces all authorization rules
✅ **Developer experience** - Same familiar SDK API
✅ **Scalability** - Backend can cache/batch, frontend can optimize UI
✅ **Future-proof** - Easy to add new commands, new entity types

The key insight: **Backend and frontend solve different problems**, so they should be specialized implementations that communicate via a shared protocol. This is the same pattern used by Firebase, Supabase, Meteor, and other modern platforms.

---

**Status**: 📋 Planning Complete
**Ready to Implement**: ✅ Yes
**Estimated Effort**: 12-17 days
**Next Step**: Phase 0 - Set up protocol package

---

**Created**: 2025-01-10
**Author**: Claude & Marc
**Version**: 1.0
