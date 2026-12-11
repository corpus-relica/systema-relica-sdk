import type { Uid } from './uid';
/**
 * Entity Events
 *
 * Events represent state changes to entities.
 * Backend publishes events, frontend consumes them.
 */

/**
 * Entity event types
 */
export enum EntityEventType {
  CREATED = 'entity.created',
  UPDATED = 'entity.updated',
  DELETED = 'entity.deleted',
  REFRESHED = 'entity.refreshed',
}

/**
 * Entity event
 */
export interface EntityEvent {
  type: EntityEventType;
  entityUid: Uid;
  data?: any;
  metadata: EventMetadata;
}

/**
 * Event metadata
 */
export interface EventMetadata {
  userId?: number;
  timestamp: number;
  correlationId?: string;
  source?: string;
}

/**
 * Event subscription
 */
export interface EventSubscription {
  channel: string;
  filter?: EventFilter;
}

/**
 * Event filter
 */
export interface EventFilter {
  entityUid?: Uid;
  kindUid?: Uid;
  eventTypes?: EntityEventType[];
}
