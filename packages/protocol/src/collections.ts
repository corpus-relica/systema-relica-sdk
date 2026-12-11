import type { Uid } from './uid';
/**
 * Collection Types (#185 §5)
 *
 * SDK-side mirror of Portal's collection answers (systema-relica#1288,
 * #1312, #1314).
 */

/**
 * A collection the caller can see, with the caller's marks:
 * - `isOwned` / `isDefault`: where *methods* may write. A method's
 *   `collectionUid` must be the default or an owned collection, or it's a
 *   403.
 * - `isPublic`: a non-admin may empty or drop a collection only when it is
 *   `isOwned && !isPublic && !isDefault`.
 * - `writable`: whether the caller may create facts there (admins may write
 *   to collections they don't own).
 */
export interface CollectionInfo {
  uid: Uid;
  name: string;
  description?: string | null;
  factCount?: number;
  isOwned: boolean;
  isDefault: boolean;
  isPublic: boolean;
  writable: boolean;
}

/** A collection just created: the caller owns it, and it is private. */
export interface CreatedCollection {
  uid: Uid;
  name: string;
  description?: string | null;
}

/**
 * Facts in other collections, among those the caller can see, that use a
 * thing defined only in this one: what would dangle if it were emptied or
 * dropped.
 */
export interface CollectionReferences {
  uid: Uid;
  count: number;
  /** Up to 10 of them, lowest fact UID first. */
  examples: Array<{
    fact_uid: Uid;
    collection_uid: Uid | null;
    lh_object_name: string | null;
    rel_type_name: string | null;
    rh_object_name: string | null;
  }>;
}

/** An emptied collection: its facts are gone, the collection stays. */
export interface CollectionEmptied {
  uid: Uid;
  name: string;
  deletedFactCount: number;
}

/** A dropped collection and its facts. */
export interface CollectionDropped {
  deletedCollection: { uid: Uid; name: string };
  affectedFacts: { count: number; action: 'deleted' };
  /** True when it was the caller's default collection. */
  defaultCollectionCleared?: boolean;
}

/** Empty or drop even though facts in other collections still use it. */
export interface CollectionRemoveOptions {
  confirmReferences?: boolean;
}
