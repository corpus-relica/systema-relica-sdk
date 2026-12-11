/**
 * Definition Operations
 *
 * Methods on anything (730000) that change what a thing is called or what
 * it is (systema-relica#1262, #1269), and the kind hierarchy reads. Mounts
 * differ by side (systema-relica#1304):
 *
 * | Method | Invoked on |
 * |---|---|
 * | `rename`, `addAlias` | a kind or an individual |
 * | `reclassify` | an individual |
 * | `changeSupertype`, `getSubtypes` | a kind |
 *
 * Definition edits never leave a thing ungrounded: a change that would
 * leave it without a supertype or classification is refused (422).
 *
 * `getSupertypes` isn't wrapped: on the platform it answers the kind itself
 * once per subtype (systema-relica#1334).
 */

import type { EntityData } from '@corpus-relica/sdk-protocol';
import { extractResolvedEntities } from '../../utils/resolved-mapper';
import { DomainOperations, WriteResult } from '../base/domain-operations';
import type { Uid } from '@corpus-relica/sdk-protocol';

export class DefinitionOperations extends DomainOperations {
  /**
   * Give a kind or an individual a new name.
   *
   * The name changes in place: no fact is created or deleted. Every defining
   * fact must be in a collection the caller may write; collections, method
   * definitions and system kinds can't be renamed.
   *
   * @throws MethodInvokeError (422) when the platform refuses it
   */
  async rename(uid: Uid, name: string): Promise<void> {
    await this.invokeWrite(uid, 'rename', { name });
  }

  /**
   * Add another name: a synonym, abbreviation, code … by its relation.
   *
   * @param relationUid - The name relation, e.g. 1981 (synonym)
   * @param languageUid - The phrase's language, when it has one
   */
  async addAlias(uid: Uid, phrase: string, relationUid: Uid, languageUid?: Uid): Promise<WriteResult> {
    const params: Record<string, unknown> = { phrase, relationUid };
    if (languageUid != null) params.languageUid = languageUid;
    const result = await this.invokeWrite(uid, 'addAlias', params);
    return { factUids: result.createdFacts ?? [] };
  }

  /**
   * Classify an individual as `newKindUid` instead of `fromKindUid`.
   *
   * @throws MethodInvokeError (422) when it isn't classified as `fromKindUid`,
   *   or the change would leave it unclassified
   */
  async reclassify(individualUid: Uid, fromKindUid: Uid, newKindUid: Uid): Promise<WriteResult> {
    const result = await this.invokeWrite(individualUid, 'reclassify', { fromKindUid, newKindUid }, [
      fromKindUid,
      newKindUid,
    ]);
    return { factUids: result.createdFacts ?? [] };
  }

  /**
   * Make `toUid` a supertype of a kind in place of `fromUid`.
   *
   * @param definition - The new specialization's definition, if it changes
   * @throws MethodInvokeError (422) when `fromUid` isn't its supertype, or
   *   the change would leave it without one
   */
  async changeSupertype(kindUid: Uid, fromUid: Uid, toUid: Uid, definition?: string): Promise<WriteResult> {
    const params: Record<string, unknown> = { fromUid, toUid };
    if (definition != null) params.definition = definition;
    const result = await this.invokeWrite(kindUid, 'changeSupertype', params, [fromUid, toUid]);
    return { factUids: result.createdFacts ?? [] };
  }

  /**
   * A kind's direct subtypes (`* > 1146 > kind`).
   */
  async getSubtypes(kindUid: Uid): Promise<EntityData[]> {
    const response = await this.portal.invokeMethod(this.userToken, kindUid, 'getSubtypes', {});
    return extractResolvedEntities(response);
  }
}
