/**
 * Roles (#202)
 */

import type { QuintessentialTypeName } from './methods';
import type { Uid } from './uid';

/** A kind that can play a role (`kind > 5343 > role`, or the library's `role > 5343 > kind`). */
export interface RolePlayer {
  uid: Uid;
  name: string;
  /** The player kind's quintessential category, e.g. 'physicalObject'. */
  category: QuintessentialTypeName;
  /**
   * The role it was found through: the asked role for the players of it and
   * its subtype roles, or the role above it that declares this player.
   */
  roleUid: Uid;
}

export interface GetPossiblePlayersOptions {
  /**
   * Also answer the players declared on each role above it, up to role
   * 160170, after its own. Kinds above every category (individual object,
   * anything) are left out. Defaults to false.
   */
  includeSupertypeRoles?: boolean;
}
