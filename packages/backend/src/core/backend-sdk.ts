/**
 * Backend SDK - Producer Implementation
 *
 * Handles data layer: Portal API, caching, pub/sub, command execution.
 */

import {
  EntityProducer,
  EntityData,
  EntityQuery,
  EntitySpec,
  EntityCommand,
  CommandResult,
  EntityEvent,
  EntityEventType,
  UnsubscribeFn,
  ExecutionContext,
  CacheAdapter,
  PubSubAdapter,
  Fact,
  FactBatchResult,
  UnitOfMeasure,
  CollectionContext,
  EnvironmentContext,
  SessionContext,
  IS_IN_STATE,
  IS_CHANGED_INTO,
  AuthenticationError,
  PortalRequestError,
  ScalarKinds,
  MethodInvokeOptions,
  MethodInvokeResult,
  DryRunResult,
  ScriptStep,
  DryRunScriptResult,
  CommitScriptResult,
  MethodList,
  SearchOptions,
  SearchResult,
  CollectionInfo,
  CreatedCollection,
  CollectionReferences,
  CollectionEmptied,
  CollectionDropped,
  CollectionRemoveOptions,
  ModellingPayload,
  ModelPreview,
  SubmitModelResult,
} from '@corpus-relica/sdk-protocol';
import { createHash } from 'crypto';
import { mapResolvedToEntityData } from '../utils/resolved-mapper';
import {
  PhysicalObjectOperations,
  OccurrenceOperations,
  AspectOperations,
  StateOperations,
  RoleOperations,
  RelationOperations,
  InformationOperations,
  FactOperations,
  MethodOperations,
  CollectionOperations,
  DefinitionOperations,
  ModellingOperations,
  ScaleOperations,
} from '../domains';

/**
 * Format a numeric value for the appropriate Gellish scalar kind.
 *
 * - RATIONAL_NUMBER (928234): 2 decimal places → "120.00", "3.10"
 * - INTEGER (920005): no decimals → "42", "120"
 * - Unknown scalar kind: passthrough as string
 */
function formatNumericValue(value: any, scalarKindUid: number): string {
  const num = Number(value);

  if (scalarKindUid === ScalarKinds.RATIONAL_NUMBER) {
    return isNaN(num) ? String(value) : num.toFixed(2);
  }

  if (scalarKindUid === ScalarKinds.INTEGER) {
    return isNaN(num) ? String(value) : Math.round(num).toString();
  }

  // Unknown scalar kind — passthrough
  return String(value);
}

export interface PortalRequestContext {
  collectionContext?: CollectionContext;
  environmentId?: string;
}

export type BackendAuthErrorCode =
  | 'AUTH_BAD_REQUEST'
  | 'AUTH_UNAUTHORIZED'
  | 'AUTH_FORBIDDEN'
  | 'AUTH_REQUEST_FAILED'
  | 'AUTH_INVALID_RESPONSE';

export class BackendAuthError extends Error {
  readonly code: BackendAuthErrorCode;
  readonly statusCode?: number;
  readonly details?: unknown;

  constructor(
    message: string,
    code: BackendAuthErrorCode,
    statusCode?: number,
    details?: unknown
  ) {
    super(message);
    this.name = 'BackendAuthError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, BackendAuthError.prototype);
  }
}

export interface BackendAuthLoginInput {
  username: string;
  password: string;
}

export interface BackendAuthRefreshInput {
  refresh_token: string;
}

export interface BackendAuthLogoutInput {
  access_token: string;
  refresh_token?: string;
}

export interface BackendAuthSwitchEnvironmentInput extends BackendAuthLogoutInput {
  environmentId: string;
}

export interface BackendAuthUser {
  id?: string | number;
  userId?: string | number;
  username?: string;
  email?: string;
  is_admin?: boolean;
  [key: string]: unknown;
}

export interface BackendAuthResult {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: BackendAuthUser;
  defaultCollectionId?: number;
  visibleCollections?: number[];
  environmentId?: string;
  [key: string]: unknown;
}

export interface BackendAuthLogoutResult {
  success?: boolean;
  message?: string;
  [key: string]: unknown;
}

export interface BackendAuthFacade {
  login(input: BackendAuthLoginInput): Promise<BackendAuthResult>;
  refresh(input: BackendAuthRefreshInput): Promise<BackendAuthResult>;
  logout(input: BackendAuthLogoutInput): Promise<BackendAuthLogoutResult>;
  switchEnvironment(input: BackendAuthSwitchEnvironmentInput): Promise<BackendAuthResult>;
}

/**
 * Whether a failed `unrelate` only found no fact with the triple. Archivist
 * answers that as a 2xx `{ success: false, message: "No fact found …" }`; an
 * unrelate of something absent is a no-op, not an error.
 */
function isNoFactFound(response: { statusCode?: number; data?: any }): boolean {
  const status = response.statusCode ?? 0;
  return (
    status >= 200 &&
    status < 300 &&
    !response.data?.matches &&
    /^No fact found/.test(String(response.data?.message ?? ''))
  );
}

export interface PortalAPIClient {
  modelPull(userToken: string, rootUid: number, spec?: any, requestContext?: PortalRequestContext): Promise<any>;
  classified(userToken: string, kindUid: number, requestContext?: PortalRequestContext): Promise<any>;
  modelScaffold(userToken: string, spec: any, data: any, requestContext?: PortalRequestContext): Promise<any>;
  modelPersist(userToken: string, facts: any[], requestContext?: PortalRequestContext): Promise<any>;
  deleteEntities(userToken: string, uids: number[], requestContext?: PortalRequestContext): Promise<any>;
  deleteFact(userToken: string, factUid: number, requestContext?: PortalRequestContext): Promise<any>;

  /**
   * Create relationship fact between two entities
   * Maps to POST /fact/relate
   *
   * Portal resolves names automatically from UIDs but accepts optional fields.
   * All optional fields are flat/sibling to the required UIDs.
   *
   * @param additionalFields - Optional fields (effective_from, names, definitions, etc.)
   *                           Merged with required UIDs as flat object
   */
  relate(
    userToken: string,
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
    additionalFields?: Record<string, any>,
    requestContext?: PortalRequestContext
  ): Promise<{ success: boolean; data?: { success: boolean; fact?: Fact }; error?: string }>;

  unrelate(
    userToken: string,
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
    additionalFields?: Record<string, any>,
    requestContext?: PortalRequestContext
  ): Promise<any>;

  /**
   * Submit batch of facts atomically
   * Maps to POST /fact/submit-batch
   * Portal recognizes UIDs 1-99 as temp placeholders and auto-assigns valid UIDs
   */
  submitBatch(userToken: string, facts: Fact[], requestContext?: PortalRequestContext): Promise<FactBatchResult>;

  /**
   * Get subtype relationships for an entity
   * Maps to GET /fact/subtypes?uid={uid}
   */
  subtypes(userToken: string, kindUid: number, requestContext?: PortalRequestContext): Promise<any>;

  /**
   * Execute a Gellish query
   * Maps to POST /query/execute
   *
   * Query syntax: "subject > relation > object"
   * Example: "1.? > 1726 > 1733" = "what > IS_A_QUALIFICATION_OF > Scale"
   *
   * @returns Portal response: { success, data?: { facts?: Fact[] } }
   */
  queryExecute(
    userToken: string,
    query: string,
    options?: {
      page?: number;
      pageSize?: number;
      filterOptions?: {
        search?: {
          field: string;
          term: string;
          mode?: 'contains' | 'prefix' | 'fuzzy';
        };
      };
    },
    requestContext?: PortalRequestContext
  ): Promise<any>;

  /**
   * Invoke a method on the Archivist method runtime
   * Maps to POST /method/invoke
   */
  invokeMethod(
    userToken: string,
    entityUid: number,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<{ success: boolean; data?: MethodInvokeResult; error?: string }>;

  /** GET /retrieveEntity/collections: the caller's collections, marked. */
  listCollections(
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<CollectionInfo[]>;

  /** POST /api/collections: a collection the caller owns. */
  createCollection(
    userToken: string,
    name: string,
    description?: string,
    requestContext?: PortalRequestContext
  ): Promise<CreatedCollection>;

  /** GET /api/collections/:uid/references. */
  collectionReferences(
    userToken: string,
    collectionUid: number,
    requestContext?: PortalRequestContext
  ): Promise<CollectionReferences>;

  /** POST /api/collections/:uid/empty. */
  emptyCollection(
    userToken: string,
    collectionUid: number,
    options?: CollectionRemoveOptions,
    requestContext?: PortalRequestContext
  ): Promise<CollectionEmptied>;

  /** DELETE /api/collections/:uid. */
  dropCollection(
    userToken: string,
    collectionUid: number,
    options?: CollectionRemoveOptions,
    requestContext?: PortalRequestContext
  ): Promise<CollectionDropped>;

  /** POST /model/preview: the facts a modelling payload would write. */
  previewModel(
    userToken: string,
    model: ModellingPayload,
    requestContext?: PortalRequestContext
  ): Promise<ModelPreview>;

  /** POST /model/submit: preview, check and write a modelling payload. */
  submitModel(
    userToken: string,
    model: ModellingPayload,
    previewKey?: string,
    requestContext?: PortalRequestContext
  ): Promise<SubmitModelResult>;

  /** GET /generalSearch/hybrid: things by name and meaning. */
  search(
    userToken: string,
    query: string,
    options?: SearchOptions,
    requestContext?: PortalRequestContext
  ): Promise<SearchResult>;

  /** GET /method/list/:uid: the methods an entity offers. */
  listMethods(
    userToken: string,
    entityUid: number,
    options?: { forIndividuals?: boolean },
    requestContext?: PortalRequestContext
  ): Promise<MethodList>;

  /** POST /method/dry-run: what a method would write, nothing written. */
  dryRun(
    userToken: string,
    entityUid: number,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<DryRunResult>;

  /** POST /method/dry-run-script: several method calls as one run, nothing written. */
  dryRunScript(
    userToken: string,
    steps: ScriptStep[],
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<DryRunScriptResult>;

  /** POST /method/commit-script: write a dry-run script, all or nothing. */
  commitScript(
    userToken: string,
    steps: ScriptStep[],
    key: string,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<CommitScriptResult>;

  login(input: BackendAuthLoginInput): Promise<any>;
  refresh(input: BackendAuthRefreshInput): Promise<any>;
  logout(input: BackendAuthLogoutInput): Promise<any>;
  switchEnvironment(input: BackendAuthSwitchEnvironmentInput): Promise<any>;
}

export interface BackendSDKConfig {
  cacheTTL?: number;
  debug?: boolean;
  userId?: string;
  /** @deprecated Collection scope is resolved from JWT claims via withToken(). */
  collectionContext?: CollectionContext;
  /** @deprecated Environment scope is resolved from JWT claims via withToken(). */
  environmentId?: string;
  tokenProvider?: () => Promise<string>;
}

/**
 * Auth context for request-scoped operations
 *
 * Currently carries only a token. Designed as an extensible seam
 * for future scoping (collection, environment, etc.).
 */
export interface AuthContext {
  token: string;
  userId?: string;
  collectionContext?: CollectionContext;
  environmentId?: string;
}

export interface ScopedAuthContext {
  userId?: string;
  /** @deprecated Collection scope is resolved from JWT claims and this field is ignored. */
  collectionContext?: CollectionContext;
  /** @deprecated Environment scope is resolved from JWT claims and this field is ignored. */
  environmentId?: string;
}

/**
 * Public interface for the backend SDK
 *
 * Both RelicaBackendSDK and the scoped wrapper returned by withToken()
 * implement this interface, enabling domain context types to accept either.
 */
export interface IBackendSDK {
  // Auth context resolution (used by domain operations)
  _resolveAuthContext(): AuthContext;

  // Portal client access (used by domain operations)
  readonly portal: PortalAPIClient;
  readonly auth: BackendAuthFacade;

  // Domain namespace accessors
  readonly physicalObjectOps: PhysicalObjectOperations;
  readonly occurrences: OccurrenceOperations;
  readonly aspects: AspectOperations;
  readonly states: StateOperations;
  readonly roles: RoleOperations;
  readonly relations: RelationOperations;
  readonly information: InformationOperations;
  readonly facts: FactOperations;
  readonly scales: ScaleOperations;
  /** Dry runs and scripts on the method runtime */
  readonly methods: MethodOperations;
  /** The caller's collections: list, create, empty, drop */
  readonly collections: CollectionOperations;
  /** Names, classification, supertypes: rename, addAlias, reclassify, changeSupertype */
  readonly definitions: DefinitionOperations;
  /** Modelling payloads: preview, then submit */
  readonly modelling: ModellingOperations;

  // Core entity operations
  get(uid: number): Promise<EntityData>;
  pull(uid: number, spec: EntitySpec): Promise<EntityData>;
  getByKind(query: EntityQuery): Promise<EntityData[]>;
  getPhysicalObject(uid: number): Promise<EntityData>;
  getOccurrence(uid: number): Promise<EntityData>;
  getAspect(uid: number): Promise<EntityData>;
  getRole(uid: number): Promise<EntityData>;
  getRelation(uid: number): Promise<EntityData>;
  getState(uid: number): Promise<EntityData>;
  getUOMs(options?: { refresh?: boolean }): Promise<UnitOfMeasure[]>;
  search(query: string, options?: SearchOptions): Promise<SearchResult>;
  getSessionContext(): SessionContext;
  getVisibleCollections(): number[];
  getDefaultCollectionId(): number;
  getEnvironmentId(): string;

  // Entity lifecycle
  create(kindUid: number, data: any): Promise<EntityData>;
  /** @deprecated Use sdk.occurrences.createEvent() instead */
  createEvent(data: {
    name: string;
    startMs?: number;
    endMs?: number;
    participants?: number[];
    note?: string;
  }): Promise<EntityData>;
  delete(uid: number | number[]): Promise<void>;

  // Command execution
  execute(command: EntityCommand, context?: ExecutionContext): Promise<CommandResult>;
  executeBatch(commands: EntityCommand[], context?: ExecutionContext): Promise<CommandResult[]>;

  // Subscriptions
  subscribe(entityUid: number, callback: (event: EntityEvent) => void): UnsubscribeFn;
  subscribeToKind(kindUid: number, callback: (event: EntityEvent) => void): UnsubscribeFn;

  // Primitive operations
  instantiateKind(kindUid: number, name: string, description?: string): Promise<number>;
  specializeKind(parentKindUid: number, name: string, description?: string): Promise<number>;
  relateEntities(lhUid: number, relTypeUid: number, rhUid: number, metadata?: Partial<Fact>): Promise<number>;
  unrelateEntities(lhUid: number, relTypeUid: number, rhUid: number): Promise<void>;
  deleteFact(factUid: number): Promise<void>;
  submitFactBatch(facts: Fact[]): Promise<FactBatchResult>;
  invalidateCache(entityUid: number): Promise<void>;
  clearCache(): Promise<void>;

  // State & aspect operations
  createState(name: string): Promise<number>;
  createAspect(aspectKindUid: number, data: {
    value?: any;
    scalarKind?: number;
    unit?: number;
    unitName?: string;
    qualification?: number;
    name?: string;
  }): Promise<number>;
  addAspectToEntity(entityUid: number, aspectUid: number): Promise<number>;
  succeedState(oldStateUid: number, newStateUid: number): Promise<number>;

  // Request-scoped wrapper
  withToken(token: string, options?: ScopedAuthContext): IBackendSDK;
}

export class RelicaBackendSDK implements EntityProducer, IBackendSDK {
  private authContext: AuthContext | null;
  private _auth?: BackendAuthFacade;

  // Domain namespaces (lazy-initialized)
  private _physicalObjectOps?: PhysicalObjectOperations;
  private _occurrences?: OccurrenceOperations;
  private _aspects?: AspectOperations;
  private _states?: StateOperations;
  private _roles?: RoleOperations;
  private _relations?: RelationOperations;
  private _information?: InformationOperations;
  private _facts?: FactOperations;
  private _scales?: ScaleOperations;
  private _methods?: MethodOperations;
  private _collections?: CollectionOperations;
  private _definitions?: DefinitionOperations;
  private _modelling?: ModellingOperations;

  // SDK-level caches for collection queries (separate from entity cache)
  private _uomsCache: UnitOfMeasure[] | null = null;

  constructor(
    private portalClient: PortalAPIClient,
    private cache: CacheAdapter,
    private pubsub: PubSubAdapter,
    private config: BackendSDKConfig = {},
    authContext?: AuthContext
  ) {
    this.authContext = authContext || null;
  }

  /**
   * Physical Objects domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get physicalObjectOps(): PhysicalObjectOperations {
    if (!this._physicalObjectOps) {
      this._physicalObjectOps = new PhysicalObjectOperations(this);
    }
    return this._physicalObjectOps;
  }

  /**
   * Occurrences domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get occurrences(): OccurrenceOperations {
    if (!this._occurrences) {
      this._occurrences = new OccurrenceOperations(this);
    }
    return this._occurrences;
  }

  /**
   * Aspects domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get aspects(): AspectOperations {
    if (!this._aspects) {
      this._aspects = new AspectOperations(this);
    }
    return this._aspects;
  }

  /**
   * States domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get states(): StateOperations {
    if (!this._states) {
      this._states = new StateOperations(this);
    }
    return this._states;
  }

  /**
   * Roles domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get roles(): RoleOperations {
    if (!this._roles) {
      this._roles = new RoleOperations(this);
    }
    return this._roles;
  }

  /**
   * Relations domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get relations(): RelationOperations {
    if (!this._relations) {
      this._relations = new RelationOperations(this);
    }
    return this._relations;
  }

  /**
   * Information domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get information(): InformationOperations {
    if (!this._information) {
      this._information = new InformationOperations(this);
    }
    return this._information;
  }

  /**
   * Facts domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get facts(): FactOperations {
    if (!this._facts) {
      this._facts = new FactOperations(this);
    }
    return this._facts;
  }

  /**
   * Method runtime operations: dry runs and scripts
   */
  get methods(): MethodOperations {
    if (!this._methods) {
      this._methods = new MethodOperations(this);
    }
    return this._methods;
  }

  /**
   * The caller's collections: list, create, empty, drop
   */
  get collections(): CollectionOperations {
    if (!this._collections) {
      this._collections = new CollectionOperations(this);
    }
    return this._collections;
  }

  /**
   * Names, classification and supertypes
   */
  get definitions(): DefinitionOperations {
    if (!this._definitions) {
      this._definitions = new DefinitionOperations(this);
    }
    return this._definitions;
  }

  /**
   * Modelling payloads: preview, then submit
   */
  get modelling(): ModellingOperations {
    if (!this._modelling) {
      this._modelling = new ModellingOperations(this);
    }
    return this._modelling;
  }

  /**
   * Scales domain operations
   * Lazily initialized with SDK instance and current user token
   */
  get scales(): ScaleOperations {
    if (!this._scales) {
      this._scales = new ScaleOperations(this);
    }
    return this._scales;
  }

  /**
   * Get all units of measure from the database
   *
   * SDK-level convenience method with caching. UOMs are relatively static,
   * so caching prevents repeated ~1400-item queries.
   *
   * @param options - Optional configuration
   * @param options.refresh - Force cache invalidation and refetch
   * @returns Array of UnitOfMeasure objects
   *
   * @example
   * ```typescript
   * // First call fetches from Portal
   * const uoms = await sdk.getUOMs();
   *
   * // Subsequent calls return cached data
   * const uoms2 = await sdk.getUOMs();
   *
   * // Force refresh to get latest data
   * const fresh = await sdk.getUOMs({ refresh: true });
   * ```
   */
  async getUOMs(options?: { refresh?: boolean }): Promise<UnitOfMeasure[]> {
    // Return cached data if available and not refreshing
    if (this._uomsCache && !options?.refresh) {
      this.debug('Returning cached UOMs:', this._uomsCache.length, 'items');
      return this._uomsCache;
    }

    this.debug('Fetching UOMs from Portal');

    // Delegate to scales domain operation
    const uoms = await this.scales.getUOMs();

    // Cache the result
    this._uomsCache = uoms;
    this.debug('Cached', uoms.length, 'UOMs');

    return uoms;
  }

  /**
   * Search things by any of their names, typos included, and by meaning
   * (systema-relica#959, #965). One hit per thing, best first: name matches,
   * then meaning matches. Not cached.
   *
   * @param query - The text to look for
   * @param options.filter - Only a kind and its subtypes (`constraint`), or
   *   the individuals under it (`individuals-of`)
   * @param options.valuesOf - Search a kind's values, otherwise left out
   * @param options.collectionUid - Only names stored in one of the caller's
   *   collections
   * @param options.limit - 1–100, 20 by default
   * @param options.vectors - `false` for names only
   * @throws PortalRequestError on a refused search
   *
   * @example
   * ```typescript
   * const { hits } = await sdk.search('centrifugal pmup', {
   *   filter: { type: 'constraint', uid: PHYSICAL_OBJECT },
   * });
   * ```
   */
  async search(query: string, options?: SearchOptions): Promise<SearchResult> {
    return this.portal.search(this.ensureToken(), query, options);
  }

  /**
   * Returns the current SDK session context.
   */
  getSessionContext(): SessionContext {
    const collectionContext = this.getRequiredCollectionContext();
    return {
      userId: this.authContext?.userId,
      collectionContext: {
        defaultCollectionId: collectionContext.defaultCollectionId,
        visibleCollections: [...collectionContext.visibleCollections],
      },
      environmentId: this.getRequiredEnvironmentId(),
    };
  }

  /**
   * Returns the current session's visible collection IDs.
   */
  getVisibleCollections(): number[] {
    return [...this.getRequiredCollectionContext().visibleCollections];
  }

  /**
   * Returns the current session's default collection ID.
   */
  getDefaultCollectionId(): number {
    return this.getRequiredCollectionContext().defaultCollectionId;
  }

  /**
   * Returns the current session's environment ID when present.
   */
  getEnvironmentId(): string {
    return this.getRequiredEnvironmentId();
  }

  /**
   * Get the Portal API client (for domain access)
   */
  get portal(): PortalAPIClient {
    const initialRequestContext = this.getPortalRequestContext();
    if (!initialRequestContext && !this.config.tokenProvider) {
      return this.portalClient;
    }

    const baseClient = this.portalClient;
    const resolveRequestContext = (override?: PortalRequestContext) => (
      override || this.getPortalRequestContext()
    );

    return {
      modelPull: (
        userToken: string,
        rootUid: number,
        spec?: any,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.modelPull(token, rootUid, spec, resolveRequestContext(requestContextOverride))
      ),
      classified: (
        userToken: string,
        kindUid: number,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.classified(token, kindUid, resolveRequestContext(requestContextOverride))
      ),
      modelScaffold: (
        userToken: string,
        spec: any,
        data: any,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.modelScaffold(token, spec, data, resolveRequestContext(requestContextOverride))
      ),
      modelPersist: (
        userToken: string,
        facts: any[],
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.modelPersist(token, facts, resolveRequestContext(requestContextOverride))
      ),
      deleteEntities: (
        userToken: string,
        uids: number[],
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.deleteEntities(token, uids, resolveRequestContext(requestContextOverride))
      ),
      deleteFact: (
        userToken: string,
        factUid: number,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.deleteFact(token, factUid, resolveRequestContext(requestContextOverride))
      ),
      relate: (
        userToken: string,
        lhUid: number,
        relTypeUid: number,
        rhUid: number,
        additionalFields?: Record<string, any>,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.relate(
          token,
          lhUid,
          relTypeUid,
          rhUid,
          additionalFields,
          resolveRequestContext(requestContextOverride)
        )
      ),
      unrelate: (
        userToken: string,
        lhUid: number,
        relTypeUid: number,
        rhUid: number,
        additionalFields?: Record<string, any>,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.unrelate(token, lhUid, relTypeUid, rhUid, additionalFields, resolveRequestContext(requestContextOverride))
      ),
      submitBatch: (
        userToken: string,
        facts: Fact[],
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.submitBatch(token, facts, resolveRequestContext(requestContextOverride))
      ),
      subtypes: (
        userToken: string,
        kindUid: number,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.subtypes(token, kindUid, resolveRequestContext(requestContextOverride))
      ),
      queryExecute: (
        userToken: string,
        query: string,
        options?: {
          page?: number;
          pageSize?: number;
          filterOptions?: {
            search?: {
              field: string;
              term: string;
              mode?: 'contains' | 'prefix' | 'fuzzy';
            };
          };
        },
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.queryExecute(token, query, options, resolveRequestContext(requestContextOverride))
      ),
      invokeMethod: (
        userToken: string,
        entityUid: number,
        methodName: string,
        params?: Record<string, unknown>,
        requestContextOverride?: PortalRequestContext,
        options?: MethodInvokeOptions
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.invokeMethod(token, entityUid, methodName, params, resolveRequestContext(requestContextOverride), options)
      ),
      listCollections: (
        userToken: string,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.listCollections(token, resolveRequestContext(requestContextOverride))
      ),
      createCollection: (
        userToken: string,
        name: string,
        description?: string,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.createCollection(token, name, description, resolveRequestContext(requestContextOverride))
      ),
      collectionReferences: (
        userToken: string,
        collectionUid: number,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.collectionReferences(token, collectionUid, resolveRequestContext(requestContextOverride))
      ),
      emptyCollection: (
        userToken: string,
        collectionUid: number,
        options?: CollectionRemoveOptions,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.emptyCollection(token, collectionUid, options, resolveRequestContext(requestContextOverride))
      ),
      dropCollection: (
        userToken: string,
        collectionUid: number,
        options?: CollectionRemoveOptions,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.dropCollection(token, collectionUid, options, resolveRequestContext(requestContextOverride))
      ),
      previewModel: (
        userToken: string,
        model: ModellingPayload,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.previewModel(token, model, resolveRequestContext(requestContextOverride))
      ),
      submitModel: (
        userToken: string,
        model: ModellingPayload,
        previewKey?: string,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.submitModel(token, model, previewKey, resolveRequestContext(requestContextOverride))
      ),
      search: (
        userToken: string,
        query: string,
        options?: SearchOptions,
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.search(token, query, options, resolveRequestContext(requestContextOverride))
      ),
      listMethods: (
        userToken: string,
        entityUid: number,
        options?: { forIndividuals?: boolean },
        requestContextOverride?: PortalRequestContext
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.listMethods(token, entityUid, options, resolveRequestContext(requestContextOverride))
      ),
      dryRun: (
        userToken: string,
        entityUid: number,
        methodName: string,
        params?: Record<string, unknown>,
        requestContextOverride?: PortalRequestContext,
        options?: MethodInvokeOptions
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.dryRun(token, entityUid, methodName, params, resolveRequestContext(requestContextOverride), options)
      ),
      dryRunScript: (
        userToken: string,
        steps: ScriptStep[],
        requestContextOverride?: PortalRequestContext,
        options?: MethodInvokeOptions
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.dryRunScript(token, steps, resolveRequestContext(requestContextOverride), options)
      ),
      commitScript: (
        userToken: string,
        steps: ScriptStep[],
        key: string,
        requestContextOverride?: PortalRequestContext,
        options?: MethodInvokeOptions
      ) => this.executePortalWithRefresh(
        userToken,
        token => baseClient.commitScript(token, steps, key, resolveRequestContext(requestContextOverride), options)
      ),
      login: (input: BackendAuthLoginInput) => baseClient.login(input),
      refresh: (input: BackendAuthRefreshInput) => baseClient.refresh(input),
      logout: (input: BackendAuthLogoutInput) => baseClient.logout(input),
      switchEnvironment: (input: BackendAuthSwitchEnvironmentInput) => baseClient.switchEnvironment(input),
    };
  }

  /**
   * Authentication lifecycle facade for consuming applications.
   */
  get auth(): BackendAuthFacade {
    if (this._auth) {
      return this._auth;
    }

    this._auth = {
      login: async (input: BackendAuthLoginInput) => {
        const username = this.requireInputString(input?.username, 'username', 'login');
        const password = this.requireInputString(input?.password, 'password', 'login');
        const response = await this.portalClient.login({ username, password });
        return this.normalizeAuthResult(response, 'login');
      },
      refresh: async (input: BackendAuthRefreshInput) => {
        const refreshToken = this.requireInputString(input?.refresh_token, 'refresh_token', 'refresh');
        const response = await this.portalClient.refresh({ refresh_token: refreshToken });
        return this.normalizeAuthResult(response, 'refresh');
      },
      logout: async (input: BackendAuthLogoutInput) => {
        const accessToken = this.requireInputString(input?.access_token, 'access_token', 'logout');
        const refreshToken = this.parseOptionalString(input?.refresh_token);
        const response = await this.portalClient.logout({
          access_token: accessToken,
          ...(refreshToken ? { refresh_token: refreshToken } : {}),
        });
        return this.normalizeLogoutResult(response);
      },
      switchEnvironment: async (input: BackendAuthSwitchEnvironmentInput) => {
        const accessToken = this.requireInputString(input?.access_token, 'access_token', 'switchEnvironment');
        const environmentId = this.requireInputString(input?.environmentId, 'environmentId', 'switchEnvironment');
        const refreshToken = this.parseOptionalString(input?.refresh_token);
        const response = await this.portalClient.switchEnvironment({
          access_token: accessToken,
          environmentId,
          ...(refreshToken ? { refresh_token: refreshToken } : {}),
        });
        return this.normalizeAuthResult(response, 'switchEnvironment');
      },
    };

    return this._auth;
  }

  private requireInputString(value: unknown, fieldName: string, operation: string): string {
    const parsed = this.parseOptionalString(value);
    if (!parsed) {
      throw new BackendAuthError(
        `${fieldName} is required for ${operation}`,
        'AUTH_BAD_REQUEST'
      );
    }
    return parsed;
  }

  private parseOptionalString(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmedValue = value.trim();
    return trimmedValue ? trimmedValue : undefined;
  }

  private parseOptionalPositiveInteger(value: unknown): number | undefined {
    const numericValue = typeof value === 'string' ? Number(value) : value;
    if (!Number.isInteger(numericValue) || (numericValue as number) < 0) {
      return undefined;
    }
    return numericValue as number;
  }

  private parseOptionalCollectionScope(defaultCollectionId: unknown, visibleCollections: unknown): {
    defaultCollectionId: number;
    visibleCollections: number[];
  } | undefined {
    const parsedDefaultCollectionId = this.parseOptionalPositiveInteger(defaultCollectionId);
    if (
      !Array.isArray(visibleCollections)
      || visibleCollections.length === 0
      || parsedDefaultCollectionId == null
      || parsedDefaultCollectionId <= 0
    ) {
      return undefined;
    }

    const parsedVisibleCollections = visibleCollections
      .map(item => this.parseOptionalPositiveInteger(item))
      .filter((item): item is number => item != null && item > 0);

    if (!parsedVisibleCollections.includes(parsedDefaultCollectionId)) {
      return undefined;
    }

    return {
      defaultCollectionId: parsedDefaultCollectionId,
      visibleCollections: [...new Set(parsedVisibleCollections)],
    };
  }

  private parseStatusCode(value: unknown): number | undefined {
    const parsed = this.parseOptionalPositiveInteger(value);
    return parsed && parsed >= 100 ? parsed : undefined;
  }

  private resolveAuthErrorCode(message: string, statusCode?: number): BackendAuthErrorCode {
    if (statusCode === 400) return 'AUTH_BAD_REQUEST';
    if (statusCode === 401) return 'AUTH_UNAUTHORIZED';
    if (statusCode === 403) return 'AUTH_FORBIDDEN';

    if (/forbidden|403/i.test(message)) return 'AUTH_FORBIDDEN';
    if (/401|unauthorized|unauthorised|invalid token|token type|refresh token|expired/i.test(message)) {
      return 'AUTH_UNAUTHORIZED';
    }

    return 'AUTH_REQUEST_FAILED';
  }

  private toBackendAuthError(
    messageValue: unknown,
    statusCode: number | undefined,
    operation: string,
    details?: unknown
  ): BackendAuthError {
    const parsedMessage = this.parseOptionalString(messageValue) || `${operation} failed`;
    return new BackendAuthError(
      parsedMessage,
      this.resolveAuthErrorCode(parsedMessage, statusCode),
      statusCode,
      details
    );
  }

  private unwrapPortalEnvelope(value: unknown, operation: string): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BackendAuthError(
        `${operation} response is not a valid object`,
        'AUTH_INVALID_RESPONSE',
        undefined,
        value
      );
    }

    const record = value as Record<string, unknown>;
    if (record.success === false) {
      throw this.toBackendAuthError(
        record.error,
        this.parseStatusCode(record.statusCode),
        operation,
        record
      );
    }

    if (Object.prototype.hasOwnProperty.call(record, 'data')) {
      const nestedData = record.data;
      if (nestedData == null) {
        return {};
      }

      if (typeof nestedData !== 'object' || Array.isArray(nestedData)) {
        throw new BackendAuthError(
          `${operation} response payload is invalid`,
          'AUTH_INVALID_RESPONSE',
          this.parseStatusCode(record.statusCode),
          record
        );
      }

      return nestedData as Record<string, unknown>;
    }

    return record;
  }

  private normalizeAuthPayload(response: unknown, operation: string): Record<string, unknown> {
    const firstPass = this.unwrapPortalEnvelope(response, operation);
    if (Object.prototype.hasOwnProperty.call(firstPass, 'data')) {
      return this.unwrapPortalEnvelope(firstPass, operation);
    }
    return firstPass;
  }

  private normalizeAuthResult(response: unknown, operation: string): BackendAuthResult {
    const payload = this.normalizeAuthPayload(response, operation);
    const accessToken = this.parseOptionalString(payload.access_token);
    if (!accessToken) {
      throw new BackendAuthError(
        `${operation} response missing access_token`,
        'AUTH_INVALID_RESPONSE',
        undefined,
        payload
      );
    }

    const normalizedResult: BackendAuthResult = {
      access_token: accessToken,
    };

    const refreshToken = this.parseOptionalString(payload.refresh_token);
    if (refreshToken) {
      normalizedResult.refresh_token = refreshToken;
    }

    const tokenType = this.parseOptionalString(payload.token_type);
    if (tokenType) {
      normalizedResult.token_type = tokenType;
    }

    const expiresIn = this.parseOptionalPositiveInteger(payload.expires_in);
    if (expiresIn != null) {
      normalizedResult.expires_in = expiresIn;
    }

    const environmentId = this.parseOptionalString(payload.environmentId);
    if (environmentId) {
      normalizedResult.environmentId = environmentId;
    }

    const collectionScope = this.parseOptionalCollectionScope(
      payload.defaultCollectionId,
      payload.visibleCollections
    );
    if (collectionScope) {
      normalizedResult.defaultCollectionId = collectionScope.defaultCollectionId;
      normalizedResult.visibleCollections = collectionScope.visibleCollections;
    }

    if (payload.user && typeof payload.user === 'object' && !Array.isArray(payload.user)) {
      normalizedResult.user = payload.user as BackendAuthUser;
    }

    return normalizedResult;
  }

  private normalizeLogoutResult(response: unknown): BackendAuthLogoutResult {
    const payload = this.normalizeAuthPayload(response, 'logout');
    if (Object.keys(payload).length === 0) {
      return { success: true };
    }
    return payload as BackendAuthLogoutResult;
  }

  /**
   * Whether a failure means the token was refused, so a refresh may help.
   * A Portal status decides it: only a 401 is. A 403 (a collection the caller
   * doesn't own) or a 422 (a refusal whose reason happens to say "token") is
   * not. The message is matched only when there's no status, e.g. a transport
   * error or a hand-built failure.
   */
  private isAuthenticationFailureResponse(response: any): boolean {
    if (!response || typeof response !== 'object' || response.success !== false) {
      return false;
    }
    if (typeof response.statusCode === 'number') {
      return response.statusCode === 401;
    }

    const errorMessage = String(response.error || '').toLowerCase();
    return /(401|unauthorized|unauthorised|authentication|forbidden|token)/.test(errorMessage);
  }

  private isAuthenticationFailureError(error: unknown): boolean {
    if (error instanceof AuthenticationError) {
      return true;
    }
    const statusCode = (error as { statusCode?: unknown } | null)?.statusCode;
    if (typeof statusCode === 'number') {
      return statusCode === 401;
    }

    const message = error instanceof Error ? error.message : String(error ?? '');
    return /(401|unauthorized|unauthorised|authentication|forbidden|token)/i.test(message);
  }

  private async refreshAuthToken(): Promise<string> {
    if (!this.config.tokenProvider) {
      throw new AuthenticationError();
    }

    const nextToken = await this.config.tokenProvider();
    if (!nextToken || !nextToken.trim()) {
      throw new Error('tokenProvider returned an empty token');
    }

    const refreshedContext = this.resolveScopedAuthContext(nextToken, {
      userId: this.authContext?.userId,
    });

    if (this.authContext) {
      this.authContext.token = refreshedContext.token;
      this.authContext.userId = refreshedContext.userId;
      this.authContext.collectionContext = refreshedContext.collectionContext;
      this.authContext.environmentId = refreshedContext.environmentId;
    } else {
      this.authContext = refreshedContext;
    }

    return nextToken;
  }

  private async executePortalWithRefresh<T>(
    userToken: string,
    request: (token: string) => Promise<T>
  ): Promise<T> {
    let shouldRefresh = false;

    try {
      const response = await request(userToken);
      if (!this.config.tokenProvider || !this.isAuthenticationFailureResponse(response)) {
        return response;
      }
      shouldRefresh = true;
    } catch (error) {
      if (!this.config.tokenProvider || !this.isAuthenticationFailureError(error)) {
        throw error;
      }
      shouldRefresh = true;
    }

    if (!shouldRefresh) {
      throw new Error('Portal retry invariant failed');
    }

    const refreshedToken = await this.refreshAuthToken();
    return request(refreshedToken);
  }

  private getCollectionContext(): CollectionContext | undefined {
    return this.authContext?.collectionContext;
  }

  /**
   * Returns the default collection ID for write operations, or undefined if not set.
   * Used to auto-inject collection_uid into fact payloads.
   */
  private getCollectionUidForWrite(): number | undefined {
    return this.getCollectionContext()?.defaultCollectionId;
  }

  private getRequiredCollectionContext(): CollectionContext {
    const collectionContext = this.getCollectionContext();
    if (!collectionContext) {
      throw new AuthenticationError('User authentication token missing required collection scope claims');
    }
    return collectionContext;
  }

  private getEnvironmentContext(): EnvironmentContext | undefined {
    const environmentId = this.authContext?.environmentId;
    return environmentId ? { environmentId } : undefined;
  }

  private getRequiredEnvironmentId(): string {
    const environmentId = this.authContext?.environmentId;
    if (!environmentId) {
      throw new AuthenticationError('User authentication token missing valid environmentId scope claim');
    }
    return environmentId;
  }

  private getPortalRequestContext(): PortalRequestContext | undefined {
    const collectionContext = this.authContext?.token
      ? this.getRequiredCollectionContext()
      : this.getCollectionContext();
    const environmentId = this.authContext?.token
      ? this.getRequiredEnvironmentId()
      : this.authContext?.environmentId;

    if (!collectionContext && !environmentId) {
      return undefined;
    }

    return {
      collectionContext,
      environmentId,
    };
  }

  private getUserIdentityComponent(): string {
    if (this.authContext?.userId) {
      return `user:${this.authContext.userId}`;
    }

    const token = this.authContext?.token;
    if (token) {
      return `token:${this.hashValue(token)}`;
    }

    return 'anonymous';
  }

  private getCollectionScopeComponent(): string {
    const collectionContext = this.getCollectionContext();
    if (!collectionContext) {
      return 'collection:none';
    }

    if (typeof collectionContext.defaultCollectionId === 'number') {
      return `collection:default:${collectionContext.defaultCollectionId}`;
    }

    const normalizedVisibleCollections = [...collectionContext.visibleCollections]
      .sort((a, b) => a - b)
      .join(',');
    return `collection:visible:${this.hashValue(normalizedVisibleCollections)}`;
  }

  private getEnvironmentScopeComponent(): string {
    const environmentContext = this.getEnvironmentContext();
    if (!environmentContext) {
      return 'environment:none';
    }
    return `environment:${environmentContext.environmentId}`;
  }

  private hashValue(value: string): string {
    return createHash('sha256').update(value).digest('hex').slice(0, 16);
  }

  private resolveScopedAuthContext(token: string, options?: ScopedAuthContext): AuthContext {
    const tokenClaims = this.parseScopeClaimsFromToken(token);
    const baseUserId = this.authContext?.userId ?? this.config.userId;
    const inferredUserId = this.parseUserIdentityFromToken(tokenClaims.payload);

    return {
      token,
      userId: inferredUserId ?? options?.userId ?? baseUserId,
      collectionContext: tokenClaims.collectionContext,
      environmentId: tokenClaims.environmentId,
    };
  }

  private parseScopeClaimsFromToken(token: string): {
    payload: Record<string, unknown>;
    collectionContext: CollectionContext;
    environmentId: string;
  } {
    const payload = this.decodeJwtPayload(token);
    const defaultCollectionId = this.parseCollectionIdClaim(payload.defaultCollectionId, 'defaultCollectionId');
    const visibleCollections = this.parseVisibleCollectionsClaim(payload.visibleCollections);

    if (!visibleCollections.includes(defaultCollectionId)) {
      throw new AuthenticationError(
        'User authentication token has invalid collection scope claims: defaultCollectionId must be included in visibleCollections'
      );
    }

    const environmentId = this.parseRequiredEnvironmentIdClaim(payload.environmentId);
    return {
      payload,
      collectionContext: {
        defaultCollectionId,
        visibleCollections,
      },
      environmentId,
    };
  }

  private decodeJwtPayload(token: string): Record<string, unknown> {
    const segments = token.split('.');
    if (segments.length !== 3) {
      throw new AuthenticationError('User authentication token must be a JWT with session scope claims');
    }

    const payloadSegment = segments[1];
    const base64Payload = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const paddedPayload = base64Payload.padEnd(base64Payload.length + ((4 - (base64Payload.length % 4)) % 4), '=');

    let decodedPayload: string;
    try {
      decodedPayload = Buffer.from(paddedPayload, 'base64').toString('utf8');
    } catch {
      throw new AuthenticationError('User authentication token has invalid JWT payload encoding');
    }

    try {
      const payload = JSON.parse(decodedPayload);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('invalid');
      }
      return payload as Record<string, unknown>;
    } catch {
      throw new AuthenticationError('User authentication token has invalid JWT payload JSON');
    }
  }

  private parseCollectionIdClaim(value: unknown, claimName: string): number {
    const numericValue = typeof value === 'string' ? Number(value) : value;
    if (!Number.isInteger(numericValue) || (numericValue as number) <= 0) {
      throw new AuthenticationError(
        `User authentication token missing valid ${claimName} collection scope claim`
      );
    }
    return numericValue as number;
  }

  private parseVisibleCollectionsClaim(value: unknown): number[] {
    if (!Array.isArray(value) || value.length === 0) {
      throw new AuthenticationError(
        'User authentication token missing valid visibleCollections collection scope claim'
      );
    }

    const parsed = value.map(item => this.parseCollectionIdClaim(item, 'visibleCollections'));
    return [...new Set(parsed)];
  }

  private parseRequiredEnvironmentIdClaim(value: unknown): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new AuthenticationError('User authentication token missing valid environmentId scope claim');
    }

    return value.trim();
  }

  private parseUserIdentityFromToken(payload: Record<string, unknown>): string | undefined {
    const userIdClaim = payload.userId;
    if (typeof userIdClaim === 'string' && userIdClaim.trim()) {
      return userIdClaim;
    }

    const subClaim = payload.sub;
    if (typeof subClaim === 'string' && subClaim.trim()) {
      return subClaim;
    }

    return undefined;
  }

  /**
   * Extract entity result from Portal modelPull response.
   *
   * Canonical contract: { success, data: { result } }.
   */
  private extractModelPullResult(response: any): any {
    if (!response || typeof response !== 'object') {
      throw new Error('Invalid Portal modelPull response');
    }

    if (response.success === false) {
      throw new Error(`Pull failed: ${response.error || 'Unknown Portal error'}`);
    }

    if (!response.data || typeof response.data !== 'object' || !('result' in response.data)) {
      throw new Error('Invalid Portal modelPull response: expected data.result');
    }

    return response.data.result;
  }

  /**
   * Extract fact list from Portal classified response.
   *
   * Canonical contract: { success, data: { facts: [...] } }.
   */
  private extractClassifiedFacts(response: any): any[] {
    if (!response || typeof response !== 'object') {
      throw new Error('Invalid Portal classified response');
    }

    if (response.success === false) {
      throw new Error(`Classified query failed: ${response.error || 'Unknown Portal error'}`);
    }

    const facts = response.data?.facts;
    if (!Array.isArray(facts)) {
      throw new Error('Invalid Portal classified response: expected data.facts[]');
    }

    return facts;
  }

  private ensureToken(): string {
    if (!this.authContext?.token) {
      throw new AuthenticationError();
    }
    this.getRequiredCollectionContext();
    this.getRequiredEnvironmentId();
    return this.authContext.token;
  }

  /**
   * Resolve the current auth context
   *
   * Used by domain operations to get the active token dynamically
   * rather than capturing it at construction time.
   */
  _resolveAuthContext(): AuthContext {
    return {
      token: this.ensureToken(),
      userId: this.authContext?.userId || this.config.userId,
      collectionContext: this.getCollectionContext(),
      environmentId: this.getEnvironmentContext()?.environmentId,
    };
  }

  /**
   * Create a request-scoped SDK wrapper with its own token
   *
   * Returns a new SDK instance sharing this SDK's portal client, cache,
   * and pubsub infrastructure but with its own immutable auth context.
   * Each scoped instance creates fresh domain operation objects that
   * resolve the scoped token dynamically.
   *
   * Use this in multi-user server contexts (e.g., NestJS) to prevent
   * cross-request token leakage.
   *
   * @param token - User token for this request scope
   * @returns Scoped SDK implementing the same IBackendSDK interface
   *
   * @example
   * ```typescript
   * // In NestJS controller
   * const scoped = this.sdk.withToken(req.user.portalToken);
   * const entity = await scoped.get(uid);
   * const connections = await scoped.physicalObjectOps.getConnections(uid);
   * ```
   */
  withToken(token: string, options?: ScopedAuthContext): IBackendSDK {
    return new RelicaBackendSDK(
      this.portalClient,
      this.cache,
      this.pubsub,
      { ...this.config },
      this.resolveScopedAuthContext(token, options)
    );
  }

  /**
   * Get entity data (with caching)
   *
   * Uses the method runtime's resolution layer which auto-detects entity
   * type from its taxonomy and applies the canonical spec server-side.
   */
  async get(uid: number): Promise<EntityData> {
    const token = this.ensureToken();

    // Check cache first
    const cacheKey = this.getCacheKey(uid);
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      this.debug('Cache hit:', uid);
      return cached;
    }

    this.debug('Fetching via getEntity (resolution layer):', uid);
    const response = await this.portal.invokeMethod(token, uid, 'getEntity', {});
    const entity = response.data?.entities?.[0];
    if (!entity) {
      throw new Error(`Entity ${uid} not found`);
    }
    const entityData = mapResolvedToEntityData(entity);

    // Cache it
    await this.cache.set(cacheKey, entityData, this.config.cacheTTL);

    return entityData;
  }

  /**
   * Pull entity data by caller-provided spec.
   *
   * Sibling to `get(uid)`: where `get` uses the server-side resolution layer
   * to produce the canonical shape for an entity's taxonomy, `pull` lets the
   * caller drive the shape via an explicit `EntitySpec`. Use when the
   * canonical shape doesn't cover a bespoke multi-hop need (the same gap
   * `physicalObjectOps.getAspectsStructured` addresses internally).
   *
   * Results are not cached — spec-driven shapes are caller-specific and
   * would collide with the resolution-layer cache keyed by UID alone.
   */
  async pull(uid: number, spec: EntitySpec): Promise<EntityData> {
    const token = this.ensureToken();

    this.debug('Spec-driven pull for uid:', uid);
    const response = await this.portal.modelPull(token, uid, spec);
    const result = response.data?.result as EntityData | undefined;
    if (!result) {
      throw new Error(`Entity ${uid} not found for spec-driven pull`);
    }
    return result;
  }

  /**
   * Query entities by kind
   *
   * Returns entities classified as the given kind. Each entity's shape is
   * determined server-side by the resolution layer from its taxonomy.
   */
  async getByKind(query: EntityQuery): Promise<EntityData[]> {
    const token = this.ensureToken();

    this.debug('Querying by kind:', query.kindUid);

    // Get classified entities
    const classifiedResponse = await this.portal.classified(token, query.kindUid);
    const uids = this.extractClassifiedFacts(classifiedResponse).map((f: any) => f.lh_object_uid);

    this.debug(`Found ${uids.length} entities of kind ${query.kindUid}`);

    // Apply filters
    let filteredUids = uids;
    if (query.limit) {
      filteredUids = filteredUids.slice(query.offset || 0, (query.offset || 0) + query.limit);
    }

    // Batch pull (with caching)
    const entities = await Promise.all(
      filteredUids.map((uid: number) => this.get(uid))
    );

    return entities;
  }

  async getPhysicalObject(uid: number): Promise<EntityData> {
    return this.get(uid);
  }

  async getOccurrence(uid: number): Promise<EntityData> {
    return this.get(uid);
  }

  async getAspect(uid: number): Promise<EntityData> {
    return this.get(uid);
  }

  async getRole(uid: number): Promise<EntityData> {
    return this.get(uid);
  }

  async getRelation(uid: number): Promise<EntityData> {
    return this.get(uid);
  }

  async getState(uid: number): Promise<EntityData> {
    return this.get(uid);
  }

  /**
   * Create new entity
   */
/**
   * Create a complete event with all aspects (period, participants, information)
   */
  /**
   * @deprecated Use sdk.occurrences.createEvent() instead. Kept for backward compatibility.
   */
  async createEvent(data: {
    name: string;
    startMs?: number;
    endMs?: number;
    participants?: number[];
    note?: string;
  }): Promise<EntityData> {
    return this.occurrences.createEvent(data);
  }

  async create(kindUid: number, data: any): Promise<EntityData> {
    const token = this.ensureToken();

    this.debug('Creating entity of kind:', kindUid);

    // Special handling for events/occurrences (kind 193671)
    if (kindUid === 193671) {
      return this.occurrences.createEvent({
        name: data.name || data.title || 'Untitled Event',
        kindUid: 193671,
        startMs: data.startDate ? new Date(data.startDate).getTime() : undefined,
        endMs: data.endDate ? new Date(data.endDate).getTime() : undefined,
        participants: data.participants,
        note: data.note,
      });
    }

    // Generic entity creation for other kinds
    const scaffoldSpec = {
      _type: [1225, kindUid], // Classification relation + kind
      name: { _field: 'lh_object_name' },
    };

    // Build payload - provides values
    const payload = {
      _uid: 1, // Temporary UID for draft entity (1-99)
      ...data,
    };

    const scaffoldResponse = await this.portal.modelScaffold(token, scaffoldSpec, payload);

    if (!scaffoldResponse.success) {
      throw new Error(`Scaffold failed: ${scaffoldResponse.error}`);
    }

    // Stamp collection_uid onto scaffolded facts before persist
    const collectionUid = this.getCollectionUidForWrite();
    const factsToPresist = collectionUid != null
      ? scaffoldResponse.data.facts.map((f: any) => ({ ...f, collection_uid: collectionUid }))
      : scaffoldResponse.data.facts;

    // Persist
    const persistResponse = await this.portal.modelPersist(token, factsToPresist);

    if (!persistResponse.success) {
      throw new Error(`Persist failed: ${persistResponse.error}`);
    }

    const uid = factsToPresist[0]?.lh_object_uid;
    if (!uid) {
      throw new Error('Failed to get entity UID after creation');
    }

    // Pull back via resolution layer
    const entity = await this.get(uid);

    // Broadcast creation event
    await this.publishEvent({
      type: EntityEventType.CREATED,
      entityUid: uid,
      metadata: {
        timestamp: Date.now(),
      }
    });

    return entity;
  }

  /**
   * Delete entity
   */
  async delete(uid: number | number[]): Promise<void> {
    const token = this.ensureToken();
    const uids = Array.isArray(uid) ? uid : [uid];

    this.debug('Deleting entities:', uids);

    await this.portal.deleteEntities(token, uids);

    // Invalidate cache
    await Promise.all(uids.map(u => this.cache.invalidate(u)));

    // Broadcast deletion events
    await Promise.all(
      uids.map(u => this.publishEvent({
        type: EntityEventType.DELETED,
        entityUid: u,
        metadata: { timestamp: Date.now() }
      }))
    );
  }

  /**
   * Execute domain command
   */
  async execute(command: EntityCommand, context?: ExecutionContext): Promise<CommandResult> {
    const token = this.ensureToken();

    this.debug('Executing command:', command.type, 'on entity:', command.entityUid);

    try {
      // Translate command to Portal operations
      const portalOps = this.translateCommand(command, token);

      // Execute operations and collect results
      let lastResult: any = undefined;
      for (const op of portalOps) {
        const result = await this.executePortalOperation(op);
        if (result !== undefined) {
          lastResult = result;
        }
      }

      // Invalidate cache
      await this.cache.invalidate(command.entityUid);

      // Broadcast update event
      await this.publishEvent({
        type: EntityEventType.UPDATED,
        entityUid: command.entityUid,
        metadata: {
          userId: context?.user?.id,
          timestamp: Date.now(),
          correlationId: command.metadata?.correlationId,
        }
      });

      return {
        success: true,
        data: lastResult,
        correlationId: command.metadata?.correlationId,
      };
    } catch (error: any) {
      this.debug('Command execution failed:', error.message);
      return {
        success: false,
        error: error.message,
        correlationId: command.metadata?.correlationId,
      };
    }
  }

  /**
   * Execute batch of commands
   */
  async executeBatch(commands: EntityCommand[], context?: ExecutionContext): Promise<CommandResult[]> {
    return Promise.all(commands.map(cmd => this.execute(cmd, context)));
  }

  /**
   * Subscribe to entity updates
   */
  subscribe(entityUid: number, callback: (event: EntityEvent) => void): UnsubscribeFn {
    const channel = `entity:${entityUid}`;
    return this.pubsub.subscribe(channel, callback);
  }

  /**
   * PRIMITIVE OPERATIONS
   *
   * These are the foundational, application-agnostic operations that all
   * higher-level domain operations compose from.
   */

  /**
   * Instantiate an entity as a classification of a kind
   *
   * CRITICAL: This is ONE action - the classification fact IS what creates the entity.
   * The entity doesn't exist separately from its classification.
   *
   * @param kindUid - UID of the kind to instantiate
   * @param name - Name for the new entity (REQUIRED - part of classification fact)
   * @param description - Optional description (stored as partial_definition)
   * @returns UID of the newly created entity (assigned by Portal)
   *
   * @example
   * // Create a new "state" entity
   * const stateUid = await sdk.instantiateKind(790123, 'California');
   *
   * // With description
   * const stateUid = await sdk.instantiateKind(
   *   790123,
   *   'California',
   *   'US State on the west coast'
   * );
   */
  async instantiateKind(
    kindUid: number,
    name: string,
    description?: string
  ): Promise<number> {
    if (!name) {
      throw new Error('Name is required for entity instantiation');
    }

    const token = this.ensureToken();

    // Fetch kind name via resolution layer to complete the classification fact
    this.debug('Fetching kind name for UID:', kindUid);
    const kindResponse = await this.portal.invokeMethod(token, kindUid, 'getEntity', {});
    const kindEntity = kindResponse.data?.entities?.[0];
    const kindName = kindEntity?.model?.name?.value;
    if (!kindName) {
      throw new Error(`Failed to retrieve name for kind ${kindUid}`);
    }

    this.debug('Kind name:', kindName);

    // Use temp UID (1-99) - Portal will replace with actual UID
    const tempUid = 1;

    // Build complete classification fact
    const classificationFact: Fact = {
      lh_object_uid: tempUid,
      lh_object_name: name,
      rel_type_uid: 1225, // IS_CLASSIFIED_AS
      rel_type_name: 'is classified as',
      rh_object_uid: kindUid,
      rh_object_name: kindName,
      effective_from: new Date().toISOString(),
    };

    // Add description as partial_definition if provided
    if (description) {
      classificationFact.partial_definition = description;
    }

    this.debug('Submitting classification fact:', classificationFact);

    // Submit via batch API
    const result = await this.submitFactBatch([classificationFact]);

    if (result.facts.length === 0) {
      throw new Error('Failed to instantiate entity - batch submission unsuccessful');
    }

    // Extract actual UID assigned by Portal (coerce to number - Portal may return string)
    const actualUid = Number(result.facts[0].lh_object_uid);
    this.debug('Entity instantiated with UID:', actualUid);

    return actualUid;
  }

  /**
   * Create a new kind as a specialization of a parent kind
   *
   * CRITICAL: This is ONE action - the specialization fact IS what creates the kind.
   * The kind doesn't exist separately from its specialization relationship.
   *
   * This is the counterpart to instantiateKind():
   * - instantiateKind() creates instances (IS_CLASSIFIED_AS / 1225)
   * - specializeKind() creates kinds/subtypes (IS_SPECIALIZATION_OF / 1146)
   *
   * @param parentKindUid - UID of the parent kind to specialize
   * @param name - Name for the new kind (REQUIRED - part of specialization fact)
   * @param description - Optional description (stored as partial_definition)
   * @returns UID of the newly created kind (assigned by Portal)
   *
   * @example
   * // Create a new "Centrifugal Pump" kind under "Pump"
   * const kindUid = await sdk.specializeKind(
   *   PUMP_KIND_UID,
   *   'Centrifugal Pump',
   *   'A pump using centrifugal force'
   * );
   */
  async specializeKind(
    parentKindUid: number,
    name: string,
    description?: string
  ): Promise<number> {
    if (!name || name.trim() === '') {
      throw new Error('Name is required for kind specialization');
    }

    const token = this.ensureToken();
    const IS_SPECIALIZATION_OF_UID = 1146;

    // Fetch parent kind name and relation type name from Portal
    // Portal requires exact name matches, so we must look them up
    this.debug('Fetching parent kind and relation type names');

    const [parentResponse, relTypeResponse] = await Promise.all([
      this.portal.invokeMethod(token, parentKindUid, 'getEntity', {}),
      this.portal.invokeMethod(token, IS_SPECIALIZATION_OF_UID, 'getEntity', {}),
    ]);

    const parentName = parentResponse.data?.entities?.[0]?.model?.name?.value;
    if (!parentName) {
      throw new Error(`Failed to retrieve name for parent kind ${parentKindUid}`);
    }

    const relTypeName = relTypeResponse.data?.entities?.[0]?.model?.name?.value;

    this.debug('Parent kind name:', parentName);
    this.debug('Relation type name:', relTypeName || '(not provided)');

    // Use temp UID (1-99) - Portal will replace with actual UID
    const tempUid = 1;

    // Build complete specialization fact
    const specializationFact: Fact = {
      lh_object_uid: tempUid,
      lh_object_name: name,
      rel_type_uid: IS_SPECIALIZATION_OF_UID,
      rh_object_uid: parentKindUid,
      rh_object_name: parentName,
      effective_from: new Date().toISOString(),
      ...(relTypeName ? { rel_type_name: relTypeName } : {}),
    };

    // Add description as partial_definition if provided
    if (description) {
      specializationFact.partial_definition = description;
    }

    this.debug('Submitting specialization fact:', specializationFact);

    // Submit via batch API
    const result = await this.submitFactBatch([specializationFact]);

    if (result.facts.length === 0) {
      throw new Error('Failed to specialize kind - batch submission unsuccessful');
    }

    // Extract actual UID assigned by Portal (coerce to number - Portal may return string)
    const actualUid = Number(result.facts[0].lh_object_uid);
    this.debug('Kind specialized with UID:', actualUid);

    return actualUid;
  }

  /**
   * Create relation between two entities with optional temporal metadata
   *
   * Auto-sets effective_from to current ISO timestamp if not provided.
   * No UID validation - Portal handles validation and returns errors.
   * Portal automatically resolves entity names from UIDs.
   *
   * @param lhUid - Left-hand object UID (subject)
   * @param relTypeUid - Relation type UID (predicate)
   * @param rhUid - Right-hand object UID (object)
   * @param metadata - Optional temporal metadata (effective_from, etc.)
   * @returns Fact UID of created relation
   *
   * @example
   * // Relate person to organization
   * const factUid = await sdk.relateEntities(personUid, IS_IN_STATE, orgUid);
   *
   * // With explicit effective date
   * const factUid = await sdk.relateEntities(
   *   personUid,
   *   IS_IN_STATE,
   *   orgUid,
   *   { effective_from: '2024-01-01T00:00:00Z' }
   * );
   */
  async relateEntities(
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
    metadata?: Partial<Fact>
  ): Promise<number> {
    const token = this.ensureToken();

    // Defensive: coerce UIDs to numbers (may arrive as strings from JSON/params)
    const lh = Number(lhUid);
    const rel = Number(relTypeUid);
    const rh = Number(rhUid);

    // Build metadata with auto-defaulted effective_from and collection_uid
    const collectionUid = this.getCollectionUidForWrite();
    const enrichedMetadata: Partial<Fact> = {
      ...(collectionUid != null ? { collection_uid: collectionUid } : {}),
      ...metadata,
      effective_from: metadata?.effective_from || new Date().toISOString(),
    };

    this.debug('Creating relation:', { lhUid: lh, relTypeUid: rel, rhUid: rh, metadata: enrichedMetadata });

    // Use Portal's relate endpoint (resolves names automatically)
    const response = await this.portal.relate(
      token,
      lh,
      rel,
      rh,
      enrichedMetadata
    );

    if (!response.success || !response.data?.fact?.fact_uid) {
      const details = JSON.stringify({ success: response.success, data: response.data, error: response.error }, null, 2);
      throw new Error(`Failed to create relation - Portal response: ${details}`);
    }

    // Invalidate cache for both entities since their relations changed
    await this.cache.invalidate(lh);
    await this.cache.invalidate(rh);

    this.debug('Relation created with fact UID:', response.data.fact.fact_uid);
    return response.data.fact.fact_uid;
  }


  /**
   * Remove a relationship between two entities
   *
   * Removes an existing relation and invalidates cache for both entities.
   * When no fact has the triple, nothing happens.
   *
   * When several facts share the triple (duplicates, or a thing's names),
   * Portal deletes none of them (systema-relica#810): this throws a
   * `PortalRequestError` whose `body.matches` lists each one's `fact_uid` and
   * names. Delete the one you mean with `deleteFact(factUid)`.
   *
   * @param lhUid - Left-hand object UID (subject)
   * @param relTypeUid - Relation type UID (predicate)
   * @param rhUid - Right-hand object UID (object)
   * @returns Promise that resolves when relation is removed
   * @throws PortalRequestError when Portal refuses, with its answer in `body`
   */
  async unrelateEntities(
    lhUid: number,
    relTypeUid: number,
    rhUid: number
  ): Promise<void> {
    const token = this.ensureToken();

    // Defensive: coerce UIDs to numbers
    const lh = Number(lhUid);
    const rel = Number(relTypeUid);
    const rh = Number(rhUid);

    const collectionUid = this.getCollectionUidForWrite();
    this.debug('Removing relation:', { lhUid: lh, relTypeUid: rel, rhUid: rh });

    const response = await this.portal.unrelate(
      token, lh, rel, rh,
      collectionUid != null ? { collection_uid: collectionUid } : undefined
    );

    if (!response.success && !isNoFactFound(response)) {
      throw new PortalRequestError(
        `Failed to remove relation: ${response.error}`,
        response.statusCode,
        response.data
      );
    }

    // Invalidate cache for both entities
    await this.cache.invalidate(lh);
    await this.cache.invalidate(rh);

    this.debug('Relation removed and cache invalidated');
  }

  /**
   * Delete one fact by its fact UID
   *
   * For the fact `unrelateEntities` can't pick, when several share a triple
   * (its error's `body.matches`). Archivist refuses a delete that would leave
   * a thing without a supertype or classification while other facts mention
   * it, or a value still in use.
   *
   * The fact's ends aren't known here, so the whole entity cache is cleared.
   *
   * @throws PortalRequestError on a refusal (404 when the fact is missing or
   *   not visible, 403 when the caller may not delete there)
   */
  async deleteFact(factUid: number): Promise<void> {
    const token = this.ensureToken();
    const uid = Number(factUid);

    const response = await this.portal.deleteFact(token, uid);
    if (!response.success) {
      throw new PortalRequestError(
        `Failed to delete fact ${uid}: ${response.error}`,
        response.statusCode,
        response.data
      );
    }

    await this.cache.clear();
  }

  /**
   * Invalidate cache for a specific entity
   *
   * Clears all cached data for the given entity UID.
   *
   * @param entityUid - UID of the entity to invalidate
   */
  async invalidateCache(entityUid: number): Promise<void> {
    await this.cache.invalidate(entityUid);
    this.debug('Cache invalidated for entity:', entityUid);
  }

  async clearCache(): Promise<void> {
    await this.cache.clear();
    this.debug('Cache cleared');
  }

  /**
   * Submit batch of facts atomically
   *
   * Defensive: Returns success with empty result for empty batches (no Portal call).
   * Portal recognizes UIDs 1-99 as temp placeholders and auto-assigns valid UIDs.
   *
   * @param facts - Array of facts to persist atomically
   * @returns Batch result with success status, facts, and summary
   *
   * @example
   * const result = await sdk.submitFactBatch([
   *   { lh_object_uid: 73, rel_type_uid: 1225, rh_object_uid: 790123 },
   *   { lh_object_uid: 87, rel_type_uid: 1727, rh_object_uid: 553729 }
   * ]);
   */
  async submitFactBatch(facts: Fact[]): Promise<FactBatchResult> {
    // Defensive: handle empty batch without calling Portal
    if (facts.length === 0) {
      this.debug('Empty batch - returning success without Portal call');
      return {
        success: true,
        facts: [],
        summary: {
          totalFacts: 0,
          byRelationType: {},
        },
      };
    }

    const token = this.ensureToken();
    const collectionUid = this.getCollectionUidForWrite();

    // Auto-inject collection_uid onto facts that don't already have one
    const enrichedFacts = collectionUid != null
      ? facts.map(f => f.collection_uid != null ? f : { ...f, collection_uid: collectionUid })
      : facts;

    this.debug('Submitting batch of', enrichedFacts.length, 'facts');

    const result = await this.portal.submitBatch(token, enrichedFacts);

    this.debug('Batch submission result:', result);
    return result;
  }

  /**
   * STATE MANAGEMENT OPERATIONS
   *
   * Domain-specific operations that compose core primitives for state management.
   * Handles both qualified and quantified aspects.
   */

  /**
   * Create empty state entity (kind 790123)
   * No data parameter - aspects added separately via createAspect and addAspectToEntity
   *
   * @param name - Name for the state entity
   * @returns UID of newly created state
   *
   * @example
   * const stateUid = await sdk.createState('California');
   */
  async createState(name: string): Promise<number> {
    return await this.instantiateKind(790123, name);
  }

  /**
   * Create aspect entity using scaffold/persist pattern (OSM)
   * Handles both qualified and quantified aspects
   *
   * Uses bidirectional semantic transformation via specs rather than manual fact construction.
   * This aligns with Relica's core OSM (Object Semantic Mapping) architecture.
   *
   * @param aspectKindUid - UID of aspect kind (width, color, displacement, etc.)
   * @param data - Aspect data
   *   - For quantified: { value: any, scalarKind?: number, unit?: number, name?: string }
   *   - For qualified: { qualification: number, name?: string }
   * @returns UID of newly created aspect
   *
   * @example
   * // Quantified aspect with scalar kind and unit (width = 10 cm)
   * const widthUid = await sdk.createAspect(550464, {
   *   value: 10,
   *   scalarKind: 928234, // rational number with two decimals
   *   unit: 920245        // cm
   * });
   *
   * @example
   * // Qualified aspect (color = green)
   * const colorUid = await sdk.createAspect(123456, { qualification: 789 });
   *
   * @example
   * // Unit-less quantified aspect
   * const countUid = await sdk.createAspect(550464, { value: 42 });
   */
  async createAspect(
    aspectKindUid: number,
    data: {
      value?: any;           // For quantified aspects
      scalarKind?: number;   // Scalar kind UID (rational number, integer, etc.)
      unit?: number;         // Unit UID for uom_uid field
      unitName?: string;     // Unit name for uom_name field
      qualification?: number; // For qualified aspects
      name?: string;         // Optional aspect name
    }
  ): Promise<number> {
    const token = this.ensureToken();

    // Determine aspect type
    const isQuantified = data.value !== undefined;
    const isQualified = !isQuantified && data.qualification !== undefined;

    // For quantified aspects with a scalar kind, try to find an existing
    // number entity (qualification of the scalar kind) before creating one.
    // In Gellish, numbers like "120.00" are entities qualified as
    // "rational number with two decimals" (928234). Reusing existing
    // number entities avoids creating duplicates in the KG.
    let existingValueUid: number | undefined;
    let formattedValue: string | undefined;

    if (isQuantified && data.scalarKind !== undefined) {
      formattedValue = formatNumericValue(data.value, data.scalarKind);
      existingValueUid = await this.findExistingNumberEntity(
        token,
        data.scalarKind,
        formattedValue
      );
      this.debug('Value lookup:', { formattedValue, existingValueUid });
    }

    // Scaffold the aspect entity.
    // If we found an existing value entity, scaffold WITHOUT value
    // (we'll link via relateEntities). Same approach as qualifications.
    // Inlined from the former QUANTIFIED_ASPECT_SPEC.
    const runtimeSpec: any = {
      _type: [1225, aspectKindUid], // IS_CLASSIFIED_AS + aspect kind
      name: { _field: 'lh_object_name' },
    };

    if (isQuantified && !existingValueUid) {
      // Need to scaffold a new value entity
      const valueName = formattedValue ?? String(data.value);
      if (data.scalarKind !== undefined) {
        runtimeSpec.value = {
          _via: 5025, // HAS_ON_SCALE_AS_VALUE
          name: { _field: 'rh_object_name' },
          _type: [1726, data.scalarKind], // IS_A_QUALIFICATION_OF + scalar kind
          uom_name: { _field: 'uom_name' },
          uom_uid: { _field: 'uom_uid' },
        };
      } else {
        runtimeSpec.value = {
          _via: 5025,
          name: { _field: 'rh_object_name' },
          uom_name: { _field: 'uom_name' },
          uom_uid: { _field: 'uom_uid' },
        };
      }
    } else {
      // Existing value entity found, or qualified/bare — no value in scaffold
      delete runtimeSpec.value;
    }

    // Build payload
    const payload: any = {
      _uid: 1,
      name: data.name || `aspect-${aspectKindUid}`,
    };

    if (isQuantified && !existingValueUid) {
      payload.value = {
        _uid: 2,
        name: formattedValue ?? String(data.value),
      };
      if (data.unit !== undefined) {
        payload.value.uom_uid = data.unit;
        if (data.unitName) {
          payload.value.uom_name = data.unitName;
        }
      }
    }

    this.debug('Creating aspect with spec:', JSON.stringify(runtimeSpec, null, 2));
    this.debug('Payload:', JSON.stringify(payload, null, 2));

    // Scaffold + persist the aspect entity
    const scaffoldResponse = await this.portal.modelScaffold(token, runtimeSpec, payload);

    if (!scaffoldResponse.success) {
      throw new Error(`Aspect scaffold failed: ${scaffoldResponse.error}`);
    }

    this.debug('Scaffold facts count:', scaffoldResponse.data.facts?.length);

    // Stamp collection_uid onto scaffolded facts before persist
    const collectionUid = this.getCollectionUidForWrite();
    const factsToPresist = collectionUid != null
      ? scaffoldResponse.data.facts.map((f: any) => ({ ...f, collection_uid: collectionUid }))
      : scaffoldResponse.data.facts;

    const persistResponse = await this.portal.modelPersist(token, factsToPresist);

    this.debug('Persist response:', JSON.stringify(persistResponse, null, 2));

    if (!persistResponse.success) {
      throw new Error(`Aspect persist failed: ${persistResponse.error}`);
    }

    const rawAspectUid = persistResponse.data?.created?.[0]?.lh_object_uid;
    if (rawAspectUid === undefined || rawAspectUid === null) {
      throw new Error('Failed to get aspect UID after creation');
    }
    const aspectUid = Number(rawAspectUid);
    this.debug('Created aspect UID:', aspectUid);

    // Post-scaffold relations for existing entities
    if (isQuantified && existingValueUid) {
      // Link aspect to existing number entity via HAS_ON_SCALE_AS_VALUE (5025)
      await this.relateEntities(aspectUid, 5025, existingValueUid);
    }

    if (isQualified) {
      // Link aspect to existing qualification entity via IS_QUALIFIED_AS (5020)
      await this.relateEntities(aspectUid, 5020, data.qualification!);
    }

    return aspectUid;
  }

  /**
   * Search for an existing number entity that is a qualification of the given scalar kind.
   *
   * In Gellish, numeric values are entities — e.g. "120.00" is a qualification of
   * "rational number with two decimals" (928234). This avoids creating duplicate
   * number entities when the same value is used across multiple aspects.
   *
   * @param token - Auth token
   * @param scalarKindUid - Scalar kind UID (e.g. 928234 for rational, 920005 for integer)
   * @param formattedValue - The formatted value string to search for (e.g. "120.00")
   * @returns UID of existing number entity, or undefined if not found
   */
  private async findExistingNumberEntity(
    token: string,
    scalarKindUid: number,
    formattedValue: string
  ): Promise<number | undefined> {
    // GEL query: find qualifications of this scalar kind, filtered by name
    const query = `?1 > 1726 > ${scalarKindUid}`;

    try {
      const response = await this.portal.queryExecute(
        token,
        query,
        {
          page: 1,
          pageSize: 10,
          filterOptions: {
            search: {
              field: 'lh_object_name',
              term: formattedValue,
              mode: 'prefix',
            },
          },
        }
      );

      const facts = response.data?.facts || [];

      if (!response.success || !Array.isArray(facts) || facts.length === 0) {
        return undefined;
      }

      // Look for an exact match in the results
      const match = facts.find(
        (f: any) => String(f.lh_object_name).trim() === formattedValue
      );

      return match ? Number(match.lh_object_uid) : undefined;
    } catch (e) {
      this.debug('Number entity lookup failed (will create new):', e);
      return undefined;
    }
  }

  /**
   * Link aspect to entity via 1727 relation
   * Generic operation - works with any entity type
   *
   * @param entityUid - UID of entity (state, block, etc.)
   * @param aspectUid - UID of aspect to add
   * @returns Fact UID
   *
   * @example
   * await sdk.addAspectToEntity(stateUid, widthUid);
   */
  async addAspectToEntity(
    entityUid: number,
    aspectUid: number
  ): Promise<number> {
    return await this.relateEntities(entityUid, 1727, aspectUid);
  }

  /**
   * Create state succession via 1199 relation
   * Establishes temporal sequence: oldState → newState
   *
   * @param oldStateUid - UID of predecessor state
   * @param newStateUid - UID of successor state
   * @returns Fact UID
   *
   * @example
   * await sdk.succeedState(oldStateUid, newStateUid);
   */
  async succeedState(
    oldStateUid: number,
    newStateUid: number
  ): Promise<number> {
    return await this.relateEntities(oldStateUid, IS_CHANGED_INTO, newStateUid);
  }

  /**
   * Subscribe to all entities of a kind
   */
  subscribeToKind(kindUid: number, callback: (event: EntityEvent) => void): UnsubscribeFn {
    // Subscribe to all entity changes, filter by kind
    return this.pubsub.subscribe('entity:all', async (event) => {
      try {
        // Check if entity is of the requested kind
        const entity = await this.get(event.entityUid);
        if (entity._taxonomy?.includes(kindUid)) {
          callback(event);
        }
      } catch (error) {
        // Entity might have been deleted, ignore
      }
    });
  }

  /**
   * Translate command to Portal operations
   */
  private translateCommand(command: EntityCommand, token: string): PortalOperation[] {
    // This is a simplified version - real implementation would be more comprehensive
    switch (command.type) {
      case 'occurrence.addParticipant':
        return [{
          type: 'occurrence.addParticipant',
          token,
          occurrenceUid: command.entityUid,
          participantUid: command.args.participantUid
        }];

      case 'occurrence.removeParticipant':
        return [{
          type: 'occurrence.removeParticipant',
          token,
          occurrenceUid: command.entityUid,
          participantUid: command.args.participantUid
        }];

      case 'occurrence.create':
        return [{
          type: 'occurrence.create',
          token,
          name: command.args.name,
          kindUid: command.args.kindUid
        }];

      // SET_PERIOD is a deprecated alias that routes to the new
      // setOccurrencePeriod primitive. Accepts both {beginMs,endMs} (new
      // shape) and legacy {startMs,endMs}.
      case 'occurrence.setPeriod':
      case 'occurrence.setOccurrencePeriod':
        return [{
          type: 'occurrence.setOccurrencePeriod',
          token,
          occurrenceUid: command.entityUid,
          beginMs: command.args.beginMs ?? command.args.startMs,
          endMs: command.args.endMs
        }];

      // SET_POINT_IN_TIME is a deprecated alias that routes to the new
      // setOccurrencePoint primitive. Accepts both {atMs} (new shape) and
      // legacy {timeMs}.
      case 'occurrence.setPointInTime':
      case 'occurrence.setOccurrencePoint':
        return [{
          type: 'occurrence.setOccurrencePoint',
          token,
          occurrenceUid: command.entityUid,
          atMs: command.args.atMs ?? command.args.timeMs
        }];

      case 'occurrence.addInvolvement':
        return [{
          type: 'occurrence.addInvolvement',
          token,
          occurrenceUid: command.entityUid,
          objectUid: command.args.objectUid,
          involvementRelUid: command.args.involvementRelUid
        }];

      case 'occurrence.removeInvolvement':
        return [{
          type: 'occurrence.removeInvolvement',
          token,
          occurrenceUid: command.entityUid,
          objectUid: command.args.objectUid,
          involvementRelUid: command.args.involvementRelUid
        }];

      case 'occurrence.updateInformation':
        return [{
          type: 'updateInformation',
          token,
          entityUid: command.entityUid,
          note: command.args.note
        }];

      case 'entity.setName':
        return [{
          type: 'setName',
          token,
          entityUid: command.entityUid,
          name: command.args.name
        }];

      case 'entity.createState':
        return [{
          type: 'createAndAssociateState',
          token,
          entityUid: command.entityUid
        }];

      case 'entity.addAspectToEntity':
        return [{
          type: 'addAspectToEntity',
          token,
          entityUid: command.entityUid,
          aspectUid: command.args.aspectUid
        }];

      case 'state.succeedWith':
        return [{
          type: 'succeedState',
          token,
          oldStateUid: command.entityUid,
          newStateUid: command.args.newStateUid
        }];

      case 'physicalObject.connect':
        return [{
          type: 'physicalObject.connect',
          token,
          entityUid: command.entityUid,
          targetUid: command.args.targetUid
        }];

      case 'physicalObject.disconnect':
        return [{
          type: 'physicalObject.disconnect',
          token,
          entityUid: command.entityUid,
          targetUid: command.args.targetUid
        }];

      case 'physicalObject.putIn':
        return [{
          type: 'physicalObject.putIn',
          token,
          itemUid: command.args.itemUid,
          containerUid: command.args.containerUid
        }];

      case 'physicalObject.takeOut':
        return [{
          type: 'physicalObject.takeOut',
          token,
          itemUid: command.args.itemUid,
          containerUid: command.args.containerUid
        }];

      case 'physicalObject.setLocation':
        // setLocation replaces existing locations: first unlocate, then locate
        return [
          {
            type: 'physicalObject.unlocate',
            token,
            objectUid: command.entityUid
          },
          {
            type: 'physicalObject.locate',
            token,
            objectUid: command.entityUid,
            locatorUid: command.args.locationUid
          }
        ];

      case 'physicalObject.unlocate':
        return [{
          type: 'physicalObject.unlocate',
          token,
          objectUid: command.entityUid
        }];

      case 'physicalObject.removeFromLocation':
        return [{
          type: 'physicalObject.removeFromLocation',
          token,
          objectUid: command.entityUid,
          locationUid: command.args.locationUid
        }];

      case 'physicalObject.addPart':
        return [{
          type: 'physicalObject.addPart',
          token,
          wholeUid: command.entityUid,
          partUid: command.args.partUid
        }];

      case 'physicalObject.removePart':
        return [{
          type: 'physicalObject.removePart',
          token,
          wholeUid: command.entityUid,
          partUid: command.args.partUid
        }];

      case 'physicalObject.addAspect':
        return [{
          type: 'physicalObject.addAspect',
          token,
          objectUid: command.entityUid,
          aspectKindUid: command.args.aspectKindUid,
          data: command.args.data
        }];

      case 'physicalObject.removeAspect':
        return [{
          type: 'physicalObject.removeAspect',
          token,
          ownerUid: command.entityUid,
          aspectUid: command.args.aspectUid
        }];

      case 'state.addAspectKind':
        return [{
          type: 'state.addAspectKind',
          token,
          stateUid: command.entityUid,
          aspectKindUid: command.args.aspectKindUid,
          data: command.args.data
        }];

      case 'state.removeAspect':
        return [{
          type: 'state.removeAspect',
          token,
          ownerUid: command.entityUid,
          aspectUid: command.args.aspectUid
        }];

      case 'physicalObject.enterState':
        return [{
          type: 'physicalObject.enterState',
          token,
          poUid: command.entityUid,
          stateKindUid: command.args.stateKindUid,
          beginAtMs: command.args.beginAtMs
        }];

      case 'state.transitionState':
        return [{
          type: 'state.transitionState',
          token,
          fromStateUid: command.entityUid,
          toStateUid: command.args.toStateUid,
          viaOccurrenceUid: command.args.viaOccurrenceUid,
          atMs: command.args.atMs
        }];

      case 'state.exitState':
        return [{
          type: 'state.exitState',
          token,
          stateUid: command.entityUid,
          atMs: command.args.atMs,
          viaOccurrenceUid: command.args.viaOccurrenceUid
        }];

      case 'occurrence.setBegin':
        return [{
          type: 'occurrence.setBegin',
          token,
          uid: command.entityUid,
          atMs: command.args.atMs
        }];

      case 'occurrence.setEnd':
        return [{
          type: 'occurrence.setEnd',
          token,
          uid: command.entityUid,
          atMs: command.args.atMs
        }];

      default:
        throw new Error(`Command type '${command.type}' not implemented`);
    }
  }

  /**
   * Execute Portal operation
   * Returns operation result data for commands that need it
   */
  private async executePortalOperation(op: PortalOperation): Promise<any> {
    switch (op.type) {
      case 'relate':
        await this.portal.relate(op.token, op.lhUid, op.relTypeUid, op.rhUid);
        break;

      case 'unrelate':
        await this.portal.unrelate(op.token, op.lhUid, op.relTypeUid, op.rhUid);
        break;

      case 'setName':
        await this.definitions.rename(op.entityUid, op.name);
        break;

      case 'updateInformation':
        await this.updateInformationAspect(op.token, op.entityUid, op.note);
        break;

      case 'createAndAssociateState':
        {
          // Composite operation: create state + associate via IS_IN_STATE
          const stateUid = await this.createState(`State of ${op.entityUid}`);
          await this.relateEntities(op.entityUid, IS_IN_STATE, stateUid);
          return { stateUid };
        }

      case 'addAspectToEntity':
        await this.addAspectToEntity(op.entityUid, op.aspectUid);
        return { success: true };

      case 'succeedState':
        await this.succeedState(op.oldStateUid, op.newStateUid);
        return { success: true };

      case 'physicalObject.connect':
        await this.physicalObjectOps.connect(op.entityUid, op.targetUid);
        return { success: true };

      case 'physicalObject.disconnect':
        return await this.physicalObjectOps.disconnect(op.entityUid, op.targetUid);

      case 'physicalObject.putIn':
        return await this.physicalObjectOps.putIn(op.containerUid, op.itemUid);

      case 'physicalObject.takeOut':
        return await this.physicalObjectOps.takeOut(op.containerUid, op.itemUid);

      case 'physicalObject.locate':
        return await this.physicalObjectOps.locate(op.objectUid, op.locatorUid);

      case 'physicalObject.unlocate':
        await this.physicalObjectOps.unlocate(op.objectUid);
        return { success: true };

      case 'physicalObject.removeFromLocation':
        await this.physicalObjectOps.removeFromLocation(op.objectUid, op.locationUid);
        return { success: true };

      case 'physicalObject.addPart':
        return await this.physicalObjectOps.addPart(op.wholeUid, op.partUid);

      case 'physicalObject.removePart':
        return await this.physicalObjectOps.removePart(op.wholeUid, op.partUid);

      case 'physicalObject.addAspect':
        return await this.physicalObjectOps.addAspect(
          op.objectUid,
          op.aspectKindUid,
          op.data
        );

      case 'physicalObject.removeAspect':
        return await this.physicalObjectOps.removeAspect(op.ownerUid, op.aspectUid);

      case 'state.addAspectKind':
        return await this.states.addAspect(
          op.stateUid,
          op.aspectKindUid,
          op.data
        );

      case 'state.removeAspect':
        return await this.states.removeAspect(op.ownerUid, op.aspectUid);

      case 'physicalObject.enterState':
        if (op.beginAtMs != null) {
          return await this.physicalObjectOps.enterStateAt(
            op.poUid,
            op.stateKindUid,
            op.beginAtMs
          );
        }
        return await this.physicalObjectOps.enterState(op.poUid, op.stateKindUid);

      case 'state.transitionState':
        return await this.states.transitionState(
          op.fromStateUid,
          op.toStateUid,
          op.viaOccurrenceUid,
          op.atMs
        );

      case 'state.exitState':
        return await this.states.exitState(op.stateUid, {
          atMs: op.atMs,
          viaOccurrenceUid: op.viaOccurrenceUid,
        });

      case 'occurrence.setBegin':
        return await this.occurrences.setOccurrenceBegin(op.uid, op.atMs);

      case 'occurrence.setEnd':
        return await this.occurrences.setOccurrenceEnd(op.uid, op.atMs);

      case 'occurrence.create':
        return await this.occurrences.createOccurrence(op.name, op.kindUid);

      case 'occurrence.setOccurrencePeriod':
        return await this.occurrences.setOccurrencePeriod(
          op.occurrenceUid,
          op.beginMs,
          op.endMs
        );

      case 'occurrence.setOccurrencePoint':
        return await this.occurrences.setOccurrencePoint(
          op.occurrenceUid,
          op.atMs
        );

      case 'occurrence.addInvolvement':
        return await this.occurrences.addInvolvement(
          op.occurrenceUid,
          op.objectUid,
          op.involvementRelUid
        );

      case 'occurrence.removeInvolvement':
        await this.occurrences.removeInvolvement(
          op.occurrenceUid,
          op.objectUid,
          op.involvementRelUid
        );
        return { success: true };

      case 'occurrence.addParticipant':
        return await this.occurrences.addParticipant(op.occurrenceUid, op.participantUid);

      case 'occurrence.removeParticipant':
        await this.occurrences.removeParticipant(op.occurrenceUid, op.participantUid);
        return { success: true };

      default:
        throw new Error(`Operation type '${op.type}' not implemented`);
    }
  }

  /**
   * Publish event to pub/sub
   */
  private async publishEvent(event: EntityEvent): Promise<void> {
    // Publish to entity-specific channel
    await this.pubsub.publish(`entity:${event.entityUid}`, event);

    // Publish to global channel
    await this.pubsub.publish('entity:all', event);
  }

  /**
   * Get cache key for entity
   */

  /**
   * Update a simple entity field (like name)
   */

  /**
   * Generic pull-update-persist flow
   * 
   * @deprecated Will be replaced by dedicated method runtime methods.
   * See systema-relica#670 (setPeriod), #671 (setPointInTime),
   * #672 (updateInformation). setName uses `rename` (#185).
   *
   * @param token - User token
   * @param entityUid - Entity to update
   * @param pullSpec - Spec to pull current structure
   * @param scaffoldSpec - Spec to scaffold changes
   * @param buildPayload - Function that builds payload from current data
   */
  private async pullUpdatePersist(
    token: string,
    entityUid: number,
    pullSpec: any,
    scaffoldSpec: any,
    buildPayload: (currentData: any) => any
  ): Promise<void> {
    // Pull current structure
    const pullResponse = await this.portal.modelPull(token, entityUid, pullSpec);

    if (!pullResponse.success) {
      throw new Error(`Pull failed: ${pullResponse.error}`);
    }

    const currentData = this.extractModelPullResult(pullResponse);

    // Build payload with existing UIDs + new values
    const payload = buildPayload(currentData);

    // Scaffold changes
    const scaffoldResponse = await this.portal.modelScaffold(token, scaffoldSpec, payload);

    if (!scaffoldResponse.success) {
      throw new Error(`Scaffold failed: ${scaffoldResponse.error}`);
    }

    this.debug('Scaffold facts count:', scaffoldResponse.data.facts?.length);
    this.debug('Scaffold facts:', JSON.stringify(scaffoldResponse.data.facts, null, 2));

    // Persist
    const persistResponse = await this.portal.modelPersist(token, scaffoldResponse.data.facts);

    if (!persistResponse.success) {
      throw new Error(`Persist failed: ${persistResponse.error}`);
    }

    this.debug('Persist response:', JSON.stringify(persistResponse.data, null, 2));
  }

  /**
   * Update information aspect (note/description)
   */
  private async updateInformationAspect(token: string, entityUid: number, note: string): Promise<void> {
    this.debug('updateInformationAspect called:', { entityUid, note });
    // Inlined information-subspec previously sourced from EVENT_SPEC.information.
    // Only consumed by the deprecated pullUpdatePersist path (#162 retires this).
    const spec = {
      information: {
        _via: 5586,
        _array: true,
        content: { _field: 'rh_object_name' },
        definition: {
          _via: 1726,
          value: { _field: 'full_definition' },
        },
      },
    };

    await this.pullUpdatePersist(
      token,
      entityUid,
      spec,
      spec,
      (currentData) => {
        const currentInfo = currentData?.information || [];
        this.debug('Current info data:', JSON.stringify(currentInfo, null, 2));

        // Use the last information aspect (most recent) instead of first
        // Portal returns all temporal versions, we want the latest
        const latestInfo = currentInfo[currentInfo.length - 1] || currentInfo[0];

        const payload = {
          _uid: entityUid,
          information: [{
            _uid: latestInfo?._uid || 1,
            content: latestInfo?.content?.value || '',
            definition: {
              _uid: latestInfo?.definition?._uid || 2,
              value: note,
            },
          }],
        };
        this.debug('Built payload:', JSON.stringify(payload, null, 2));
        return payload;
      }
    );
    this.debug('updateInformationAspect completed');
  }

  private getCacheKey(uid: number): string {
    const environmentId = this.getEnvironmentContext()?.environmentId;
    const environmentComponent = environmentId
      ? `environment:${environmentId}`
      : this.getEnvironmentScopeComponent();
    return [
      this.getUserIdentityComponent(),
      this.getCollectionScopeComponent(),
      environmentComponent,
      'entity',
      String(uid),
    ].join(':');
  }

  /**
   * Debug logging
   */
  private debug(...args: any[]) {
    if (this.config.debug) {
      console.log('[RelicaBackendSDK]', ...args);
    }
  }
}

/**
 * Portal operation types
 */
interface PortalOperation {
  type: string;
  token: string;
  [key: string]: any;
}
