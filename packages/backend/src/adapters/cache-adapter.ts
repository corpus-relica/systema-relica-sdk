/**
 * Cache Adapters
 *
 * Implementations of CacheAdapter interface for different backends.
 */

import { CacheAdapter, EntityData } from '@corpus-relica/sdk-protocol';
import type { Uid } from '@corpus-relica/sdk-protocol';

/**
 * In-memory cache adapter (for development/testing)
 */
export class InMemoryCacheAdapter implements CacheAdapter {
  private cache = new Map<string, CacheEntry>();

  async get(key: string): Promise<EntityData | null> {
    const entry = this.cache.get(key);
    if (!entry) return null;

    // Check if expired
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

  async invalidate(entityUid: Uid): Promise<void> {
    // Match legacy keys (`entity:{uid}:...`) and scoped keys, which end in
    // the UID (`...:entity:{uid}`), but not a longer UID (`entity:{uid}7`).
    const pattern = new RegExp(`(^|:)entity:${entityUid}(:|$)`);
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        this.cache.delete(key);
      }
    }
  }

  async clear(): Promise<void> {
    this.cache.clear();
  }

  // Utility for testing
  size(): number {
    return this.cache.size;
  }
}

interface CacheEntry {
  data: EntityData;
  expires: number;
}
