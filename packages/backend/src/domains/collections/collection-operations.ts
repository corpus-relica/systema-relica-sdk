/**
 * Collection Operations
 *
 * The caller's collections (systema-relica#1288, #1312, #1314): list them
 * with their marks, create one they own, and empty or drop it.
 *
 * A method writes into the caller's default collection or one they own
 * (pass its UID as `collectionUid`); anything else is a 403. Dropping
 * undoes only what was added in the collection.
 *
 * @example
 * const scratch = await sdk.collections.create('import 2026-10-14');
 * await sdk.methods.commitScript(steps, key, { collectionUid: scratch.uid });
 * // … and to undo the import:
 * await sdk.collections.drop(scratch.uid);
 */

import type {
  CollectionDropped,
  CollectionEmptied,
  CollectionInfo,
  CollectionReferences,
  CollectionRemoveOptions,
  CreatedCollection,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import type { Uid } from '@corpus-relica/sdk-protocol';

export class CollectionOperations extends DomainOperations {
  /**
   * The collections the caller can see, each marked `isOwned`, `isDefault`,
   * `isPublic` and `writable`.
   */
  async list(): Promise<CollectionInfo[]> {
    return this.portal.listCollections(this.userToken);
  }

  /** The collections a method may write into: the default and the owned ones. */
  async listWritableByMethods(): Promise<CollectionInfo[]> {
    return (await this.list()).filter((c) => c.isOwned || c.isDefault);
  }

  /**
   * Create a collection the caller owns. It starts private.
   *
   * @throws PortalRequestError, e.g. 400 without a name
   */
  async create(name: string, description?: string): Promise<CreatedCollection> {
    return this.portal.createCollection(this.userToken, name, description);
  }

  /**
   * Facts in other collections (among those the caller can see) that use
   * things defined only in this one: what an empty or a drop would leave
   * dangling. `examples` holds up to 10.
   */
  async references(collectionUid: Uid): Promise<CollectionReferences> {
    return this.portal.collectionReferences(this.userToken, collectionUid);
  }

  /**
   * Delete every fact in a collection the caller owns, keeping the
   * collection. Not their default, and not while it is public.
   *
   * @throws PortalRequestError with status 409 while other collections use
   *   things defined in it (pass `confirmReferences` to empty anyway), 403
   *   when the caller may not empty it
   */
  async empty(collectionUid: Uid, options?: CollectionRemoveOptions): Promise<CollectionEmptied> {
    const emptied = await this.portal.emptyCollection(this.userToken, collectionUid, options);
    await this.sdk.clearCache();
    return emptied;
  }

  /**
   * Delete a collection the caller owns, and its facts.
   *
   * @throws PortalRequestError with status 409 while other collections use
   *   things defined in it (pass `confirmReferences` to drop anyway), 403
   *   when the caller may not drop it
   */
  async drop(collectionUid: Uid, options?: CollectionRemoveOptions): Promise<CollectionDropped> {
    const dropped = await this.portal.dropCollection(this.userToken, collectionUid, options);
    await this.sdk.clearCache();
    return dropped;
  }
}
