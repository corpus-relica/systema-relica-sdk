/**
 * Portal API Client
 *
 * Concrete HTTP client for Portal API operations.
 * Framework-agnostic implementation using axios.
 */

import axios, { AxiosInstance, AxiosResponse } from 'axios';
import {
  Fact,
  FactBatchResult,
  AuthenticationError,
  MethodInvokeOptions,
  MethodInvokeResult,
  MethodRuntimeUnavailableError,
  MethodInvokeError,
  PortalRequestError,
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
import type {
  BackendAuthLoginInput,
  BackendAuthLogoutInput,
  BackendAuthRefreshInput,
  BackendAuthSwitchEnvironmentInput,
  PortalRequestContext,
} from '../core/backend-sdk';
import { pathUid } from '@corpus-relica/sdk-protocol';
import type { Uid } from '@corpus-relica/sdk-protocol';

/**
 * A Portal answer. On failure `error` is the reason, `statusCode` the HTTP
 * status when Portal answered, and `data` Portal's whole failure body (a
 * refusal may carry more than its reason).
 */
export interface PortalResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  statusCode?: number;
}

/**
 * The reason in a Portal failure body: `message` (joined when it's a
 * ValidationPipe list), else `error`, else the body itself when it's text.
 */
export function reasonOf(body: unknown): string | undefined {
  if (typeof body === 'string') {
    return body || undefined;
  }
  if (!body || typeof body !== 'object') {
    return undefined;
  }
  const { message, error } = body as { message?: unknown; error?: unknown };
  const text = Array.isArray(message) ? message.join('; ') : message;
  if (typeof text === 'string' && text) {
    return text;
  }
  return typeof error === 'string' && error ? error : undefined;
}

/**
 * How long a dry run or a script call may take. Portal gives up after 120 s
 * and answers (a script commit then as `refused: timeout`); the client
 * waits until nginx's 150 s so it hears that answer rather than guessing.
 */
export const SCRIPT_TIMEOUT_MS = 150_000;

/** The body's `collectionUid`, only when one is given. */
function collectionOf(options?: MethodInvokeOptions): { collectionUid?: Uid } {
  return options?.collectionUid != null ? { collectionUid: options.collectionUid } : {};
}

/**
 * A successful answer's data, or a `PortalRequestError` carrying the status
 * and Portal's whole answer.
 */
function dataOrThrow<T>(response: PortalResponse<T>, what: string): T {
  if (!response.success) {
    throw new PortalRequestError(`${what} failed: ${response.error}`, response.statusCode, response.data);
  }
  return response.data as T;
}

function confirmQuery(options?: CollectionRemoveOptions): string {
  return options?.confirmReferences ? '?confirmReferences=true' : '';
}

/**
 * GET /generalSearch/hybrid's query string. The filter goes as JSON, which
 * Portal reads as readily as `filter[type]=…` brackets.
 */
export function searchParamsOf(query: string, options: SearchOptions = {}): string {
  const params = new URLSearchParams({ query });
  if (options.filter) params.set('filter', JSON.stringify(options.filter));
  if (options.valuesOf != null) params.set('valuesOf', String(options.valuesOf));
  if (options.collectionUid != null) params.set('collectionUID', String(options.collectionUid));
  if (options.limit != null) params.set('limit', String(options.limit));
  if (options.vectors != null) params.set('vectors', String(options.vectors));
  return params.toString();
}

/**
 * Read a 2xx answer through Portal's own envelope.
 *
 * - `{ success: false, … }` is a failure, whatever the status (most REST
 *   handlers refuse with a 200, POSTs with a 201). The whole body stays in
 *   `data`: a refusal may carry more than its reason (`/model/submit`'s
 *   `reasons`, `/fact/unrelate`'s `matches`).
 * - `{ success: true, data }` answers the inner `data`.
 * - Any other body is the answer itself: `/method/invoke`'s result,
 *   `/model/pull`'s `{ success, result }`, the collections array, search's
 *   `{ hits, retrieval }`.
 */
export function unwrapPortalBody<T>(body: unknown, status?: number): PortalResponse<T> {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const envelope = body as { success?: unknown; data?: unknown };
    if (envelope.success === false) {
      return {
        success: false,
        error: reasonOf(body) || 'Portal refused the request',
        statusCode: status,
        data: body as T,
      };
    }
    if (envelope.success === true && 'data' in envelope) {
      return { success: true, data: envelope.data as T };
    }
  }
  return { success: true, data: body as T };
}

export interface PortalClientConfig {
  baseUrl: string;
  /**
   * The token the client acts as: an API token (`srt_…`, made on
   * Viewfinder's Settings page) or a login JWT. A call sends it when it is
   * passed no token of its own; a token passed to a call always wins.
   *
   * Created without one, every call must bring a token, and a call that
   * needs one and has none throws `AuthenticationError` before anything is
   * sent. So in a server that acts for several people, don't store the
   * server's own token here: create the client without a token (a call
   * that lost its person's token then fails instead of running as the
   * server), or create one client per person.
   */
  apiToken?: string;
  debug?: boolean;
  environmentId?: string;
}

/**
 * Portal API Client
 *
 * Provides HTTP interface to Portal's REST API endpoints.
 * All methods return PortalResponse<T> for consistent error handling.
 */
export class PortalClient {
  private readonly axios: AxiosInstance;
  private readonly debug: boolean;

  constructor(private config: PortalClientConfig) {
    this.debug = config.debug || false;
    this.axios = axios.create({
      baseURL: config.baseUrl,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.debugLog('PortalClient initialized:', config.baseUrl);
  }

  private getHeaders(
    userToken?: string,
    requireUserToken = false,
    requestContext?: PortalRequestContext
  ): Record<string, string> {
    const token = userToken || this.config.apiToken;
    if (requireUserToken && !token) {
      throw new AuthenticationError();
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const effectiveEnvironmentId = requestContext?.environmentId || this.config.environmentId;
    if (effectiveEnvironmentId) {
      headers['x-environment-id'] = effectiveEnvironmentId;
    }

    return headers;
  }

  private async makeRequest<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    data?: any,
    userToken?: string,
    requireUserToken = false,
    requestContext?: PortalRequestContext,
    options?: { timeoutMs?: number }
  ): Promise<PortalResponse<T>> {
    try {
      const url = endpoint;
      const headers = this.getHeaders(userToken, requireUserToken, requestContext);
      // No timeout unless the call asks for one (scripts and dry runs: 120 s)
      const config = options?.timeoutMs != null ? { headers, timeout: options.timeoutMs } : { headers };

      this.debugLog(`${method} ${url}`);
      if (data) {
        this.debugLog('Request data:', JSON.stringify(data, null, 2));
      }

      let response: AxiosResponse<T>;

      switch (method) {
        case 'GET':
          response = await this.axios.get<T>(url, config);
          break;
        case 'POST':
          response = await this.axios.post<T>(url, data, config);
          break;
        case 'PUT':
          response = await this.axios.put<T>(url, data, config);
          break;
        case 'DELETE':
          response = await this.axios.delete<T>(url, config);
          break;
      }

      this.debugLog('Response:', response.status, response.data);

      return unwrapPortalBody<T>(response.data, response.status);
    } catch (error: any) {
      if (error instanceof AuthenticationError) {
        throw error;
      }

      this.debugLog('Request failed:', error.message);

      if (error.response) {
        // Portal error body shapes: NestJS `{ statusCode, message, error }`
        // (where `error` is only the status text, e.g. "Forbidden"),
        // ValidationPipe's `message: string[]`, method-runtime
        // `{ statusCode, message, entityUid, methodName }`, or legacy
        // `{ error }`. The reason is in `message` when there is one.
        return {
          success: false,
          error: reasonOf(error.response.data) || error.response.statusText,
          statusCode: error.response.status,
          data: error.response.data,
        };
      }

      return {
        success: false,
        error: error.message || 'Portal service unavailable',
      };
    }
  }

  /**
   * Health check endpoint
   */
  async checkHealth(): Promise<PortalResponse<string>> {
    return this.makeRequest<string>('GET', '/health');
  }

  /**
   * Get entities classified as a specific kind (recursive subtypes)
   * Maps to GET /fact/classified?uid={uid}&recursive=true
   */
  async classified(
    userToken: string | undefined,
    kindUid: Uid,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/fact/classified?uid=${pathUid(kindUid)}&recursive=true`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Pull entity model with specification
   * Maps to POST /model/pull
   */
  async modelPull(
    userToken: string | undefined,
    rootUid: Uid,
    spec?: any,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/model/pull',
      { rootUid, spec },
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Scaffold entity structure from spec and payload
   * Maps to POST /model/scaffold
   */
  async modelScaffold(
    userToken: string | undefined,
    spec: any,
    data: any,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/model/scaffold',
      { spec, payload: data },
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Delete one fact by its fact UID
   * Maps to DELETE /fact/:uid
   *
   * For the fact `unrelate` can't pick: several facts sharing a triple
   * (systema-relica#810). A missing fact (or one the caller can't see) is a
   * 404, a denial a 403, and a delete that would leave a thing without a
   * supertype or classification answers `success: false` with the reason.
   */
  async deleteFact(
    userToken: string | undefined,
    factUid: Uid,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<{ fact_uid: Uid }>> {
    return this.makeRequest('DELETE', `/fact/${pathUid(factUid)}`, undefined, userToken, true, requestContext);
  }

  /**
   * Persist fact drafts to database
   * Maps to POST /model/persist
   */
  async modelPersist(
    userToken: string | undefined,
    facts: any[],
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/model/persist',
      { drafts: facts },
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Delete entities by UIDs
   * Maps to POST /entities/delete
   */
  async deleteEntities(
    userToken: string | undefined,
    uids: Uid[],
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/entities/delete',
      { uids },
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Create relationship fact between two entities
   * Maps to POST /fact/relate
   */
  async relate(
    userToken: string | undefined,
    lhUid: Uid,
    relTypeUid: Uid,
    rhUid: Uid,
    additionalFields?: Record<string, any>,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<{ success: boolean; fact?: Fact }>> {
    return this.makeRequest(
      'POST',
      '/fact/relate',
      {
        lh_object_uid: lhUid,
        rel_type_uid: relTypeUid,
        rh_object_uid: rhUid,
        ...additionalFields,
      },
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Remove relationship fact between two entities
   * Maps to POST /fact/unrelate
   */
  async unrelate(
    userToken: string | undefined,
    lhUid: Uid,
    relTypeUid: Uid,
    rhUid: Uid,
    additionalFields?: Record<string, any>,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/fact/unrelate',
      {
        lh_object_uid: lhUid,
        rel_type_uid: relTypeUid,
        rh_object_uid: rhUid,
        ...additionalFields,
      },
      userToken,
      true,
      requestContext
    );
  }

  /**
   * Submit batch of facts atomically
   * Maps to POST /fact/submit-batch
   */
  async submitBatch(
    userToken: string | undefined,
    facts: Fact[],
    requestContext?: PortalRequestContext
  ): Promise<FactBatchResult> {
    const response = await this.makeRequest<FactBatchResult>(
      'POST',
      '/fact/submit-batch',
      { facts },
      userToken,
      true,
      requestContext
    );

    if (!response.success) {
      throw new PortalRequestError(
        `Failed to submit fact batch: ${response.error}`,
        response.statusCode,
        response.data
      );
    }

    // Return Portal's response data
    return response.data as FactBatchResult;
  }

  /**
   * Get subtype relationships for an entity
   * Maps to GET /fact/subtypes?uid={uid}
   */
  async subtypes(
    userToken: string | undefined,
    kindUid: Uid,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<{ success: boolean; subtypes: any[] }>> {
    const response = await this.makeRequest<{ success: boolean; subtypes: any[] }>(
      'GET',
      `/fact/subtypes?uid=${pathUid(kindUid)}`,
      undefined,
      userToken,
      true,
      requestContext
    );

    return response;
  }

  /**
   * Authentication endpoints
   */

  async login(input: BackendAuthLoginInput): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/auth/login', {
      username: input.username,
      password: input.password,
    });
  }

  async refresh(input: BackendAuthRefreshInput): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/auth/refresh', {
      refresh_token: input.refresh_token,
    });
  }

  async logout(input: BackendAuthLogoutInput): Promise<PortalResponse<any>> {
    const requestBody: Record<string, unknown> = {};
    if (input.refresh_token) {
      requestBody.refresh_token = input.refresh_token;
    }

    return this.makeRequest(
      'POST',
      '/auth/logout',
      requestBody,
      input.access_token,
      true
    );
  }

  async switchEnvironment(input: BackendAuthSwitchEnvironmentInput): Promise<PortalResponse<any>> {
    const requestBody: Record<string, unknown> = {
      environmentId: input.environmentId,
    };
    if (input.refresh_token) {
      requestBody.refresh_token = input.refresh_token;
    }

    return this.makeRequest(
      'POST',
      '/auth/switch-environment',
      requestBody,
      input.access_token,
      true
    );
  }

  /**
   * @deprecated Use login({ username, password }) instead.
   */
  async authenticateUser(
    username: string,
    password: string
  ): Promise<PortalResponse<any>> {
    return this.login({ username, password });
  }

  /**
   * Checks `token` itself, never the configured `apiToken`.
   *
   * @throws AuthenticationError when no token is given
   */
  async validateToken(token: string): Promise<PortalResponse<any>> {
    if (!token) {
      throw new AuthenticationError();
    }
    return this.makeRequest(
      'POST',
      '/auth/websocket',
      {},
      token,
      true
    );
  }

  /**
   * @deprecated Use logout({ access_token, refresh_token? }) instead.
   */
  async logoutUser(): Promise<PortalResponse<any>> {
    const accessToken = this.config.apiToken;
    if (!accessToken) {
      return {
        success: false,
        error: 'No access token available for logoutUser()',
      };
    }

    return this.logout({ access_token: accessToken });
  }

  /**
   * Additional Portal endpoints
   */

  async getModel(
    uid: Uid,
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('GET', `/model/${pathUid(uid)}`, undefined, userToken, true, requestContext);
  }

  async getKindModel(
    uid: Uid,
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('GET', `/model/kind/${pathUid(uid)}`, undefined, userToken, true, requestContext);
  }

  async getIndividualModel(
    uid: Uid,
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/model/individual/${pathUid(uid)}`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  async getClassifiedModels(
    kindUid: Uid,
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/model/kinds/classified-as/${pathUid(kindUid)}`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  async getRelatedOnUidSubtypeCone(
    subjectUid: Uid,
    relationUid: Uid,
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/fact/related-subtypes-cone/?lh_object_uid=${pathUid(subjectUid)}&rel_type_uid=${pathUid(relationUid)}`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  async submitFacts(
    facts: any[],
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/fact/submit-batch', { facts }, userToken, true, requestContext);
  }

  /**
   * Preview the facts a modelling payload would write, writing nothing.
   * Maps to POST /model/preview
   *
   * The model rides in the body's `model` (Portal answers 400 "Valid model
   * data is required" otherwise) and must carry its `modelType`.
   *
   * @throws PortalRequestError when Portal refuses the payload
   */
  async previewModel(
    userToken: string | undefined,
    model: ModellingPayload,
    requestContext?: PortalRequestContext
  ): Promise<ModelPreview> {
    const response = await this.makeRequest<ModelPreview>(
      'POST', '/model/preview', { model }, userToken, true, requestContext
    );
    return dataOrThrow(response, 'Model preview');
  }

  /**
   * Preview, check and write one modelling payload, on the server.
   * Maps to POST /model/submit (systema-relica#1261)
   *
   * Pass the preview's `key` as `previewKey` to refuse the submit if the
   * facts changed since that preview. Every outcome is data: `written`,
   * `refused` (with `reasons`) or `uncertain`. Portal answers `refused` and
   * `uncertain` with `success: false`, so they're read from the failure
   * body. When Portal's answer never arrives the write may have happened,
   * so that is `uncertain` too.
   *
   * @throws PortalRequestError on a denial (403), no model or a bad
   *   previewKey (400), or a session with no username (401)
   */
  async submitModel(
    userToken: string | undefined,
    model: ModellingPayload,
    previewKey?: string,
    requestContext?: PortalRequestContext
  ): Promise<SubmitModelResult> {
    const response = await this.makeRequest<SubmitModelResult>(
      'POST',
      '/model/submit',
      { model, ...(previewKey != null && { previewKey }) },
      userToken,
      true,
      requestContext,
      { timeoutMs: SCRIPT_TIMEOUT_MS }
    );

    const outcome = (response.data as { outcome?: unknown } | undefined)?.outcome;
    if (outcome === 'written' || outcome === 'refused' || outcome === 'uncertain') {
      const { success: _success, ...result } = response.data as SubmitModelResult & { success?: boolean };
      return result as SubmitModelResult;
    }
    if (!response.success && response.statusCode == null) {
      return {
        outcome: 'uncertain',
        message:
          `Portal's answer to the submit never arrived (${response.error}); ` +
          'it may or may not have been written. Look the new things up before submitting again.',
      };
    }
    throw new PortalRequestError(`Model submit failed: ${response.error}`, response.statusCode, response.data);
  }

  /**
   * Filter options for query execution
   */
  /**
   * Execute a Gellish query
   * Maps to POST /query/execute
   *
   * @param userToken - JWT token
   * @param query - Gellish query string (e.g., "1.? > 1726 > 1733")
   * @param options - Optional query options including pagination and filtering
   */
  async queryExecute(
    userToken: string | undefined,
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
  ): Promise<PortalResponse<{ facts?: any[]; totalCount?: number }>> {
    const body: any = {
      query,
      page: options?.page ?? 1,
      pageSize: options?.pageSize ?? 5000,
    };

    if (options?.filterOptions) {
      body.filterOptions = options.filterOptions;
    }

    return this.makeRequest('POST', '/query/execute', body, userToken, true, requestContext);
  }

  /**
   * Invoke a method on the Archivist method runtime
   * Maps to POST /method/invoke
   *
   * `options.collectionUid` rides in the request body, not in `params` —
   * Portal reads it only there.
   *
   * Answers the method's result. A refusal is never answered, only thrown.
   *
   * @throws MethodRuntimeUnavailableError when Portal has no method runtime (404)
   * @throws MethodInvokeError for any other failure, with Portal's `statusCode`
   */
  async invokeMethod(
    userToken: string | undefined,
    entityUid: Uid,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<MethodInvokeResult> {
    const response = await this.makeRequest<{ createdFacts?: number[]; deletedFacts?: number[]; entityUid?: Uid }>(
      'POST',
      '/method/invoke',
      {
        entityUid,
        methodName,
        params,
        ...collectionOf(options),
      },
      userToken,
      true,
      requestContext
    );

    if (!response.success) {
      // Distinguish "endpoint not found" from "method execution failed"
      if (response.statusCode === 404 || response.error?.includes('Cannot POST')) {
        throw new MethodRuntimeUnavailableError(
          `Method runtime endpoint not available: ${response.error}`,
          methodName
        );
      }
      throw new MethodInvokeError(
        response.error || `Method '${methodName}' invocation failed`,
        methodName,
        entityUid,
        response.statusCode
      );
    }

    // UIDs stay the text Portal answers (systema-relica-public#30).
    // The resolution layer wraps results: { type, facts, entities, raw: { createdFacts, ... } }
    // Support both the new resolved shape and the legacy flat shape.
    const responseData = response.data as any;
    const raw = responseData?.raw ?? responseData;
    return {
      createdFacts: raw?.createdFacts,
      deletedFacts: raw?.deletedFacts,
      entityUid: raw?.entityUid != null ? raw.entityUid : undefined,
      // Pass through resolution layer data for read operations.
      entities: responseData?.entities,
      facts: responseData?.facts,
      returnMap: responseData?.returnMap,
    };
  }

  /**
   * The collections the caller can see, each with the caller's marks
   * (`isOwned`, `isDefault`, `isPublic`, `writable`; systema-relica#1312).
   * Maps to GET /retrieveEntity/collections
   */
  async listCollections(
    userToken: string | undefined,
    requestContext?: PortalRequestContext
  ): Promise<CollectionInfo[]> {
    const response = await this.makeRequest<CollectionInfo[]>(
      'GET', '/retrieveEntity/collections', undefined, userToken, true, requestContext
    );
    return dataOrThrow(response, 'Listing collections');
  }

  /**
   * Create a collection the caller owns (private).
   * Maps to POST /api/collections
   */
  async createCollection(
    userToken: string | undefined,
    name: string,
    description?: string,
    requestContext?: PortalRequestContext
  ): Promise<CreatedCollection> {
    const response = await this.makeRequest<CreatedCollection>(
      'POST',
      '/api/collections',
      { name, ...(description != null && { description }) },
      userToken,
      true,
      requestContext
    );
    return dataOrThrow(response, 'Creating a collection');
  }

  /**
   * Facts in other collections that use things defined only in this one.
   * Maps to GET /api/collections/:uid/references
   */
  async collectionReferences(
    userToken: string | undefined,
    collectionUid: Uid,
    requestContext?: PortalRequestContext
  ): Promise<CollectionReferences> {
    const response = await this.makeRequest<CollectionReferences>(
      'GET', `/api/collections/${pathUid(collectionUid)}/references`, undefined, userToken, true, requestContext
    );
    return dataOrThrow(response, `Reading collection ${collectionUid}'s references`);
  }

  /**
   * Delete a collection's facts, keeping the collection.
   * Maps to POST /api/collections/:uid/empty
   *
   * While other collections use things defined only in it, this is a 409
   * unless `confirmReferences` (systema-relica#1314).
   */
  async emptyCollection(
    userToken: string | undefined,
    collectionUid: Uid,
    options?: CollectionRemoveOptions,
    requestContext?: PortalRequestContext
  ): Promise<CollectionEmptied> {
    const response = await this.makeRequest<CollectionEmptied>(
      'POST',
      `/api/collections/${pathUid(collectionUid)}/empty${confirmQuery(options)}`,
      undefined,
      userToken,
      true,
      requestContext
    );
    return dataOrThrow(response, `Emptying collection ${collectionUid}`);
  }

  /**
   * Delete a collection the caller owns, and its facts.
   * Maps to DELETE /api/collections/:uid
   *
   * While other collections use things defined only in it, this is a 409
   * unless `confirmReferences`.
   */
  async dropCollection(
    userToken: string | undefined,
    collectionUid: Uid,
    options?: CollectionRemoveOptions,
    requestContext?: PortalRequestContext
  ): Promise<CollectionDropped> {
    const response = await this.makeRequest<CollectionDropped>(
      'DELETE',
      `/api/collections/${pathUid(collectionUid)}${confirmQuery(options)}`,
      undefined,
      userToken,
      true,
      requestContext
    );
    return dataOrThrow(response, `Dropping collection ${collectionUid}`);
  }

  /**
   * Search things by any of their names (typos included) and by meaning.
   * Maps to GET /generalSearch/hybrid (systema-relica#959, #965)
   *
   * One hit per thing, best first. Portal refuses a bad search with a 200
   * `{ success: false, error }`; that throws here.
   *
   * @throws PortalRequestError on a refused search (e.g. a collection that
   *   isn't one of the caller's)
   */
  async search(
    userToken: string | undefined,
    query: string,
    options?: SearchOptions,
    requestContext?: PortalRequestContext
  ): Promise<SearchResult> {
    const response = await this.makeRequest<SearchResult>(
      'GET',
      `/generalSearch/hybrid?${searchParamsOf(query, options)}`,
      undefined,
      userToken,
      true,
      requestContext
    );

    if (!response.success) {
      throw new PortalRequestError(`Search failed: ${response.error}`, response.statusCode, response.data);
    }
    return response.data as SearchResult;
  }

  /**
   * The methods an entity offers, inherited ones included.
   * Maps to GET /method/list/:uid
   *
   * Since systema-relica#1304 a kind lists only its own (kind-side)
   * methods; `forIndividuals` lists those its individuals are offered.
   *
   * @throws PortalRequestError when Portal can't list them (422)
   */
  async listMethods(
    userToken: string | undefined,
    entityUid: Uid,
    options?: { forIndividuals?: boolean },
    requestContext?: PortalRequestContext
  ): Promise<MethodList> {
    const query = options?.forIndividuals ? '?forIndividuals=true' : '';
    const response = await this.makeRequest<MethodList>(
      'GET',
      `/method/list/${pathUid(entityUid)}${query}`,
      undefined,
      userToken,
      true,
      requestContext
    );

    if (!response.success) {
      throw new PortalRequestError(
        `Listing the methods of ${entityUid} failed: ${response.error}`,
        response.statusCode,
        response.data
      );
    }
    return response.data as MethodList;
  }

  /**
   * Dry-run a method: what it would create and delete, its return values,
   * and Submit's verdict (`validation`), without writing anything.
   * Maps to POST /method/dry-run
   *
   * @throws MethodInvokeError when the method fails (422) or the caller may
   *   not write there (403)
   */
  async dryRun(
    userToken: string | undefined,
    entityUid: Uid,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<DryRunResult> {
    const response = await this.makeRequest<DryRunResult>(
      'POST',
      '/method/dry-run',
      { entityUid, methodName, params, ...collectionOf(options) },
      userToken,
      true,
      requestContext,
      { timeoutMs: SCRIPT_TIMEOUT_MS }
    );

    if (!response.success) {
      throw new MethodInvokeError(
        response.error || `Dry run of '${methodName}' failed`,
        methodName,
        entityUid,
        response.statusCode
      );
    }
    return response.data as DryRunResult;
  }

  /**
   * Dry-run a script: several method calls as one run, nothing written.
   * Maps to POST /method/dry-run-script
   *
   * A failing step is part of the answer (`ok: false`, `failedStep`), not an
   * error. When every step ran, `key` is what `commitScript` needs.
   *
   * @throws PortalRequestError when the script is malformed (400), the
   *   caller may not write there (403), or it's refused before running (422)
   */
  async dryRunScript(
    userToken: string | undefined,
    steps: ScriptStep[],
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<DryRunScriptResult> {
    const response = await this.makeRequest<DryRunScriptResult>(
      'POST',
      '/method/dry-run-script',
      { steps, ...collectionOf(options) },
      userToken,
      true,
      requestContext,
      { timeoutMs: SCRIPT_TIMEOUT_MS }
    );

    if (!response.success) {
      throw new PortalRequestError(
        `Script dry run failed: ${response.error}`,
        response.statusCode,
        response.data
      );
    }
    return response.data as DryRunScriptResult;
  }

  /**
   * Commit a dry-run script, all or nothing, with the `key` its dry run
   * answered. Maps to POST /method/commit-script
   *
   * The `outcome` says what happened: `committed`, `refused` (nothing
   * written, with a `reason`) or `uncertain` (it may have been written:
   * check the graph before committing again, or every new thing is made
   * twice). When Portal's answer never arrives (a timeout, a dropped
   * connection) the commit may still have run, so that is `uncertain` too.
   *
   * @throws PortalRequestError when Portal answers with a refusal before
   *   running: a malformed script or no key (400), a collection the caller
   *   may not write to (403), Archivist unreachable (422)
   */
  async commitScript(
    userToken: string | undefined,
    steps: ScriptStep[],
    key: string,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<CommitScriptResult> {
    const response = await this.makeRequest<CommitScriptResult>(
      'POST',
      '/method/commit-script',
      { steps, key, ...collectionOf(options) },
      userToken,
      true,
      requestContext,
      { timeoutMs: SCRIPT_TIMEOUT_MS }
    );

    if (!response.success) {
      if (response.statusCode == null) {
        return {
          outcome: 'uncertain',
          message:
            `Portal's answer to the commit never arrived (${response.error}); ` +
            'it may or may not have been written. Check the graph before committing again.',
        };
      }
      throw new PortalRequestError(
        `Script commit failed: ${response.error}`,
        response.statusCode,
        response.data
      );
    }
    return response.data as CommitScriptResult;
  }

  /**
   * Generic proxy method for future endpoints.
   *
   * The answer is read through Portal's envelope like every other call
   * (`unwrapPortalBody`): an enveloped payload is at `res.data`, not
   * `res.data.data`, and a 2xx `{ success: false }` is a failure.
   */
  async proxyRequest<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    userToken: string | undefined,
    data?: any
  ): Promise<PortalResponse<T>> {
    return this.makeRequest<T>(method, endpoint, data, userToken, true);
  }

  private debugLog(...args: any[]) {
    if (this.debug) {
      console.log('[PortalClient]', ...args);
    }
  }
}
