/**
 * Frontend SDK - Consumer Implementation
 *
 * Provides rich semantic entity objects with domain methods.
 * Communicates with backend SDK via REST + WebSocket.
 */

import {
  EntityConsumer,
  EntityData,
  EntityCommand,
  EntityCommandType,
  CommandResultData,
  EntityEvent,
  UnsubscribeFn,
  CollectionContext,
  SessionContext,
  WebSocketReauthPayload,
  WebSocketReauthAck,
  WEBSOCKET_REAUTH_EVENT,
} from '@corpus-relica/sdk-protocol';
import { SemanticEntity } from './semantic-entity.js';
import { FrontendAspectOperations } from '../domains/aspects/index.js';
import { io } from 'socket.io-client';
import { compareUids, isUid, pathUid } from '@corpus-relica/sdk-protocol';
import type { Uid } from '@corpus-relica/sdk-protocol';

export interface FrontendSDKConfig {
  token: string;
  userId?: string;
  refreshToken?: () => Promise<string>;
  optimisticUpdates?: boolean;
  debug?: boolean;
  staleTTL?: number;
}

interface FrontendSessionState extends FrontendSDKConfig {
  collectionContext?: CollectionContext;
  environmentId?: string;
}

type SessionContextUpdate = Partial<Pick<FrontendSessionState, 'token' | 'userId' | 'collectionContext' | 'environmentId'>>;

export class RelicaFrontendSDK implements EntityConsumer {
  private config: FrontendSessionState;
  private cache: Map<string, SemanticEntity> = new Map();
  private eventHandlers: Set<(entity: SemanticEntity) => void> = new Set();
  private tokenRefreshedHandlers: Set<(token: string) => void> = new Set();
  private authErrorHandlers: Set<(error: Error) => void> = new Set();
  private sessionContextHandlers: Set<(context: SessionContext) => void> = new Set();
  private subscribedEntityUids: Set<Uid> = new Set();
  private subscribedKindUids: Set<Uid> = new Set();
  private refreshInFlight: Promise<string> | null = null;
  private wsClient: WebSocketClient | null = null;
  private tempUidCounter: number = 1;

  /**
   * Aspects domain operations
   *
   * Provides methods for working with aspect kinds and their qualifications.
   *
   * @example
   * ```typescript
   * // Get qualifications for a color aspect kind
   * const colors = await sdk.aspects.getQualificationsForKind(colorKindUid);
   *
   * // Check if an aspect kind is qualified
   * const isQualified = await sdk.aspects.isQualifiedAspect(colorKindUid);
   * ```
   */
  public readonly aspects: FrontendAspectOperations;

  constructor(
    private backendUrl: string,
    config: FrontendSDKConfig
  ) {
    this.assertNoLegacyScopeConfig(config as FrontendSDKConfig & Record<string, unknown>);
    this.config = { ...config };
    this.hydrateSessionContextFromToken(config.token);

    console.log('[RelicaFrontendSDK] Constructor called');
    console.log('[RelicaFrontendSDK] backendUrl:', backendUrl);
    console.log('[RelicaFrontendSDK] typeof window:', typeof window);

    // Initialize domain operations
    this.aspects = new FrontendAspectOperations(
      backendUrl,
      () => this.getHeaders(),
      (input, init) => this.authFetch(input, init)
    );

    // Initialize WebSocket in browser environments
    if (typeof window !== 'undefined') {
      console.log('[RelicaFrontendSDK] Browser environment detected, calling setupWebSocket()');
      this.setupWebSocket();
    } else {
      console.log('[RelicaFrontendSDK] NOT a browser environment, skipping WebSocket setup');
    }
  }

  private assertNoLegacyScopeConfig(config: FrontendSDKConfig & Record<string, unknown>) {
    const hasCollectionContext = Object.prototype.hasOwnProperty.call(config, 'collectionContext');
    const hasEnvironmentId = Object.prototype.hasOwnProperty.call(config, 'environmentId');
    if (!hasCollectionContext && !hasEnvironmentId) {
      return;
    }

    throw new Error(
      '[RelicaFrontendSDK] FrontendSDKConfig.collectionContext and FrontendSDKConfig.environmentId are no longer accepted. ' +
      'Session scope must be token-derived. Use sdk.getSessionContext(), sdk.getVisibleCollections(), ' +
      'sdk.getDefaultCollectionId(), sdk.getEnvironmentId(), sdk.setDefaultCollectionId(), and sdk.switchEnvironment().'
    );
  }

  /**
   * Returns the SDK-managed session context used for request/cache scoping.
   */
  getSessionContext(): SessionContext {
    const collectionContext = this.config.collectionContext;
    if (!collectionContext) {
      throw new Error('Session context is missing collection scope claims');
    }
    const environmentId = this.config.environmentId;
    if (!environmentId) {
      throw new Error('Session context is missing environmentId scope claim');
    }

    return {
      userId: this.config.userId,
      collectionContext: this.cloneCollectionContext(collectionContext)!,
      environmentId,
    };
  }

  /**
   * Returns visible collection IDs from the current session context.
   */
  getVisibleCollections(): Uid[] {
    return [...this.getSessionContext().collectionContext.visibleCollections];
  }

  /**
   * Returns the default collection ID from the current session context.
   */
  getDefaultCollectionId(): Uid {
    return this.getSessionContext().collectionContext.defaultCollectionId;
  }

  /**
   * Returns the active environment ID from the current session context.
   */
  getEnvironmentId(): string {
    return this.getSessionContext().environmentId;
  }

  /**
   * Update active default collection within the current SDK session context.
   */
  setDefaultCollectionId(defaultCollectionId: Uid): SessionContext {
    if (!isUid(defaultCollectionId)) {
      throw new Error('defaultCollectionId must be a UID as text, such as "1000000007"');
    }

    const currentContext = this.getSessionContext().collectionContext;
    if (!currentContext.visibleCollections.includes(defaultCollectionId)) {
      throw new Error('defaultCollectionId must be included in visibleCollections');
    }
    if (currentContext.defaultCollectionId === defaultCollectionId) {
      return this.getSessionContext();
    }

    this.updateSessionContext({
      collectionContext: {
        visibleCollections: [...currentContext.visibleCollections],
        defaultCollectionId,
      },
    });

    return this.getSessionContext();
  }

  /**
   * Switch active environment via backend auth route and apply returned session context.
   */
  async switchEnvironment(
    environmentId: string,
    options?: { refreshToken?: string }
  ): Promise<SessionContext> {
    const trimmedEnvironmentId = environmentId?.trim();
    if (!trimmedEnvironmentId) {
      throw new Error('environmentId is required');
    }

    const payload: Record<string, unknown> = { environmentId: trimmedEnvironmentId };
    if (options?.refreshToken?.trim()) {
      payload.refresh_token = options.refreshToken;
    }

    const response = await this.authFetch(`${this.backendUrl}/auth/switch-environment`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });

    const body = await response.json().catch(() => undefined);
    if (!response.ok || body?.success === false) {
      throw new Error(body?.error || `Failed to switch environment: ${response.statusText}`);
    }

    const nextToken = typeof body?.access_token === 'string' ? body.access_token.trim() : '';
    if (!nextToken) {
      throw new Error('Switch environment response missing access_token');
    }

    this.updateSessionContext({
      token: nextToken,
      userId: this.extractUserIdFromAuthResponse(body),
      collectionContext: this.extractCollectionContextFromAuthResponse(body),
      environmentId: this.extractEnvironmentIdFromAuthResponse(body),
    });
    this.emitTokenRefreshed(nextToken);
    await this.reauthenticateWebSocket();

    return this.getSessionContext();
  }

  /**
   * Update session/auth context in-place.
   *
   * Used by refresh/re-auth flows to replace scope metadata after
   * receiving updated session context from the server.
   */
  updateSessionContext(context: SessionContextUpdate) {
    const normalizedContext = this.normalizeSessionContextUpdate(context);

    const hasUserIdUpdate = Object.prototype.hasOwnProperty.call(normalizedContext, 'userId')
      && normalizedContext.userId !== this.config.userId;
    const hasCollectionUpdate = Object.prototype.hasOwnProperty.call(normalizedContext, 'collectionContext')
      && !this.isCollectionContextEqual(normalizedContext.collectionContext, this.config.collectionContext);
    const hasEnvironmentUpdate = Object.prototype.hasOwnProperty.call(normalizedContext, 'environmentId')
      && normalizedContext.environmentId !== this.config.environmentId;
    const hasScopeChange = hasUserIdUpdate || hasCollectionUpdate || hasEnvironmentUpdate;

    this.config = {
      ...this.config,
      ...normalizedContext,
    };

    if (hasScopeChange) {
      this.clear({ allScopes: true });
      this.emitSessionContextChanged();
    }
  }

  private normalizeSessionContextUpdate(
    context: SessionContextUpdate
  ): SessionContextUpdate {
    const normalizedContext: SessionContextUpdate = {
      ...context,
    };

    if (!Object.prototype.hasOwnProperty.call(context, 'token') || !context.token) {
      return normalizedContext;
    }

    const derivedContext = this.tryParseSessionContextFromToken(context.token, { strictScopeClaims: true });
    if (!derivedContext) {
      return normalizedContext;
    }

    if (derivedContext.userId) {
      normalizedContext.userId = derivedContext.userId;
    }
    normalizedContext.collectionContext = derivedContext.collectionContext;
    normalizedContext.environmentId = derivedContext.environmentId;

    return normalizedContext;
  }

  /**
   * Get rich semantic entity.
   *
   * The backend's resolution layer determines the entity shape from its
   * taxonomy — consumers no longer pass specs.
   *
   * No frontend parity for spec-driven pulls (#170): bespoke multi-hop
   * shapes live on the backend SDK as `sdk.pull(uid, spec)`. Expose a
   * frontend wrapper only when real client-side UX evidence surfaces;
   * doing so preemptively would conflict with the project invariant that
   * new SDK runtime read/write methods land on backend first.
   */
  async get(uid: Uid): Promise<SemanticEntity> {
    const cacheKey = this.getScopedCacheKey(uid);

    // Check local cache first
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;

      // Optionally refresh if stale
      if (this.isStale(cached)) {
        this.debug('Entity stale, refreshing:', uid);
        await cached.refresh();
      }

      return cached;
    }

    this.debug('Fetching entity from backend:', uid);

    const response = await this.authFetch(`${this.backendUrl}/entities/${pathUid(uid)}`, {
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch entity ${uid}: ${response.statusText}`);
    }

    const data: EntityData = await response.json();

    // Wrap in SemanticEntity
    const entity = new SemanticEntity(data, this);

    // Cache it
    this.cache.set(cacheKey, entity);

    // Subscribe to updates via WebSocket
    this.subscribeToEntity(uid);

    return entity;
  }

  /**
   * Query entities by kind.
   */
  async getByKind(kindUid: Uid): Promise<SemanticEntity[]> {
    this.debug('Querying entities of kind:', kindUid);

    const response = await this.authFetch(
      `${this.backendUrl}/entities?kindUid=${pathUid(kindUid)}`,
      { headers: this.getHeaders() }
    );

    if (!response.ok) {
      throw new Error(`Failed to query kind ${kindUid}: ${response.statusText}`);
    }

    const entities: EntityData[] = await response.json();

    // Subscribe to this kind to receive creation events
    this.subscribeToKind(kindUid);

    return entities.map(data => {
      const entity = new SemanticEntity(data, this);
      this.cache.set(this.getScopedCacheKey(data._uid), entity);
      this.subscribeToEntity(data._uid);
      return entity;
    });
  }

  /** Typed alias for `get(uid)`; shape determined by resolution layer. */
  async getPhysicalObject(uid: Uid): Promise<SemanticEntity> {
    return this.get(uid);
  }

  /** Typed alias for `get(uid)`; shape determined by resolution layer. */
  async getOccurrence(uid: Uid): Promise<SemanticEntity> {
    return this.get(uid);
  }

  /** Typed alias for `get(uid)`; shape determined by resolution layer. */
  async getAspect(uid: Uid): Promise<SemanticEntity> {
    return this.get(uid);
  }

  /** Typed alias for `get(uid)`; shape determined by resolution layer. */
  async getRole(uid: Uid): Promise<SemanticEntity> {
    return this.get(uid);
  }

  /** Typed alias for `get(uid)`; shape determined by resolution layer. */
  async getRelation(uid: Uid): Promise<SemanticEntity> {
    return this.get(uid);
  }

  /** Typed alias for `get(uid)`; shape determined by resolution layer. */
  async getState(uid: Uid): Promise<SemanticEntity> {
    return this.get(uid);
  }

  /**
   * Create new entity
   */
  async create(kindUid: Uid, data: any): Promise<SemanticEntity> {
    this.debug('Creating entity of kind:', kindUid);

    const response = await this.authFetch(`${this.backendUrl}/entities`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ kindUid, data })
    });

    if (!response.ok) {
      throw new Error(`Failed to create entity: ${response.statusText}`);
    }

    const entityData: EntityData = await response.json();
    const entity = new SemanticEntity(entityData, this);

    this.cache.set(this.getScopedCacheKey(entity.getUid()), entity);
    this.subscribeToEntity(entity.getUid());

    return entity;
  }

  /**
   * Delete entity
   */
  async delete(uid: Uid | Uid[]): Promise<void> {
    const uids = Array.isArray(uid) ? uid : [uid];

    this.debug('Deleting entities:', uids);

    await this.authFetch(`${this.backendUrl}/entities`, {
      method: 'DELETE',
      headers: this.getHeaders(),
      body: JSON.stringify({ uids })
    });

    // Remove from cache
    uids.forEach(u => this.cache.delete(this.getScopedCacheKey(u)));
  }

  /**
   * Execute command (called internally by entity methods)
   * Returns command result data: the command's `CommandResultData` entry (#193)
   *
   * The host's command endpoint answers the backend's `CommandResult`. A
   * refused command is `{ success: false, error }` with a 2xx status, so it
   * throws like a non-2xx and rolls back (#190). On success this returns
   * `data`; a body that isn't a `CommandResult` is returned as is.
   */
  async executeCommand<T extends EntityCommandType>(
    command: EntityCommand<T>
  ): Promise<CommandResultData[T]> {
    const entity = this.cache.get(this.getScopedCacheKey(command.entityUid));

    // Optimistic update
    if (entity && this.config.optimisticUpdates) {
      entity._markOptimistic();
      this.debug('Optimistic update for:', command.entityUid);
    }

    try {
      const response = await this.authFetch(`${this.backendUrl}/entities/commands`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(command)
      });

      const body = await response.json().catch(() => undefined);
      if (!response.ok || body?.success === false) {
        throw new Error(body?.error || `Command failed: ${response.statusText}`);
      }

      // Command succeeded - wait for WebSocket confirmation
      this.debug('Command executed successfully:', command.type);

      return (typeof body?.success === 'boolean' ? body.data : body) as CommandResultData[T];
    } catch (error) {
      // Command failed - rollback optimistic update
      if (entity) {
        this.debug('Command failed, rolling back:', command.entityUid);
        await entity.refresh();
      }
      throw error;
    }
  }

  /**
   * A placeholder for an optimistic update, until the platform answers the
   * real UID: negative text ("-1", "-2", …), which no UID can be, so it never
   * meets a real thing. It never leaves the client.
   */
  generateTempUid(): Uid {
    return `-${this.tempUidCounter++}`;
  }

  /**
   * Create entity wrapper for testing
   * Internal helper used by tests to create SemanticEntity instances
   */
  _createEntity(data: EntityData): SemanticEntity {
    return new SemanticEntity(data, this);
  }

  /**
   * Register handler for entity updates
   */
  onEntityUpdate(callback: (entity: SemanticEntity) => void): UnsubscribeFn {
    this.eventHandlers.add(callback);
    return () => this.eventHandlers.delete(callback);
  }

  /**
   * Register handler for successful token refresh events.
   */
  onTokenRefreshed(callback: (token: string) => void): UnsubscribeFn {
    this.tokenRefreshedHandlers.add(callback);
    return () => this.tokenRefreshedHandlers.delete(callback);
  }

  /**
   * Register handler for session context changes.
   */
  onSessionContextChanged(callback: (context: SessionContext) => void): UnsubscribeFn {
    this.sessionContextHandlers.add(callback);
    return () => this.sessionContextHandlers.delete(callback);
  }

  /**
   * Register handler for auth lifecycle errors (refresh/re-auth failures).
   */
  onAuthError(callback: (error: Error) => void): UnsubscribeFn {
    this.authErrorHandlers.add(callback);
    return () => this.authErrorHandlers.delete(callback);
  }

  private emitTokenRefreshed(token: string) {
    this.tokenRefreshedHandlers.forEach(handler => handler(token));
  }

  private emitSessionContextChanged() {
    const context = this.getOptionalSessionContext();
    if (!context) {
      return;
    }
    this.sessionContextHandlers.forEach(handler => handler(context));
  }

  private emitAuthError(error: unknown) {
    const normalized = error instanceof Error ? error : new Error(String(error ?? 'Unknown auth error'));
    this.authErrorHandlers.forEach(handler => handler(normalized));
  }

  private async authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const requestInit: RequestInit = {
      ...init,
      headers: this.mergeAuthHeaders(init?.headers),
    };

    const response = await fetch(input, requestInit);
    if (response.status !== 401 || !this.config.refreshToken) {
      return response;
    }

    try {
      await this.refreshTokenWithMutex();
    } catch {
      // Auth error already emitted by refresh lifecycle.
      return response;
    }

    return fetch(input, {
      ...init,
      headers: this.mergeAuthHeaders(init?.headers),
    });
  }

  private headersToObject(headers?: HeadersInit): Record<string, string> {
    if (!headers) {
      return {};
    }

    if (Array.isArray(headers)) {
      return Object.fromEntries(headers.map(([key, value]) => [key, String(value)]));
    }

    if (typeof Headers !== 'undefined' && headers instanceof Headers) {
      const entries: Record<string, string> = {};
      headers.forEach((value, key) => {
        entries[key] = value;
      });
      return entries;
    }

    return Object.entries(headers).reduce<Record<string, string>>((acc, [key, value]) => {
      acc[key] = String(value);
      return acc;
    }, {});
  }

  private mergeAuthHeaders(headers?: HeadersInit): HeadersInit {
    const incomingHeaders = this.headersToObject(headers);
    return {
      ...incomingHeaders,
      ...this.getHeaders(),
    };
  }

  private async refreshTokenWithMutex(): Promise<string> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = this.executeTokenRefresh().finally(() => {
      this.refreshInFlight = null;
    });

    return this.refreshInFlight;
  }

  private async executeTokenRefresh(): Promise<string> {
    if (!this.config.refreshToken) {
      throw new Error('refreshToken callback is not configured');
    }

    try {
      const nextToken = await this.config.refreshToken();
      if (!nextToken || !nextToken.trim()) {
        throw new Error('refreshToken callback returned an empty token');
      }

      this.updateSessionContext({ token: nextToken });
      this.emitTokenRefreshed(nextToken);
      await this.reauthenticateWebSocket();

      return nextToken;
    } catch (error) {
      this.emitAuthError(error);
      throw error;
    }
  }

  private async reauthenticateWebSocket(): Promise<void> {
    if (!this.wsClient) {
      return;
    }

    try {
      const ack = await this.wsClient.reauthenticate(this.getWebSocketAuthPayload());
      if (!ack || ack.success !== true) {
        throw new Error(ack?.error || 'WebSocket re-auth failed');
      }
      if (ack?.collectionContext || ack?.environmentId) {
        this.updateSessionContext({
          collectionContext: ack.collectionContext,
          environmentId: ack.environmentId,
        });
      }
    } catch {
      await this.wsClient.reconnect(this.getWebSocketAuthPayload());
      this.replaySubscriptions();
    }
  }

  /**
   * Setup WebSocket for real-time updates
   */
  private setupWebSocket() {
    console.log('[RelicaFrontendSDK] setupWebSocket called');
    console.log('[RelicaFrontendSDK] backendUrl:', this.backendUrl);
    const wsUrl = this.backendUrl.replace(/^http/, 'ws');
    console.log('[RelicaFrontendSDK] WebSocket URL:', wsUrl);
    console.log('[RelicaFrontendSDK] Token length:', this.config.token.length);
    console.log('[RelicaFrontendSDK] Creating WebSocketClient...');
    this.wsClient = new WebSocketClient(wsUrl, this.getWebSocketAuthPayload());

    this.wsClient.on('entity:created', async (event: EntityEvent) => {
      console.log('[RelicaFrontendSDK] entity:created event received:', event);

      // Fetch the new entity
      const entity = await this.get(event.entityUid);
      console.log('[RelicaFrontendSDK] Fetched created entity:');
      console.log('  - UID:', entity.getUid());
      console.log('  - _kindUid:', entity._data._kindUid);
      console.log('  - _taxonomy:', entity._data._taxonomy);
      console.log('  - Full _data:', entity._data);

      // Notify handlers
      console.log('[RelicaFrontendSDK] Notifying', this.eventHandlers.size, 'handlers');
      this.eventHandlers.forEach(handler => handler(entity));
    });

    this.wsClient.on('entity:updated', async (event: EntityEvent) => {
      this.debug('Entity updated via WebSocket:', event.entityUid);

      const entity = this.cache.get(this.getScopedCacheKey(event.entityUid));
      if (entity) {
        await entity.refresh();

        // Notify handlers
        this.eventHandlers.forEach(handler => handler(entity));
      }
    });

    this.wsClient.on('entity:deleted', (event: EntityEvent) => {
      this.debug('Entity deleted via WebSocket:', event.entityUid);
      this.cache.delete(this.getScopedCacheKey(event.entityUid));
    });
  }

  /**
   * Subscribe to entity updates via WebSocket
   */
  private subscribeToEntity(uid: Uid) {
    this.subscribedEntityUids.add(uid);
    if (this.wsClient) {
      this.wsClient.send('subscribe', { entityUid: uid });
    }
  }

  /**
   * Subscribe to kind updates via WebSocket
   */
  private subscribeToKind(kindUid: Uid) {
    this.subscribedKindUids.add(kindUid);
    console.log('[RelicaFrontendSDK] subscribeToKind called for kind:', kindUid);
    if (this.wsClient) {
      console.log('[RelicaFrontendSDK] Sending subscribeToKind message to WebSocket');
      this.wsClient.send('subscribeToKind', { kindUid });
    } else {
      console.log('[RelicaFrontendSDK] WARNING: wsClient is null, cannot subscribe to kind');
    }
  }

  private replaySubscriptions() {
    const wsClient = this.wsClient;
    if (!wsClient) {
      return;
    }

    this.subscribedEntityUids.forEach(entityUid => {
      wsClient.send('subscribe', { entityUid });
    });
    this.subscribedKindUids.forEach(kindUid => {
      wsClient.send('subscribeToKind', { kindUid });
    });
  }

  /**
   * Get HTTP headers
   */
  private getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.config.token}`
    };

    const sessionContext = this.getOptionalSessionContext();
    if (sessionContext) {
      headers['x-environment-id'] = sessionContext.environmentId;
    }

    return headers;
  }

  /**
   * Clear cached entities.
   *
   * Default behavior clears only the active scope. Pass `allScopes: true`
   * to clear all cached scopes.
   */
  clear(options?: { allScopes?: boolean }) {
    if (options?.allScopes) {
      this.cache.clear();
      return;
    }

    const scopePrefix = this.getCurrentScopePrefix();
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${scopePrefix}:entity:`)) {
        this.cache.delete(key);
      }
    }
  }

  private getUserIdentityComponent(): string {
    if (this.config.userId) {
      return `user:${this.config.userId}`;
    }
    return `token:${this.hashValue(this.config.token)}`;
  }

  private getCollectionScopeComponent(): string {
    const sessionContext = this.getOptionalSessionContext();
    if (!sessionContext) {
      return 'collection:none';
    }

    if (isUid(sessionContext.collectionContext.defaultCollectionId)) {
      return `collection:default:${sessionContext.collectionContext.defaultCollectionId}`;
    }

    const normalizedVisibleCollections = [...sessionContext.collectionContext.visibleCollections]
      .sort(compareUids)
      .join(',');
    return `collection:visible:${this.hashValue(normalizedVisibleCollections)}`;
  }

  private getEnvironmentScopeComponent(): string {
    const sessionContext = this.getOptionalSessionContext();
    if (!sessionContext) {
      return 'environment:none';
    }
    return `environment:${sessionContext.environmentId}`;
  }

  private getCurrentScopePrefix(): string {
    return [
      this.getUserIdentityComponent(),
      this.getCollectionScopeComponent(),
      this.getEnvironmentScopeComponent(),
    ].join(':');
  }

  private getScopedCacheKey(uid: Uid): string {
    return `${this.getCurrentScopePrefix()}:entity:${uid}`;
  }

  private hashValue(value: string): string {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
      hash = ((hash << 5) - hash) + value.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16);
  }

  private getWebSocketAuthPayload(): WebSocketReauthPayload {
    const payload: WebSocketReauthPayload = {
      access_token: this.config.token,
    };

    const sessionContext = this.getOptionalSessionContext();
    if (sessionContext) {
      payload.defaultCollectionId = sessionContext.collectionContext.defaultCollectionId;
      payload.visibleCollections = sessionContext.collectionContext.visibleCollections;
      payload.environmentId = sessionContext.environmentId;
    }

    return payload;
  }

  private hydrateSessionContextFromToken(token: string) {
    const derivedContext = this.tryParseSessionContextFromToken(token, { strictScopeClaims: true });
    if (!derivedContext) {
      return;
    }

    this.config = {
      ...this.config,
      userId: derivedContext.userId ?? this.config.userId,
      collectionContext: derivedContext.collectionContext,
      environmentId: derivedContext.environmentId,
    };
  }

  private tryParseSessionContextFromToken(
    token: string,
    options?: { strictScopeClaims?: boolean }
  ): SessionContext | null {
    if (!token || typeof token !== 'string') {
      return null;
    }

    const segments = token.split('.');
    if (segments.length !== 3) {
      return null;
    }

    let payload: Record<string, unknown>;
    try {
      const payloadJson = this.decodeBase64Url(segments[1]);
      const parsed = JSON.parse(payloadJson);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      return null;
    }

    const hasAnyScopeClaim = (
      Object.prototype.hasOwnProperty.call(payload, 'defaultCollectionId')
      || Object.prototype.hasOwnProperty.call(payload, 'visibleCollections')
      || Object.prototype.hasOwnProperty.call(payload, 'environmentId')
    );

    const defaultCollectionId = this.parseCollectionUid(payload.defaultCollectionId);
    const visibleCollections = this.parseVisibleCollections(payload.visibleCollections);
    const environmentId = this.parseOptionalStringClaim(payload.environmentId);
    const hasValidCollectionScope = (
      defaultCollectionId != null
      && !!visibleCollections
      && visibleCollections.includes(defaultCollectionId)
    );

    if (options?.strictScopeClaims && hasAnyScopeClaim) {
      if (!hasValidCollectionScope) {
        throw new Error(
          'User authentication token missing valid collection scope claims (defaultCollectionId/visibleCollections)'
        );
      }
      if (!environmentId) {
        throw new Error('User authentication token missing valid environmentId scope claim');
      }
    }

    if (!hasValidCollectionScope || !environmentId) {
      return null;
    }

    const userId = this.parseOptionalStringClaim(payload.userId) ?? this.parseOptionalStringClaim(payload.sub);

    return {
      userId,
      collectionContext: {
        defaultCollectionId,
        visibleCollections,
      },
      environmentId,
    };
  }

  private decodeBase64Url(base64Url: string): string {
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');

    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }

    const globalBuffer = (globalThis as any).Buffer;
    if (globalBuffer?.from) {
      return globalBuffer.from(padded, 'base64').toString('utf8');
    }

    throw new Error('No base64 decoder available');
  }

  /** A collection UID from a token claim or a login answer: UID text, else nothing. */
  private parseCollectionUid(value: unknown): Uid | undefined {
    return isUid(value) ? value : undefined;
  }

  private parseVisibleCollections(value: unknown): Uid[] | undefined {
    if (!Array.isArray(value) || value.length === 0) {
      return undefined;
    }

    const parsed = value
      .map(item => this.parseCollectionUid(item))
      .filter((item): item is Uid => item !== undefined);
    if (parsed.length === 0) {
      return undefined;
    }

    return [...new Set(parsed)];
  }

  private parseOptionalStringClaim(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const trimmedValue = value.trim();
    return trimmedValue ? trimmedValue : undefined;
  }

  private extractUserIdFromAuthResponse(responseBody: any): string | undefined {
    const candidate = responseBody?.user?.userId ?? responseBody?.user?.id ?? responseBody?.userId;
    if (candidate == null) {
      return undefined;
    }
    return String(candidate);
  }

  private extractCollectionContextFromAuthResponse(responseBody: any): CollectionContext | undefined {
    const defaultCollectionId = this.parseCollectionUid(responseBody?.defaultCollectionId);
    const visibleCollections = this.parseVisibleCollections(responseBody?.visibleCollections);
    if (defaultCollectionId == null || !visibleCollections || !visibleCollections.includes(defaultCollectionId)) {
      return undefined;
    }

    return {
      defaultCollectionId,
      visibleCollections,
    };
  }

  private extractEnvironmentIdFromAuthResponse(responseBody: any): string | undefined {
    return this.parseOptionalStringClaim(responseBody?.environmentId);
  }

  private cloneCollectionContext(context: CollectionContext | undefined): CollectionContext | undefined {
    if (!context) {
      return undefined;
    }
    return {
      defaultCollectionId: context.defaultCollectionId,
      visibleCollections: [...context.visibleCollections],
    };
  }

  private getOptionalSessionContext(): SessionContext | undefined {
    const collectionContext = this.config.collectionContext;
    const environmentId = this.config.environmentId;
    if (!collectionContext || !environmentId) {
      return undefined;
    }

    return {
      userId: this.config.userId,
      collectionContext: this.cloneCollectionContext(collectionContext)!,
      environmentId,
    };
  }

  private isCollectionContextEqual(
    a: CollectionContext | undefined,
    b: CollectionContext | undefined
  ): boolean {
    if (!a && !b) {
      return true;
    }
    if (!a || !b) {
      return false;
    }
    if (a.defaultCollectionId !== b.defaultCollectionId) {
      return false;
    }

    const aVisible = [...a.visibleCollections].sort(compareUids);
    const bVisible = [...b.visibleCollections].sort(compareUids);
    if (aVisible.length !== bVisible.length) {
      return false;
    }
    return aVisible.every((value, idx) => value === bVisible[idx]);
  }

  /**
   * Check if entity is stale
   */
  private isStale(entity: SemanticEntity): boolean {
    const age = Date.now() - entity._lastFetched;
    return age > (this.config.staleTTL || 60000); // 1 min default
  }

  /**
   * Debug logging
   */
  private debug(...args: any[]) {
    if (this.config.debug) {
      console.log('[RelicaFrontendSDK]', ...args);
    }
  }
}

/**
 * Socket.io client wrapper (backend uses socket.io, not raw WebSocket)
 */
class WebSocketClient {
  private socket: any = null;
  private handlers: Map<string, Set<Function>> = new Map();
  private messageQueue: Array<{ event: string; data: any }> = [];

  constructor(
    private url: string,
    private authPayload: WebSocketReauthPayload
  ) {
    console.log('[WebSocketClient] Constructor called');
    console.log('[WebSocketClient] URL:', this.url);
    console.log('[WebSocketClient] access_token present:', !!this.authPayload.access_token);
    this.connect();
  }

  private connect() {
    console.log('[WebSocketClient] connect() called, creating socket.io connection');
    console.log('[WebSocketClient] io function available:', typeof io);
    this.socket = io(this.url, {
      auth: this.authPayload,
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 3000,
    });
    console.log('[WebSocketClient] Socket created:', !!this.socket);

    this.socket.on('connect', () => {
      console.log('[WebSocket] Connected');

      // Flush queued messages
      while (this.messageQueue.length > 0) {
        const msg = this.messageQueue.shift()!;
        console.log('[WebSocket] Sending queued message:', msg.event, msg.data);
        this.socket.emit(msg.event, msg.data);
      }
    });

    // Catch-all listener to see ALL events from server
    this.socket.onAny((eventName: string, ...args: any[]) => {
      console.log('[WebSocketClient] Received event from server:', eventName, 'args:', args);
    });

    this.socket.on('disconnect', () => {
      console.log('[WebSocket] Disconnected');
    });

    this.socket.on('error', (error: any) => {
      console.error('[WebSocket] Error:', error);
    });

    // Listen for entity events
    this.socket.on('entity:created', (event: any) => {
      console.log('[WebSocketClient] Received entity:created from server:', event);
      this.emit('entity:created', event);
    });

    this.socket.on('entity:updated', (event: any) => {
      console.log('[WebSocketClient] Received entity:updated from server:', event);
      this.emit('entity:updated', event);
    });

    this.socket.on('entity:deleted', (event: any) => {
      console.log('[WebSocketClient] Received entity:deleted from server:', event);
      this.emit('entity:deleted', event);
    });
  }

  private emit(type: string, data: any) {
    const handlers = this.handlers.get(type);
    if (handlers) {
      handlers.forEach(h => h(data));
    }
  }

  send(event: string, data: any) {
    console.log('[WebSocketClient] send() called - event:', event, 'data:', data, 'connected:', this.socket?.connected);
    if (this.socket?.connected) {
      console.log('[WebSocketClient] Socket connected, emitting:', event, data);
      this.socket.emit(event, data);
    } else {
      console.log('[WebSocketClient] Socket NOT connected, queueing message:', event, data);
      this.messageQueue.push({ event, data });
    }
  }

  on(event: string, handler: Function) {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
  }

  async reauthenticate(authPayload: WebSocketReauthPayload): Promise<WebSocketReauthAck | undefined> {
    this.authPayload = authPayload;

    if (!this.socket) {
      throw new Error('WebSocket not initialized');
    }
    if (!this.socket.connected) {
      throw new Error('WebSocket is not connected');
    }

    return new Promise<WebSocketReauthAck | undefined>((resolve, reject) => {
      const timeoutMs = 5000;
      let settled = false;
      let timeout: ReturnType<typeof setTimeout>;

      const cleanup = () => {
        if (this.socket?.off) {
          this.socket.off('auth:reauth:ack', onAckEvent);
        }
      };

      const settle = (fn: () => void) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timeout);
        cleanup();
        fn();
      };

      const onAckEvent = (ack: WebSocketReauthAck) => {
        settle(() => {
          if (!ack || ack.success !== true) {
            reject(new Error(ack?.error || 'WebSocket re-auth failed'));
            return;
          }
          resolve(ack);
        });
      };

      if (this.socket?.on) {
        this.socket.on('auth:reauth:ack', onAckEvent);
      }

      timeout = setTimeout(() => {
        settle(() => reject(new Error('WebSocket re-auth timed out')));
      }, timeoutMs);

      try {
        this.socket.emit(
          WEBSOCKET_REAUTH_EVENT,
          authPayload,
          (ack?: WebSocketReauthAck) => {
            settle(() => {
              if (!ack || ack.success !== true) {
                reject(new Error(ack?.error || 'WebSocket re-auth failed'));
                return;
              }
              resolve(ack);
            });
          }
        );
      } catch (error) {
        settle(() => reject(error instanceof Error ? error : new Error(String(error))));
      }
    });
  }

  async reconnect(authPayload?: WebSocketReauthPayload): Promise<void> {
    if (authPayload) {
      this.authPayload = authPayload;
    }

    if (this.socket) {
      this.socket.disconnect();
    }

    this.connect();
  }
}
