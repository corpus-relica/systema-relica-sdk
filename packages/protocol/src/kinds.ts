import type { Uid } from './uid';
/**
 * Making kinds (#202)
 *
 * Every category's `createKind` writes `new > 1146 > supertype`. With no
 * supertype the new kind goes directly under the category's top kind.
 */

/** What a category's `createKind` writes. */
export interface CreateKindInput {
  name: string;
  /**
   * The kind to put it under. It must be the category's top kind or a kind
   * under it. Defaults to the category's top kind (e.g. physical object
   * 730044).
   */
  supertypeUid?: Uid;
  /** The discriminator clause ("that …"), stored as its definition. */
  description?: string;
}

/** What `physicalObjectOps.createWithNewKind` writes: an individual of a new kind. */
export interface CreateWithNewKindInput {
  /** The individual's name. */
  name: string;
  description?: string;
  /** The new kind it is classified as. */
  kind: CreateKindInput;
}

/** What `physicalObjectOps.createWithNewKind` answers. */
export interface CreateWithNewKindResult {
  kindUid: Uid;
  uid: Uid;
}
