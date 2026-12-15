/**
 * Roles Domain Operations
 *
 * Provides domain-specific methods for Role operations.
 * Roles are participation types in relationships (quintessential type 160170).
 *
 * Kind discovery, kind creation and the kinds that can play a role (#202);
 * other role operations (e.g., role bindings) land per-consumer-need. New
 * SDK runtime methods go on the backend SDK only, until a client-side view
 * needs a browser wrapper (docs/design-notes.md, "Backend first").
 */

import {
  CreateKindInput,
  EntityData,
  GetPossiblePlayersOptions,
  MethodInvokeError,
  QuintessentialTypes,
  ResolvedEntity,
  RolePlayer,
  CAN_PLAY_A_ROLE_AS_A,
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { SearchKindsOptions } from '../shared/search-kinds-options';
import { mapResolvedToEntityData } from '../../utils/resolved-mapper';
import type { Uid } from '@corpus-relica/sdk-protocol';

/** A hydrated kind (`{ uid, quintType, model }`) as a player found through `roleUid`. */
function playerOf(entity: ResolvedEntity, roleUid: Uid): RolePlayer {
  const name = entity.model?.name;
  return {
    uid: entity.uid,
    name: typeof name === 'string' ? name : (name?.value ?? ''),
    category: entity.quintType,
    roleUid,
  };
}

/**
 * Role domain operation class
 *
 * Handles operations on Roles (quintessential type 160170):
 * participation types in relationships.
 */
export class RoleOperations extends DomainOperations {
  /**
   * Get all subtypes (kinds) of ROLE.
   *
   * @example
   * const kinds = await sdk.roles.getKinds();
   * // [{ lh_object_uid: '300001', lh_object_name: 'operator', ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.ROLE
    );
    return response.data?.subtypes || [];
  }

  /**
   * Search role kinds by name.
   *
   * GEL query: `?1 > IS_SPECIALIZATION_OF > ROLE` with text filter.
   *
   * @param term - substring to match against `lh_object_name`
   * @param options - optional `{ mode: 'contains' | 'prefix' | 'fuzzy' }`
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.ROLE}`;
    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term,
            mode: options?.mode || 'contains',
          },
        },
      }
    );
    const facts = response.data?.facts || [];
    if (!response.success || !Array.isArray(facts)) return [];
    return facts;
  }

  /**
   * Create a new role kind: `new > 1146 > supertype`, through `createKind`
   * on ROLE (160170).
   *
   * @param data.name - Name of the new kind (required, non-empty)
   * @param data.supertypeUid - The kind to put it under: role itself or a
   *   kind under it. Defaults to role (160170).
   * @param data.description - Optional discriminator clause ("that …")
   * @returns The created kind, read back through the resolution layer
   * @throws Error if the name is empty, or the supertype isn't a kind of
   *   role (refused before anything is written)
   *
   * @example
   * const homeOffice = await sdk.roles.createKind({ name: 'home office', supertypeUid: PLACE }); // place, '551215'
   */
  async createKind(data: CreateKindInput): Promise<EntityData> {
    return this.createKindIn({ uid: QuintessentialTypes.ROLE, name: 'role' }, data);
  }

  /**
   * The kinds that can play a role (a 5343 grant, read by its phrase), each once, as
   * `{ uid, name, category, roleUid }`.
   *
   * Without options it answers the platform's `getPossiblePlayers`: the
   * players of the role and of its subtype roles. With
   * `includeSupertypeRoles` it then adds the players declared on each role
   * above it, nearest first, up to role 160170 (5343 grants of exactly
   * that role, either way round;
   * not the ancestors' other subtypes, which would answer nearly every
   * kind). Place answers geographical area, then material through
   * reference location; `roleUid` says which role each came through.
   * Kinds above every category (individual object, anything) are left
   * out, as the platform method leaves them out.
   *
   * @throws MethodInvokeError when `roleUid` isn't a role
   *
   * @example
   * const players = await sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true });
   * // [{ uid: '700073', name: 'geographical area', category: 'physicalObject', roleUid: '551215' },
   * //  { uid: '160177', name: 'material', category: 'physicalObject', roleUid: '5137' }, …]
   */
  async getPossiblePlayers(roleUid: Uid, options: GetPossiblePlayersOptions = {}): Promise<RolePlayer[]> {
    const token = this.userToken;
    const players: RolePlayer[] = [];
    const add = (entity: ResolvedEntity, throughRole: Uid) => {
      if (!players.some((p) => p.uid === entity.uid)) players.push(playerOf(entity, throughRole));
    };

    const own = await this.portal.invokeMethod(token, roleUid, 'getPossiblePlayers', {});
    const listed = own.returnMap?.players;
    for (const entity of (Array.isArray(listed) ? listed : listed ? [listed] : []) as ResolvedEntity[]) {
      if (entity && typeof entity === 'object' && 'model' in entity) add(entity, roleUid);
    }
    if (!options.includeSupertypeRoles) return players;

    const role = (await this.portal.invokeMethod(token, roleUid, 'getEntity', {})).entities?.[0];
    const taxonomy: Uid[] = Array.isArray(role?.model?._taxonomy) ? role!.model._taxonomy : [];
    const top = taxonomy.indexOf(QuintessentialTypes.ROLE);
    if (top < 0) {
      throw new Error(`${roleUid} is not a role`);
    }
    for (const ancestor of taxonomy.slice(taxonomy.indexOf(roleUid) + 1, top + 1)) {
      // A grant of exactly this role, either way round: Relica's player
      // first, the library's role first (systema-relica-public#16).
      const grants = [];
      for (const query of [`? > ${CAN_PLAY_A_ROLE_AS_A} > =${ancestor}`, `=${ancestor} > ${CAN_PLAY_A_ROLE_AS_A} > ?`]) {
        const response = await this.portal.queryExecute(token, query, { page: 1, pageSize: 500 });
        if (!response.success) {
          throw new Error(`getPossiblePlayers(${roleUid}): ${response.error}`);
        }
        grants.push(...(response.data?.facts ?? []));
      }
      for (const fact of grants) {
        const uid = playerOfGrant(fact, ancestor);
        if (!uid || players.some((p) => p.uid === uid)) continue;
        const player = await this.categorizedKind(uid);
        if (player) add(player, ancestor);
      }
    }
    return players;
  }

  /**
   * A kind hydrated with its category, or `undefined` for a kind above every
   * category (individual object 730067 answers no entity, anything 730000 a
   * 422). The platform's `getPossiblePlayers` leaves those out too.
   */
  private async categorizedKind(uid: Uid): Promise<ResolvedEntity | undefined> {
    try {
      return (await this.portal.invokeMethod(this.userToken, uid, 'getEntity', {})).entities?.[0];
    } catch (error) {
      if (error instanceof MethodInvokeError && error.statusCode === 422) return undefined;
      throw error;
    }
  }
}

/**
 * The player of a 5343 grant (or a subtype) of `role`, read by the fact's
 * phrase: the library stores grants role first ("is by definition a role
 * of a"), Relica player first. Undefined when `role` isn't the fact's role.
 */
export function playerOfGrant(
  fact: { lh_object_uid: Uid; rh_object_uid: Uid; rel_type_name?: string },
  role: Uid
): Uid | undefined {
  const roleFirst = /\brole of\b/i.test(fact.rel_type_name ?? '');
  const [roleSide, playerSide] = roleFirst
    ? [fact.lh_object_uid, fact.rh_object_uid]
    : [fact.rh_object_uid, fact.lh_object_uid];
  return roleSide === role ? playerSide : undefined;
}
