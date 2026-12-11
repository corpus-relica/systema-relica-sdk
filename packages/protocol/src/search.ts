import type { Uid } from './uid';
/**
 * Search Types (#185 §4)
 *
 * SDK-side mirror of websocket-contracts' hybrid search contract
 * (systema-relica#959, #965), without Zod.
 */

/**
 * Restricts a search to a kind (systema-relica#1104):
 * - `constraint`: the kind itself and its subtypes;
 * - `individuals-of`: the individuals classified under the kind or any of
 *   its subtypes.
 *
 * `exclude` leaves out other kinds with their subtypes; `withoutValues`
 * leaves values out of a `constraint` list.
 */
export interface SearchFilter {
  type: 'constraint' | 'individuals-of';
  uid: Uid;
  exclude?: Uid[];
  withoutValues?: boolean;
}

export interface SearchOptions {
  filter?: SearchFilter;
  /**
   * Search the values of this kind and its subtypes. Values are left out
   * otherwise. With a `filter` too, both apply.
   */
  valuesOf?: Uid;
  /**
   * Match only names stored in this collection, one of the caller's (another
   * is refused). Definitions and parents still come from all of them.
   */
  collectionUid?: Uid;
  /** How many hits, 1–100 (20 by default). */
  limit?: number;
  /** `false`: names only, no meaning matches. Meaning matches are on by default. */
  vectors?: boolean;
}

/** A parent of a found thing: the other side of one of its defining facts. */
export interface SearchHitParent {
  uid: Uid;
  name: string;
  /** The defining relation: 1146 (supertype), 1225 (kind), 1726 (value's kind). */
  via: Uid;
}

/**
 * One thing found, one hit per thing. `matchedName` is the name that matched
 * and `matchedVia` the relation type of the fact carrying it (1146/1225/1726:
 * its own name; 1981: a synonym; 5523: a symbol …). `score` only orders the
 * hits of one answer; never compare it across answers. `sources` says which
 * side found it: `trgm` the name's similarity, `vector` the meaning's.
 */
export interface SearchHit {
  uid: Uid;
  name: string;
  matchedName: string;
  matchedVia: Uid;
  nature: string;
  category: string;
  /** The defining fact's partial definition, "" when it has none. */
  definition: string;
  parents: SearchHitParent[];
  score: number;
  sources: { trgm?: number; vector?: number };
}

/**
 * Hits best first: names first, then meaning matches. `retrieval.vectors`
 * says whether meaning matches were part of it: `used`, `skipped` (not
 * asked for, a term too short, or the names filled the answer) or
 * `unavailable` (meaning search couldn't run, so names only).
 */
export interface SearchResult {
  hits: SearchHit[];
  retrieval: { vectors: 'used' | 'skipped' | 'unavailable' };
}
