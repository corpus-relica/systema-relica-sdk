/**
 * PubSub Adapters
 *
 * Implementations of PubSubAdapter interface for different backends.
 */

import { PubSubAdapter, EntityEvent, UnsubscribeFn } from '@corpus-relica/sdk-protocol';

/**
 * In-memory pub/sub adapter (for development/testing)
 */
export class InMemoryPubSubAdapter implements PubSubAdapter {
  private subscribers = new Map<string, Set<(event: EntityEvent) => void>>();

  async publish(channel: string, event: EntityEvent): Promise<void> {
    const callbacks = this.subscribers.get(channel);
    if (callbacks) {
      callbacks.forEach(cb => {
        // Execute async callbacks without waiting
        Promise.resolve().then(() => cb(event)).catch(console.error);
      });
    }
  }

  subscribe(channel: string, callback: (event: EntityEvent) => void): UnsubscribeFn {
    if (!this.subscribers.has(channel)) {
      this.subscribers.set(channel, new Set());
    }

    this.subscribers.get(channel)!.add(callback);

    // Return unsubscribe function
    return () => {
      const callbacks = this.subscribers.get(channel);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) {
          this.subscribers.delete(channel);
        }
      }
    };
  }

  // Utility for testing
  hasSubscribers(channel: string): boolean {
    return this.subscribers.has(channel) && this.subscribers.get(channel)!.size > 0;
  }

  getSubscriberCount(channel: string): number {
    return this.subscribers.get(channel)?.size || 0;
  }
}
