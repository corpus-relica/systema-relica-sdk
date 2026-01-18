/**
 * Physical Object Connection Operations
 *
 * Handles connection operations between physical objects using relation UID 1487.
 * All relations are directional in expression (lh_object → rh_object), but
 * IS_CONNECTED_TO expresses bidirectional connectivity conceptually.
 */

import { EntityData, EntitySpec } from '@corpus-relica/sdk-protocol';
import { RelicaBackendSDK } from '../../core/backend-sdk';
import { PortalAPIClient } from '../../core/backend-sdk';

/** Relation UID for "is connected with" */
const IS_CONNECTED_TO = 1487;

/**
 * Connection operations context
 * Provides the SDK and Portal client needed for operations
 */
export interface ConnectionOperationsContext {
  sdk: RelicaBackendSDK;
  portal: PortalAPIClient;
  userToken: string;
}

/**
 * Connect two physical objects
 *
 * Creates a connection between two physical entities using relation UID 1487.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param aUid - UID of the first entity
 * @param bUid - UID of the second entity
 * @returns Promise that resolves when connection is created
 *
 * @example
 * await connect(ctx, 10001, 10002);
 */
export async function connect(
  ctx: ConnectionOperationsContext,
  aUid: number,
  bUid: number
): Promise<void> {
  await ctx.sdk.relateEntities(aUid, IS_CONNECTED_TO, bUid);
}

/**
 * Disconnect two physical objects
 *
 * Removes the connection between two physical entities.
 * Uses relation UID 1487 ("is connected with").
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param aUid - UID of the first entity
 * @param bUid - UID of the second entity
 * @returns Promise that resolves when connection is removed
 *
 * @example
 * await disconnect(ctx, 10001, 10002);
 */
export async function disconnect(
  ctx: ConnectionOperationsContext,
  aUid: number,
  bUid: number
): Promise<void> {
  await ctx.portal.unrelate(ctx.userToken, aUid, IS_CONNECTED_TO, bUid);
}

/**
 * Check if two physical objects are connected
 *
 * Verifies whether a direct connection exists between two entities
 * using relation UID 1487.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param aUid - UID of the first entity
 * @param bUid - UID of the second entity
 * @returns True if entities are connected, false otherwise
 *
 * @example
 * const connected = await areConnected(ctx, 10001, 10002);
 * if (connected) {
 *   console.log('Entities are connected');
 * }
 */
export async function areConnected(
  ctx: ConnectionOperationsContext,
  aUid: number,
  bUid: number
): Promise<boolean> {
  const entityA = await ctx.sdk.get(aUid, {
    connections: { _via: IS_CONNECTED_TO, _array: true },
  });

  const connections = (entityA.connections || []) as Array<{ _uid: number }>;
  return connections.some((conn) => conn._uid === bUid);
}

/**
 * Build recursive spec for connection depth traversal
 */
function buildConnectionSpec(depth: number): any {
  const connSpec: any = {
    _via: IS_CONNECTED_TO,
    _array: true,
    _uid: { _field: '_uid' },
    name: { _field: 'name' },
    _taxonomy: { _field: '_taxonomy' },
  };

  if (depth > 1) {
    connSpec.connections = buildConnectionSpec(depth - 1);
  }

  return connSpec;
}

/**
 * Flatten nested connections and remove duplicates (circular detection)
 */
function flattenConnections(
  conns: EntityData[],
  rootUid: number,
  depth: number,
  currentDepth: number,
  visited: Set<number>
): EntityData[] {
  const result: EntityData[] = [];
  for (const conn of conns) {
    const connUid = conn._uid as number;
    if (!visited.has(connUid)) {
      visited.add(connUid);
      result.push(conn);

      if (conn.connections && currentDepth < depth) {
        result.push(
          ...flattenConnections(
            conn.connections as EntityData[],
            rootUid,
            depth,
            currentDepth + 1,
            visited
          )
        );
      }
    }
  }
  return result;
}

/**
 * Get all connections for a physical object
 *
 * Retrieves connected entities with support for depth traversal and kind filtering.
 * Default depth is 1 (direct connections only). Automatically detects and prevents
 * circular connection loops when depth > 1.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param uid - UID of the entity
 * @param options - Optional configuration
 * @param options.depth - Traversal depth (default: 1, direct connections only)
 * @param options.kindUid - Filter results by kind UID
 * @returns Array of connected entities
 *
 * @example
 * // Get direct connections
 * const connections = await getConnections(ctx, 10001);
 *
 * // Get connections 2 levels deep
 * const deepConnections = await getConnections(ctx, 10001, { depth: 2 });
 *
 * // Filter by kind
 * const pumps = await getConnections(ctx, 10001, { kindUid: 100001 });
 */
export async function getConnections(
  ctx: ConnectionOperationsContext,
  uid: number,
  options?: {
    depth?: number;
    kindUid?: number;
  }
): Promise<EntityData[]> {
  const depth = options?.depth ?? 1;
  const kindUid = options?.kindUid;

  const spec: EntitySpec = {
    _uid: { _field: '_uid' },
    name: { _field: 'name' },
    _taxonomy: { _field: '_taxonomy' },
    connections: buildConnectionSpec(depth),
  };

  const entity = await ctx.sdk.get(uid, spec);
  let connections = (entity.connections || []) as EntityData[];

  // Filter by kind if specified
  if (kindUid) {
    connections = connections.filter((conn) =>
      (conn._taxonomy as number[])?.includes(kindUid)
    );
  }

  // Flatten nested connections and remove duplicates (circular detection)
  const visited = new Set<number>([uid]);
  return flattenConnections(connections, uid, depth, 1, visited);
}

/**
 * Get mutual connections between two entities
 *
 * Finds all entities that are connected to both input entities.
 * Only searches direct connections (depth 1).
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param aUid - UID of the first entity
 * @param bUid - UID of the second entity
 * @returns Array of entities connected to both A and B
 *
 * @example
 * // Find entities connected to both A and B
 * const mutual = await getMutualConnections(ctx, 10001, 10002);
 * console.log(`${mutual.length} mutual connections found`);
 */
export async function getMutualConnections(
  ctx: ConnectionOperationsContext,
  aUid: number,
  bUid: number
): Promise<EntityData[]> {
  // Get connections for both entities
  const [connectionsA, connectionsB] = await Promise.all([
    getConnections(ctx, aUid, { depth: 1 }),
    getConnections(ctx, bUid, { depth: 1 }),
  ]);

  // Find UIDs present in both lists
  const uidsA = new Set(connectionsA.map((c) => c._uid));
  const mutualConnections = connectionsB.filter((connB) =>
    uidsA.has(connB._uid as number)
  );

  return mutualConnections;
}
