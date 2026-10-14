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
} from '@corpus-relica/sdk-protocol';
import type {
  BackendAuthLoginInput,
  BackendAuthLogoutInput,
  BackendAuthRefreshInput,
  BackendAuthSwitchEnvironmentInput,
  PortalRequestContext,
} from '../core/backend-sdk';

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
    if (requireUserToken && !userToken) {
      throw new AuthenticationError();
    }

    const token = userToken || this.config.apiToken;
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
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<T>> {
    try {
      const url = endpoint;
      const headers = this.getHeaders(userToken, requireUserToken, requestContext);

      this.debugLog(`${method} ${url}`);
      if (data) {
        this.debugLog('Request data:', JSON.stringify(data, null, 2));
      }

      let response: AxiosResponse<T>;

      switch (method) {
        case 'GET':
          response = await this.axios.get<T>(url, { headers });
          break;
        case 'POST':
          response = await this.axios.post<T>(url, data, { headers });
          break;
        case 'PUT':
          response = await this.axios.put<T>(url, data, { headers });
          break;
        case 'DELETE':
          response = await this.axios.delete<T>(url, { headers });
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
    userToken: string,
    kindUid: number,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/fact/classified?uid=${kindUid}&recursive=true`,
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
    userToken: string,
    rootUid: number,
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
    userToken: string,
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
    userToken: string,
    factUid: number,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<{ fact_uid: number }>> {
    return this.makeRequest('DELETE', `/fact/${factUid}`, undefined, userToken, true, requestContext);
  }

  /**
   * Persist fact drafts to database
   * Maps to POST /model/persist
   */
  async modelPersist(
    userToken: string,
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
   * Maps to POST /concept/entities/delete
   */
  async deleteEntities(
    userToken: string,
    uids: number[],
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/concept/entities/delete',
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
    userToken: string,
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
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
    userToken: string,
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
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
    userToken: string,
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
    userToken: string,
    kindUid: number,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<{ success: boolean; subtypes: any[] }>> {
    const response = await this.makeRequest<{ success: boolean; subtypes: any[] }>(
      'GET',
      `/fact/subtypes?uid=${kindUid}`,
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

  async validateToken(token: string): Promise<PortalResponse<any>> {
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
    uid: number,
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('GET', `/model/${uid}`, undefined, userToken, true, requestContext);
  }

  async getKindModel(
    uid: number,
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('GET', `/model/kind/${uid}`, undefined, userToken, true, requestContext);
  }

  async getIndividualModel(
    uid: number,
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/model/individual/${uid}`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  async getClassifiedModels(
    kindUid: number,
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/model/kinds/classified-as/${kindUid}`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  async getRelatedOnUidSubtypeCone(
    subjectUid: number,
    relationUid: number,
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/fact/related-subtypes-cone/?lh_object_uid=${subjectUid}&rel_type_uid=${relationUid}`,
      undefined,
      userToken,
      true,
      requestContext
    );
  }

  async submitFacts(
    facts: any[],
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/fact/submit-batch', { facts }, userToken, true, requestContext);
  }

  async previewModel(
    model: any,
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/model/preview', model, userToken, true, requestContext);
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
   */
  async invokeMethod(
    userToken: string,
    entityUid: number,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<{ success: boolean; data?: MethodInvokeResult; error?: string }> {
    const response = await this.makeRequest<{ createdFacts?: number[]; deletedFacts?: number[]; entityUid?: number }>(
      'POST',
      '/method/invoke',
      {
        entityUid,
        methodName,
        params,
        ...(options?.collectionUid != null && { collectionUid: options.collectionUid }),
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

    // Portal returns UIDs as strings from the REST endpoint — coerce to numbers.
    // The resolution layer wraps results: { type, facts, entities, raw: { createdFacts, ... } }
    // Support both the new resolved shape and the legacy flat shape.
    const responseData = response.data as any;
    const raw = responseData?.raw ?? responseData;
    return {
      success: true,
      data: {
        createdFacts: raw?.createdFacts?.map(Number),
        deletedFacts: raw?.deletedFacts?.map(Number),
        entityUid: raw?.entityUid != null ? Number(raw.entityUid) : undefined,
        // Pass through resolution layer data for read operations.
        entities: responseData?.entities,
        facts: responseData?.facts,
        returnMap: responseData?.returnMap,
      },
    };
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
    userToken: string,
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
