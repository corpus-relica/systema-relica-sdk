/**
 * Protocol Interfaces
 *
 * Defines the contracts for backend (Producer) and frontend (Consumer).
 */

import { EntityData, EntityQuery } from './types';
import { EntityCommand, EntityCommandType, CommandResult } from './commands';
import { EntityEvent } from './events';

/**
 * Backend SDK interface (Producer)
 *
 * Implements data layer - Portal communication, persistence, caching.
 */
export interface EntityProducer {
  // Query operations
  get(uid: number): Promise<EntityData>;
  getByKind(query: EntityQuery): Promise<EntityData[]>;

  // Write operations
  create(kindUid: number, data: any): Promise<EntityData>;
  delete(uid: number | number[]): Promise<void>;

  // Command execution: `data` is the command's `CommandResultData` entry
  execute<T extends EntityCommandType>(
    command: EntityCommand<T>,
    context?: ExecutionContext
  ): Promise<CommandResult<T>>;
  executeBatch(commands: EntityCommand[], context?: ExecutionContext): Promise<CommandResult[]>;

  // Real-time subscriptions
  subscribe(entityUid: number, callback: (event: EntityEvent) => void): UnsubscribeFn;
  subscribeToKind(kindUid: number, callback: (event: EntityEvent) => void): UnsubscribeFn;
}

/**
 * Frontend SDK interface (Consumer)
 *
 * Provides rich semantic entity objects with domain methods.
 */
export interface EntityConsumer {
  // Get rich entity objects
  get(uid: number): Promise<any>; // Returns SemanticEntity
  getByKind(kindUid: number): Promise<any[]>; // Returns SemanticEntity[]

  // Create/delete
  create(kindUid: number, data: any): Promise<any>; // Returns SemanticEntity
  delete(uid: number | number[]): Promise<void>;

  // Real-time updates
  onEntityUpdate(callback: (entity: any) => void): UnsubscribeFn;
}

/**
 * Execution context (for backend command execution)
 */
export interface ExecutionContext {
  user?: {
    id: number;
    email?: string;
    roles?: string[];
  };
  session?: {
    id: string;
    ip?: string;
  };
}

/**
 * Unsubscribe function
 */
export type UnsubscribeFn = () => void;

/**
 * Cache adapter interface
 */
export interface CacheAdapter {
  get(key: string): Promise<EntityData | null>;
  set(key: string, value: EntityData, ttl?: number): Promise<void>;
  invalidate(entityUid: number): Promise<void>;
  clear(): Promise<void>;
}

/**
 * PubSub adapter interface
 */
export interface PubSubAdapter {
  publish(channel: string, event: EntityEvent): Promise<void>;
  subscribe(channel: string, callback: (event: EntityEvent) => void): UnsubscribeFn;
}
