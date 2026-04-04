/**
 * Physical Objects Domain Operations
 *
 * Provides domain-specific methods for Physical Object operations.
 * Physical objects are individual things with location in time and space.
 */

import {
  EntityData,
  EntitySpec,
  QuintessentialTypes,
  RelationDirection,
  IS_SPECIALIZATION_OF,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import { PHYSICAL_OBJECT_SPEC } from '../../specs/physical-object-spec';
import { TABLE_SPEC } from '../../specs/table-spec';

// Import connection operations
import {
  areConnected as areConnectedFn,
  getConnections as getConnectionsFn,
  getMutualConnections as getMutualConnectionsFn,
  ConnectionOperationsContext,
} from './connections';

// Import composition operations
import {
  isPartOf as isPartOfFn,
  getParts as getPartsFn,
  getWholes as getWholesFn,
  CompositionOperationsContext,
} from './composition';

// Import containment operations
import {
  contains as containsFn,
  getContents as getContentsFn,
  getContainers as getContainersFn,
  ContainmentOperationsContext,
} from './containment';

// Import location operations
import {
  unlocate as unlocateFn,
  isLocatedIn as isLocatedInFn,
  getLocation as getLocationFn,
  getLocatedIn as getLocatedInFn,
  LocationOperationsContext,
} from './location';

// Import aspect operations
import {
  addAspect as addAspectFn,
  getAspects as getAspectsFn,
  hasAspect as hasAspectFn,
  getAspectsStructured as getAspectsStructuredFn,
  AspectOperationsContext,
  StructuredAspect,
} from './aspects';

/**
 * Default spec for physical object queries
 * Includes name, description, position, and dimensions
 */
export const PHYSICAL_OBJECT_DEFAULT_SPEC = PHYSICAL_OBJECT_SPEC;

/**
 * Search mode for kind queries
 */
export type SearchMode = 'contains' | 'prefix' | 'fuzzy';

/**
 * Search options for searchKinds
 */
export interface SearchKindsOptions {
  mode?: SearchMode;
}

/**
 * Physical Object domain operation class
 *
 * Handles operations on Physical Objects (quintessential type 730044):
 * tangible entities that can be located in space and time.
 */
export class PhysicalObjectOperations extends DomainOperations {
  /**
   * Get operation context for delegating to standalone functions
   */
  private get operationContext(): ConnectionOperationsContext & CompositionOperationsContext & ContainmentOperationsContext & LocationOperationsContext & AspectOperationsContext {
    return {
      sdk: this.sdk,
      portal: this.portal,
    };
  }

  /**
   * Get a table entity with full dimensional data
   *
   * Convenience method using TABLE_SPEC for fetching table entities
   * with position and dimensions (width, depth, height).
   *
   * @param uid - UID of the table entity
   * @returns Table entity with position and dimensional aspects
   * @throws Error if table not found
   *
   * @example
   * const table = await sdk.physicalObjects.getTable(12345);
   * console.log(table.width); // { value: 120, uom: "cm" }
   */
  async getTable(uid: number): Promise<EntityData> {
    const response = await this.portal.modelPull(
      this.userToken,
      uid,
      TABLE_SPEC
    );

    const result = response.data?.result;

    if (!result) {
      throw new Error('Table not found');
    }

    return result;
  }

  /**
   * Get a physical object with optional custom spec
   *
   * Generic method for fetching physical object instances.
   * Uses PHYSICAL_OBJECT_DEFAULT_SPEC if no spec provided.
   *
   * @param uid - UID of the physical object
   * @param spec - Optional entity spec (defaults to PHYSICAL_OBJECT_DEFAULT_SPEC)
   * @returns Physical object entity data
   * @throws Error if physical object not found or not a Physical Object instance
   *
   * @example
   * // With default spec
   * const obj = await sdk.physicalObjects.getPhysicalObject(12345);
   *
   * // With custom spec
   * const obj = await sdk.physicalObjects.getPhysicalObject(12345, customSpec);
   */
  async getPhysicalObject(uid: number, spec?: EntitySpec): Promise<EntityData> {
    const response = await this.portal.modelPull(
      this.userToken,
      uid,
      spec || PHYSICAL_OBJECT_DEFAULT_SPEC
    );

    const result = response.data?.result;

    if (!result) {
      throw new Error('Physical Object instance not found');
    }

    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.PHYSICAL_OBJECT)) {
      throw new Error('Entity is not a Physical Object instance');
    }

    return result;
  }

  /**
   * Get a single Physical Object instance by UID (alias for getPhysicalObject)
   *
   * Fetches a physical object instance with position and dimensional aspects.
   * This method is provided for backward compatibility with the old API.
   *
   * @param uid - UID of the physical object instance to fetch
   * @returns Physical Object instance with full data (position, dimensions)
   * @throws Error if instance not found or not a Physical Object
   *
   * @example
   * const pump = await sdk.physicalObjectOps.get(12345);
   * console.log(pump.name); // { value: "Pump #1" }
   */
  async get(uid: number): Promise<EntityData> {
    return this.getPhysicalObject(uid);
  }

  /**
   * Get all Physical Object kinds (subtypes of PHYSICAL_OBJECT)
   *
   * Queries all entities that are specializations of PHYSICAL_OBJECT kind.
   *
   * @returns Array of Physical Object kind entities
   *
   * @example
   * const kinds = await sdk.physicalObjects.getKinds();
   * console.log(kinds); // [{ uid: 123, name: "Pump", ... }, ...]
   */
  async getKinds(): Promise<any[]> {
    const response = await this.portal.subtypes(
      this.userToken,
      QuintessentialTypes.PHYSICAL_OBJECT
    );

    // Portal returns { data: { success: boolean, subtypes: [...] } }
    return response.data?.subtypes || [];
  }

  /**
   * Search physical object kinds by name
   *
   * Uses GEL query with text filtering to find physical object kinds matching the search term.
   * Complements getKinds() by enabling efficient typeahead/autocomplete without
   * loading the full kind list.
   *
   * @param term - Search term to match against kind names
   * @param options - Optional search options (mode: 'contains' | 'prefix' | 'fuzzy')
   * @returns Array of matching physical object kinds
   *
   * @example
   * ```typescript
   * // Default contains search
   * const results = await sdk.physicalObjectOps.searchKinds('pump');
   * // [{ lh_object_uid: 123, lh_object_name: 'centrifugal pump', ... }]
   *
   * // Prefix search
   * const prefixResults = await sdk.physicalObjectOps.searchKinds('cent', { mode: 'prefix' });
   * ```
   */
  async searchKinds(term: string, options?: SearchKindsOptions): Promise<any[]> {
    // GEL query: "? > IS_SPECIALIZATION_OF > PHYSICAL_OBJECT"
    // This finds all specializations of PHYSICAL_OBJECT
    const query = `?1 > ${IS_SPECIALIZATION_OF} > ${QuintessentialTypes.PHYSICAL_OBJECT}`;

    const response = await this.portal.queryExecute(
      this.userToken,
      query,
      {
        page: 1,
        pageSize: 5000,
        filterOptions: {
          search: {
            field: 'lh_object_name',
            term: term,
            mode: options?.mode || 'contains',
          },
        },
      }
    );

    // Portal response structure: { success, data: { success, data: { facts } } }
    // or { success, data: { success, facts } } depending on endpoint
    const facts = response.data?.data?.facts || response.data?.facts || [];

    if (!response.success || !Array.isArray(facts)) {
      return [];
    }

    return facts;
  }

  /**
   * Get a single Physical Object kind by UID
   *
   * Fetches a specific kind and validates it's a Physical Object subtype.
   *
   * @param kindUid - UID of the kind to fetch
   * @returns Physical Object kind entity
   * @throws Error if kind not found or not a Physical Object subtype
   *
   * @example
   * const pumpKind = await sdk.physicalObjects.getKind(123);
   * console.log(pumpKind.name); // "Pump"
   */
  async getKind(kindUid: number): Promise<EntityData> {
    // Basic spec for fetching kind data
    const spec = {
      name: { _field: 'lh_object_name' },
    };

    const response = await this.portal.modelPull(
      this.userToken,
      kindUid,
      spec
    );
    const result = response.data?.result;

    if (!result) {
      throw new Error('Physical Object kind not found');
    }

    if (!result._taxonomy || !result._taxonomy.includes(QuintessentialTypes.PHYSICAL_OBJECT)) {
      throw new Error('Entity is not a Physical Object kind');
    }

    return result;
  }

  /**
   * Create a new Physical Object kind (specialization)
   *
   * Creates a new kind as a subtype of PHYSICAL_OBJECT using the specializeKind primitive.
   * Uses a single atomic fact submission instead of scaffold + relate.
   *
   * @param data - Kind creation data
   * @param data.name - Name of the new kind
   * @param data.description - Optional description (stored as partial_definition)
   * @returns Created Physical Object kind entity with full data
   *
   * @example
   * const newKind = await sdk.physicalObjects.createKind({
   *   name: "Centrifugal Pump",
   *   description: "A pump using centrifugal force"
   * });
   * console.log(newKind._uid); // 456
   */
  async createKind(data: { name: string; description?: string }): Promise<EntityData> {
    // Validate required fields
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      supertypeUid: QuintessentialTypes.PHYSICAL_OBJECT,
    };
    if (data.description) params.description = data.description;
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      QuintessentialTypes.PHYSICAL_OBJECT,
      'createKind',
      params
    );

    const newKindUid = response.data?.entityUid;
    if (!newKindUid) {
      throw new Error('Failed to create kind — no entityUid in response');
    }

    // Invalidate cache for the supertype (its subtypes list changed)
    await this.sdk.invalidateCache(QuintessentialTypes.PHYSICAL_OBJECT);

    // Pull back full entity data with basic spec
    const spec = {
      name: { _field: 'lh_object_name' },
    };

    const result = await this.portal.modelPull(
      this.userToken,
      newKindUid,
      spec
    );

    if (!result || !result.data?.result) {
      throw new Error('Failed to retrieve created kind');
    }

    return result.data.result;
  }

  /**
   * Get all Physical Object instances classified by a specific kind
   *
   * Queries all instances of a given Physical Object kind with optional pagination.
   *
   * @param kindUid - UID of the Physical Object kind
   * @param options - Optional pagination parameters
   * @param options.limit - Maximum number of results to return
   * @param options.offset - Number of results to skip (for pagination)
   * @returns Array of Physical Object instances
   *
   * @example
   * // Get all pumps
   * const pumps = await sdk.physicalObjects.getByKind(PUMP_KIND_UID);
   *
   * // With pagination
   * const firstPage = await sdk.physicalObjects.getByKind(PUMP_KIND_UID, { limit: 10 });
   * const secondPage = await sdk.physicalObjects.getByKind(PUMP_KIND_UID, { limit: 10, offset: 10 });
   */
  async getByKind(
    kindUid: number,
    options?: { limit?: number; offset?: number }
  ): Promise<EntityData[]> {
    return this.sdk.getByKind({
      kindUid,
      spec: PHYSICAL_OBJECT_DEFAULT_SPEC,
      limit: options?.limit,
      offset: options?.offset,
    });
  }

  /**
   * Create a new Physical Object instance
   *
   * Creates a new physical object instance classified by the specified kind.
   * Uses the instantiateKind primitive with classification relation 1225.
   *
   * @param data - Instance creation data
   * @param data.kindUid - UID of the Physical Object kind to instantiate
   * @param data.name - Name of the new instance
   * @param data.description - Optional description
   * @returns Created Physical Object instance with full data
   *
   * @example
   * const newPump = await sdk.physicalObjects.create({
   *   kindUid: PUMP_KIND_UID,
   *   name: "Pump #5",
   *   description: "Centrifugal pump for coolant system"
   * });
   * console.log(newPump._uid); // 67890
   */
  async create(data: {
    kindUid: number;
    name: string;
    description?: string;
  }): Promise<EntityData> {
    // Validate required fields
    if (!data.name || data.name.trim() === '') {
      throw new Error('Name is required');
    }

    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = {
      name: data.name,
      kindUid: data.kindUid,
    };
    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(
      token,
      data.kindUid,
      'create',
      params
    );

    const newInstanceUid = response.data?.entityUid;
    if (!newInstanceUid) {
      throw new Error('Failed to create instance — no entityUid in response');
    }

    // Invalidate cache for the kind (its instances list changed)
    await this.sdk.invalidateCache(data.kindUid);

    // Pull back full entity data with PHYSICAL_OBJECT_DEFAULT_SPEC
    const result = await this.portal.modelPull(
      this.userToken,
      newInstanceUid,
      PHYSICAL_OBJECT_DEFAULT_SPEC
    );

    if (!result || !result.data?.result) {
      throw new Error('Failed to retrieve created instance');
    }

    return result.data.result;
  }

  /**
   * Connect two physical objects
   *
   * Creates a connection between two physical entities using relation UID 1487.
   *
   * @param aUid - UID of the first entity
   * @param bUid - UID of the second entity
   * @returns Promise that resolves when connection is created
   *
   * @example
   * await sdk.physicalObjects.connect(10001, 10002);
   */
  async connect(aUid: number, bUid: number): Promise<void> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { targetUid: bUid };

    if (collectionUid != null) params.collectionUid = collectionUid;

    await this.portal.invokeMethod(token, aUid, 'connect', params);

    // Invalidate cache for both entities since their relations changed
    await this.sdk.invalidateCache(aUid);
    await this.sdk.invalidateCache(bUid);
  }

  /**
   * Disconnect two physical objects by deprecating the connection fact
   *
   * Removes the connection between two physical entities by fact UID.
   * The factUid is available from Pull results (e.g., `entity.getConnections()[0]._factUid`).
   *
   * @param factUid - UID of the connection fact to deprecate
   * @returns Promise that resolves when connection is removed
   *
   * @example
   * const connections = entity.getConnections();
   * await sdk.physicalObjects.disconnect(connections[0]._factUid);
   */
  async disconnect(factUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.PHYSICAL_OBJECT, 'disconnect', { factUid });

    // Clear all cache — fact-based removal doesn't know which entities were affected
    await this.sdk.clearCache();
  }

  /**
   * Check if two physical objects are connected
   *
   * Verifies whether a direct connection exists between two entities
   * using relation UID 1487.
   *
   * @param aUid - UID of the first entity
   * @param bUid - UID of the second entity
   * @returns True if entities are connected, false otherwise
   *
   * @example
   * const connected = await sdk.physicalObjects.areConnected(10001, 10002);
   * if (connected) {
   *   console.log('Entities are connected');
   * }
   */
  async areConnected(aUid: number, bUid: number): Promise<boolean> {
    return areConnectedFn(this.operationContext, aUid, bUid);
  }

  /**
   * Get all connections for a physical object
   *
   * Retrieves connected entities with support for directional traversal,
   * depth traversal, and kind filtering. Default depth is 1 (direct connections only).
   * Automatically detects and prevents circular connection loops when depth > 1.
   *
   * @param uid - UID of the entity
   * @param options - Optional configuration
   * @param options.direction - Direction of relation traversal (default: 'outbound')
   *   - 'outbound': Follow relations from entity (uses 'connections' field)
   *   - 'inbound': Follow relations to entity (uses 'connected' field with reverse)
   *   - 'both': Combine outbound and inbound relations (merged and deduplicated)
   * @param options.depth - Traversal depth (default: 1, direct connections only)
   * @param options.kindUid - Filter results by kind UID
   * @returns Array of connected entities
   *
   * @example
   * // Get direct outbound connections (default)
   * const connections = await sdk.physicalObjects.getConnections(10001);
   *
   * // Get inbound connections (entities connecting TO this entity)
   * const inbound = await sdk.physicalObjects.getConnections(10001, { direction: 'inbound' });
   *
   * // Get all connections (both directions)
   * const allConnections = await sdk.physicalObjects.getConnections(10001, { direction: 'both' });
   *
   * // Get connections 2 levels deep
   * const deepConnections = await sdk.physicalObjects.getConnections(10001, { depth: 2 });
   *
   * // Filter by kind
   * const pumps = await sdk.physicalObjects.getConnections(10001, { kindUid: 100001 });
   */
  async getConnections(
    uid: number,
    options?: {
      direction?: RelationDirection;
      depth?: number;
      kindUid?: number;
    }
  ): Promise<EntityData[]> {
    return getConnectionsFn(this.operationContext, uid, options);
  }

  /**
   * Get mutual connections between two entities
   *
   * Finds all entities that are connected to both input entities.
   * Only searches direct connections (depth 1).
   *
   * @param aUid - UID of the first entity
   * @param bUid - UID of the second entity
   * @returns Array of entities connected to both A and B
   *
   * @example
   * // Find entities connected to both A and B
   * const mutual = await sdk.physicalObjects.getMutualConnections(10001, 10002);
   * console.log(`${mutual.length} mutual connections found`);
   */
  async getMutualConnections(
    aUid: number,
    bUid: number
  ): Promise<EntityData[]> {
    return getMutualConnectionsFn(this.operationContext, aUid, bUid);
  }

  // ============================================================
  // Composition Operations (Part-Whole Relationships)
  // Uses IS_PART_OF relation (1190) - directional: part → whole
  // ============================================================

  /**
   * Make one entity a part of another (part → whole)
   *
   * Creates a directional IS_PART_OF relationship where the first entity
   * becomes a component/part of the second entity (the whole).
   *
   * @param partUid - UID of the part entity
   * @param wholeUid - UID of the whole/container entity
   * @returns Object containing the created fact UID
   *
   * @example
   * // Make screw part of wheel
   * const result = await sdk.physicalObjects.makePartOf(screwUid, wheelUid);
   * console.log(result.factUid); // UID of the created fact
   */
  async makePartOf(
    partUid: number,
    wholeUid: number
  ): Promise<{ factUid: number }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { wholeUid };

    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, partUid, 'makePartOf', params);

    // Invalidate cache for both entities since their relations changed
    await this.sdk.invalidateCache(partUid);
    await this.sdk.invalidateCache(wholeUid);

    return {
      factUid: response.data?.createdFacts?.[0] ?? 0,
    };
  }

  /**
   * Add a part to a whole (convenience wrapper for makePartOf)
   *
   * Creates the same IS_PART_OF relationship as makePartOf but with
   * reversed argument order for a more intuitive API when working
   * from the whole's perspective.
   *
   * @param wholeUid - UID of the whole/container entity
   * @param partUid - UID of the part entity to add
   * @returns Object containing the created fact UID
   *
   * @example
   * // Add screw to wheel (same effect as makePartOf(screwUid, wheelUid))
   * const result = await sdk.physicalObjects.addPart(wheelUid, screwUid);
   */
  async addPart(
    wholeUid: number,
    partUid: number
  ): Promise<{ factUid: number }> {
    return this.makePartOf(partUid, wholeUid);
  }

  /**
   * Remove a part from a whole by deprecating the composition fact
   *
   * Removes the IS_PART_OF relationship by fact UID.
   * The factUid is available from Pull results (e.g., `entity.getParts()[0]._factUid`).
   *
   * @param factUid - UID of the composition fact to deprecate
   * @returns Promise that resolves when relationship is removed
   *
   * @example
   * const parts = entity.getParts();
   * await sdk.physicalObjects.removePart(parts[0]._factUid);
   */
  async removePart(factUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.PHYSICAL_OBJECT, 'removePart', { factUid });

    // Clear all cache — fact-based removal doesn't know which entities were affected
    await this.sdk.clearCache();
  }

  /**
   * Check if one entity is a part of another
   *
   * Verifies whether a direct IS_PART_OF relationship exists.
   *
   * @param partUid - UID of the potential part entity
   * @param wholeUid - UID of the potential whole entity
   * @returns Object with isPartOf boolean
   *
   * @example
   * const result = await sdk.physicalObjects.isPartOf(screwUid, wheelUid);
   * if (result.isPartOf) {
   *   console.log('Screw is part of wheel');
   * }
   */
  async isPartOf(
    partUid: number,
    wholeUid: number
  ): Promise<{ isPartOf: boolean }> {
    return isPartOfFn(this.operationContext, partUid, wholeUid);
  }

  /**
   * Get all parts of a whole entity
   *
   * Retrieves entities that are parts of the specified whole using reverse
   * relation traversal. Supports depth traversal and kind filtering.
   * Default depth is 1 (direct parts only). Automatically detects and
   * prevents circular composition loops when depth > 1.
   *
   * @param wholeUid - UID of the whole/container entity
   * @param options - Optional configuration
   * @param options.depth - Traversal depth (default: 1, direct parts only)
   * @param options.kindUid - Filter results by kind UID
   * @returns Array of part entities
   *
   * @example
   * // Get direct parts
   * const parts = await sdk.physicalObjects.getParts(wheelUid);
   *
   * // Get all parts 2 levels deep
   * const allParts = await sdk.physicalObjects.getParts(carUid, { depth: 2 });
   *
   * // Filter by kind
   * const screws = await sdk.physicalObjects.getParts(wheelUid, { kindUid: SCREW_KIND_UID });
   */
  async getParts(
    wholeUid: number,
    options?: {
      depth?: number;
      kindUid?: number;
    }
  ): Promise<EntityData[]> {
    return getPartsFn(this.operationContext, wholeUid, options);
  }

  /**
   * Get all wholes (containers) that contain a part
   *
   * Retrieves entities that the specified part belongs to using forward
   * relation traversal. Supports depth traversal for getting the full
   * containment chain. Default depth is 1 (direct containers only).
   * Automatically detects and prevents circular loops when depth > 1.
   *
   * @param partUid - UID of the part entity
   * @param options - Optional configuration
   * @param options.depth - Traversal depth (default: 1, direct wholes only)
   * @returns Array of whole/container entities
   *
   * @example
   * // Get direct containers
   * const wholes = await sdk.physicalObjects.getWholes(screwUid);
   *
   * // Get full containment chain
   * const allWholes = await sdk.physicalObjects.getWholes(screwUid, { depth: 3 });
   */
  async getWholes(
    partUid: number,
    options?: {
      depth?: number;
    }
  ): Promise<EntityData[]> {
    return getWholesFn(this.operationContext, partUid, options);
  }

  // ============================================================
  // Containment Operations (Spatial Enclosure Relationships)
  // Uses IS_CONTAINED_BY relation (4692) - directional: item → container
  // ============================================================

  /**
   * Put an item into a container (item → container)
   *
   * Creates a directional IS_CONTAINED_BY relationship where the item
   * is spatially enclosed within the container.
   *
   * @param containerUid - UID of the container entity
   * @param itemUid - UID of the item entity to place inside
   * @returns Object containing the created fact UID
   *
   * @example
   * // Put tool into drawer
   * const result = await sdk.physicalObjects.putIn(drawerUid, toolUid);
   * console.log(result.factUid); // UID of the created fact
   */
  async putIn(
    containerUid: number,
    itemUid: number
  ): Promise<{ factUid: number }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { containerUid };

    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, itemUid, 'putIn', params);

    // Invalidate cache for both entities since their relations changed
    await this.sdk.invalidateCache(itemUid);
    await this.sdk.invalidateCache(containerUid);

    return {
      factUid: response.data?.createdFacts?.[0] ?? 0,
    };
  }

  /**
   * Put an item into a container (convenience wrapper)
   *
   * Creates the same IS_CONTAINED_BY relationship as putIn but with
   * reversed argument order for a more intuitive API when working
   * from the item's perspective.
   *
   * @param itemUid - UID of the item entity
   * @param containerUid - UID of the container entity
   * @returns Object containing the created fact UID
   *
   * @example
   * // Put tool into drawer (same effect as putIn(drawerUid, toolUid))
   * const result = await sdk.physicalObjects.putInto(toolUid, drawerUid);
   */
  async putInto(
    itemUid: number,
    containerUid: number
  ): Promise<{ factUid: number }> {
    return this.putIn(containerUid, itemUid);
  }

  /**
   * Take an item out of a container by deprecating the containment fact
   *
   * Removes the IS_CONTAINED_BY relationship by fact UID.
   * The factUid is available from Pull results (e.g., `entity.getContained()[0]._factUid`).
   *
   * @param factUid - UID of the containment fact to deprecate
   * @returns Promise that resolves when relationship is removed
   *
   * @example
   * const contained = entity.getContained();
   * await sdk.physicalObjects.takeOut(contained[0]._factUid);
   */
  async takeOut(factUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.PHYSICAL_OBJECT, 'takeOut', { factUid });

    // Clear all cache — fact-based removal doesn't know which entities were affected
    await this.sdk.clearCache();
  }

  /**
   * Check if a container contains a specific item
   *
   * Verifies whether a direct IS_CONTAINED_BY relationship exists.
   *
   * @param containerUid - UID of the potential container entity
   * @param itemUid - UID of the potential contained item
   * @returns Object with contains boolean
   *
   * @example
   * const result = await sdk.physicalObjects.contains(drawerUid, toolUid);
   * if (result.contains) {
   *   console.log('Drawer contains tool');
   * }
   */
  async contains(
    containerUid: number,
    itemUid: number
  ): Promise<{ contains: boolean }> {
    return containsFn(this.operationContext, containerUid, itemUid);
  }

  /**
   * Get all contents of a container entity
   *
   * Retrieves entities that are contained within the specified container using reverse
   * relation traversal. Supports depth traversal and kind filtering.
   * Default depth is 1 (direct contents only). Automatically detects and
   * prevents circular containment loops when depth > 1.
   *
   * @param containerUid - UID of the container entity
   * @param options - Optional configuration
   * @param options.depth - Traversal depth (default: 1, direct contents only)
   * @param options.kindUid - Filter results by kind UID
   * @returns Array of contained entities
   *
   * @example
   * // Get direct contents
   * const contents = await sdk.physicalObjects.getContents(drawerUid);
   *
   * // Get all contents 2 levels deep
   * const allContents = await sdk.physicalObjects.getContents(cabinetUid, { depth: 2 });
   *
   * // Filter by kind
   * const tools = await sdk.physicalObjects.getContents(drawerUid, { kindUid: TOOL_KIND_UID });
   */
  async getContents(
    containerUid: number,
    options?: {
      depth?: number;
      kindUid?: number;
    }
  ): Promise<EntityData[]> {
    return getContentsFn(this.operationContext, containerUid, options);
  }

  /**
   * Get all containers that contain an item
   *
   * Retrieves entities that the specified item is contained within using forward
   * relation traversal. Supports depth traversal for getting the full
   * containment chain. Default depth is 1 (direct containers only).
   * Automatically detects and prevents circular loops when depth > 1.
   *
   * @param itemUid - UID of the item entity
   * @param options - Optional configuration
   * @param options.depth - Traversal depth (default: 1, direct containers only)
   * @returns Array of container entities
   *
   * @example
   * // Get direct containers
   * const containers = await sdk.physicalObjects.getContainers(toolUid);
   *
   * // Get full containment chain
   * const allContainers = await sdk.physicalObjects.getContainers(toolUid, { depth: 3 });
   */
  async getContainers(
    itemUid: number,
    options?: {
      depth?: number;
    }
  ): Promise<EntityData[]> {
    return getContainersFn(this.operationContext, itemUid, options);
  }

  // ============================================================
  // Location Operations (Spatial Location Relationships)
  // Uses IS_LOCATED_IN relation (5138) - directional: object → locator
  // ============================================================

  /**
   * Relate an object to a locator (object → locator)
   *
   * Creates a directional IS_LOCATED_IN relationship where the object
   * is located within the locator. This does not remove existing locations.
   *
   * @param objectUid - UID of the object entity
   * @param locatorUid - UID of the locator entity
   * @returns Object containing the created fact UID
   *
   * @example
   * const result = await sdk.physicalObjects.locate(deskUid, officeUid);
   * console.log(result.factUid); // UID of the created fact
   */
  async locate(
    objectUid: number,
    locatorUid: number
  ): Promise<{ factUid: number }> {
    const { token, collectionUid } = this.getMethodInvocationContext();
    const params: Record<string, unknown> = { locationUid: locatorUid };

    if (collectionUid != null) params.collectionUid = collectionUid;

    const response = await this.portal.invokeMethod(token, objectUid, 'locate', params);

    // Invalidate cache for both entities since their relations changed
    await this.sdk.invalidateCache(objectUid);
    await this.sdk.invalidateCache(locatorUid);

    return {
      factUid: response.data?.createdFacts?.[0] ?? 0,
    };
  }

  /**
   * Remove all location relations for an object
   *
   * Removes every IS_LOCATED_IN relationship for the given object.
   *
   * @param objectUid - UID of the object entity
   * @returns Promise that resolves when relationships are removed
   *
   * @example
   * await sdk.physicalObjects.unlocate(deskUid);
   */
  async unlocate(objectUid: number): Promise<void> {
    return unlocateFn(this.operationContext, objectUid);
  }

  /**
   * Check if an object is located in a specific locator
   *
   * @param objectUid - UID of the object entity
   * @param locatorUid - UID of the locator entity
   * @returns Object with located boolean and optional factUids
   *
   * @example
   * const result = await sdk.physicalObjects.isLocatedIn(deskUid, officeUid);
   * if (result.located) {
   *   console.log('Desk is located in office');
   * }
   */
  async isLocatedIn(
    objectUid: number,
    locatorUid: number
  ): Promise<{ located: boolean; factUids?: number[] }> {
    return isLocatedInFn(this.operationContext, objectUid, locatorUid);
  }

  /**
   * Get the first location for an object
   *
   * Returns the first located-in entity or null when none exist.
   *
   * @param objectUid - UID of the object entity
   * @returns Location entity or null
   *
   * @example
   * const location = await sdk.physicalObjects.getLocation(deskUid);
   * console.log(location?.name?.value);
   */
  async getLocation(objectUid: number): Promise<EntityData | null> {
    return getLocationFn(this.operationContext, objectUid);
  }

  /**
   * Get entities located in a locator
   *
   * Retrieves entities that have IS_LOCATED_IN pointing to the locator.
   * Supports optional kind filtering.
   *
   * @param locatorUid - UID of the locator entity
   * @param options - Optional configuration
   * @param options.kindUid - Filter results by kind UID
   * @returns Array of located entities
   *
   * @example
   * const contents = await sdk.physicalObjects.getLocatedIn(officeUid);
   * const desks = await sdk.physicalObjects.getLocatedIn(officeUid, { kindUid: DESK_KIND_UID });
   */
  async getLocatedIn(
    locatorUid: number,
    options?: {
      kindUid?: number;
    }
  ): Promise<EntityData[]> {
    return getLocatedInFn(this.operationContext, locatorUid, options);
  }

  // ============================================================
  // Aspect Operations (Property/Characteristic Relationships)
  // Uses HAS_AS_ASPECT relation (1727) - creates and deletes aspects
  // Unlike parts/connections, aspects are created/deleted with the relation
  // ============================================================

  /**
   * Add an aspect to a physical object
   *
   * Creates a new aspect entity (quantified or qualified) and relates it
   * to this physical object via HAS_AS_ASPECT (1727).
   *
   * This differs from addPart/connect which relate EXISTING entities.
   * Here we CREATE a new aspect entity, then relate it.
   *
   * @param objectUid - UID of the physical object
   * @param aspectKindUid - UID of the aspect kind (e.g., 550464 for width)
   * @param data - Aspect data
   * @param data.value - Value for quantified aspects
   * @param data.scalarKind - Scalar kind UID (rational number, integer, etc.)
   * @param data.unit - Unit of measure UID
   * @param data.qualification - Qualification UID for qualified aspects
   * @param data.name - Optional aspect name
   * @returns Created aspect UID and relation fact UID
   *
   * @example
   * // Add width aspect with value and unit
   * const result = await sdk.physicalObjects.addAspect(tableUid, 550464, {
   *   value: 120,
   *   scalarKind: 928234,
   *   unit: 920245, // cm
   *   name: 'width'
   * });
   * console.log(result.aspectUid, result.factUid);
   */
  async addAspect(
    objectUid: number,
    aspectKindUid: number,
    data: {
      value?: any;
      scalarKind?: number;
      unit?: number;
      unitName?: string;
      qualification?: number;
      name?: string;
    }
  ): Promise<{ aspectUid: number; factUid: number }> {
    return addAspectFn(this.operationContext, objectUid, aspectKindUid, data);
  }

  /**
   * Remove an aspect from a physical object with cascade delete
   *
   * Delegates to method runtime which handles:
   * 1. Deprecates the "has as aspect" relation fact
   * 2. Queries and deletes any value entities
   * 3. Deletes the aspect entity
   *
   * @param factUid - UID of the "has as aspect" (1727) relation fact (from pull data `_factUid`)
   * @param aspectUid - UID of the aspect entity to delete
   *
   * @example
   * const aspects = await sdk.physicalObjects.getAspects(tableUid);
   * const width = aspects.find(a => a.name === 'width');
   * await sdk.physicalObjects.removeAspect(width._factUid, width._uid);
   */
  async removeAspect(factUid: number, aspectUid: number): Promise<void> {
    const { token } = this.getMethodInvocationContext();

    await this.portal.invokeMethod(token, QuintessentialTypes.PHYSICAL_OBJECT, 'removeAspect', { factUid, aspectUid });

    // Clear all cache — fact-based removal doesn't know which entities were affected
    await this.sdk.clearCache();
  }

  /**
   * Get all aspects of a physical object
   *
   * Retrieves all aspects attached to this physical object via HAS_AS_ASPECT.
   * Each aspect includes its value if available.
   *
   * @param objectUid - UID of the physical object
   * @param options - Optional configuration
   * @param options.kindUid - Filter by aspect kind UID
   * @returns Array of aspect entities with values
   *
   * @example
   * const aspects = await sdk.physicalObjects.getAspects(tableUid);
   * const widthAspects = await sdk.physicalObjects.getAspects(tableUid, { kindUid: 550464 });
   */
  async getAspects(
    objectUid: number,
    options?: { kindUid?: number }
  ): Promise<EntityData[]> {
    return getAspectsFn(this.operationContext, objectUid, options);
  }

  /**
   * Check if a physical object has a specific aspect
   *
   * @param objectUid - UID of the physical object
   * @param aspectUid - UID of the aspect to check
   * @returns Object with hasAspect boolean
   *
   * @example
   * const result = await sdk.physicalObjects.hasAspect(tableUid, widthUid);
   * if (result.hasAspect) {
   *   console.log('Table has width aspect');
   * }
   */
  async hasAspect(
    objectUid: number,
    aspectUid: number
  ): Promise<{ hasAspect: boolean }> {
    return hasAspectFn(this.operationContext, objectUid, aspectUid);
  }

  /**
   * Get aspects of a physical object in a structured format
   *
   * Returns typed StructuredAspect objects that distinguish qualified (categorical)
   * from quantified (numeric) aspects with resolved values and names.
   * Uses a single pull to avoid N+1 queries.
   *
   * @param objectUid - UID of the physical object
   * @returns Array of structured aspect objects
   *
   * @example
   * const aspects = await sdk.physicalObjectOps.getAspectsStructured(tableUid);
   * for (const a of aspects) {
   *   if (a.isQualified) {
   *     console.log(`${a.kindName}: ${a.qualificationName}`); // "color: blue"
   *   } else {
   *     console.log(`${a.kindName}: ${a.value} ${a.unitName}`); // "width: 120 cm"
   *   }
   * }
   */
  async getAspectsStructured(objectUid: number): Promise<StructuredAspect[]> {
    return getAspectsStructuredFn(this.operationContext, objectUid);
  }
}
