/**
 * Shared Protocol Types
 *
 * These types define the contract between backend and frontend SDKs.
 */

/**
 * Raw entity data from Portal Pull API
 */
export interface EntityData {
  _uid: number;
  _taxonomy: number[];
  name?: FactValue<string>;
  [key: string]: any; // Pull spec fields
}

/**
 * Fact value wrapper from Pull API V2
 */
export interface FactValue<T = any> {
  _factUid?: number;
  value: T;
}

/**
 * Pull specification for entity queries
 */
export interface EntitySpec {
  _type?: number[]; // Classification filter (e.g., [1225, 1000000143])
  [key: string]: SpecField | SpecRelation | number[] | undefined;
}

export interface SpecField {
  _field: string;
  _type?: number[]; // Classification filter for nested fields
}

export interface SpecRelation {
  _via: number;
  _type?: number[]; // Classification filter for relations
  _array?: boolean;
  [key: string]: any;
}

/**
 * Entity query for fetching by kind
 */
export interface EntityQuery {
  kindUid: number;
  spec?: EntitySpec | string; // Allow string for spec name resolution
  filters?: Record<string, any>;
  limit?: number;
  offset?: number;
}

/**
 * Protocol message wrapper
 */
export interface ProtocolMessage {
  version: string;
  type: 'command' | 'event' | 'query' | 'response';
  payload: any;
  id?: string; // For request/response correlation
}

/**
 * Protocol version constant
 */
export const PROTOCOL_VERSION = '1.0.0';
