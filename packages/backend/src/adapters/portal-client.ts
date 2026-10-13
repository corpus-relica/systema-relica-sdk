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
} from '@corpus-relica/sdk-protocol';
import type {
  BackendAuthLoginInput,
  BackendAuthLogoutInput,
  BackendAuthRefreshInput,
  BackendAuthSwitchEnvironmentInput,
  PortalRequestContext,
} from '../core/backend-sdk';

export interface PortalResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  statusCode?: number;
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

      return {
        success: true,
        data: response.data,
      };
    } catch (error: any) {
      if (error instanceof AuthenticationError) {
        throw error;
      }

      this.debugLog('Request failed:', error.message);

      if (error.response) {
        // Portal error body shapes: legacy `{ error }`, current `{ message }`
        // (NestJS HttpException default), or method-runtime
        // `{ statusCode, message, entityUid, methodName }` (post archivist#710).
        return {
          success: false,
          error:
            error.response.data?.error ||
            error.response.data?.message ||
            error.response.statusText,
          statusCode: error.response.status,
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

    // If request failed, throw error
    if (!response.success) {
      throw new Error(`Failed to submit fact batch: ${response.error}`);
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
  ): Promise<PortalResponse<{ success: boolean; facts?: any[] }>> {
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
        entityUid
      );
    }

    // Portal returns UIDs as strings from the REST endpoint — coerce to numbers.
    // The resolution layer wraps results: { type, facts, entities, raw: { createdFacts, ... } }
    // Support both the new resolved shape and the legacy flat shape.
    const responseData = response.data as any;
    const raw = responseData?.raw ?? responseData;
    const factUidMap = this.buildQueryFactUidMap(raw?.queryResults);
    return {
      success: true,
      data: {
        createdFacts: raw?.createdFacts?.map(Number),
        deletedFacts: raw?.deletedFacts?.map(Number),
        entityUid: raw?.entityUid != null ? Number(raw.entityUid) : undefined,
        // Pass through resolution layer data for read operations.
        // Stitch query-result factUids onto resolved entities so that
        // callers can identify the relation fact (needed for removal ops).
        entities: this.stitchQueryFactUids(responseData?.entities, factUidMap),
        facts: responseData?.facts,
        returnMap: this.stitchReturnMap(responseData?.returnMap, factUidMap),
      },
    };
  }

  /**
   * Generic proxy method for future endpoints
   */
  async proxyRequest<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    userToken: string,
    data?: any
  ): Promise<PortalResponse<T>> {
    return this.makeRequest<T>(method, endpoint, data, userToken, true);
  }

  /**
   * Build a uid → factUid map from raw.queryResults.
   *
   * The resolution layer returns entities hydrated with canonical specs,
   * but the relation factUid (from the query that found them) is only in
   * raw.queryResults.$results[].factUid.
   */
  private buildQueryFactUidMap(
    queryResults: Record<string, Array<{ uid: number; factUid: number }>> | undefined
  ): Map<number, number> {
    const factUidMap = new Map<number, number>();
    if (!queryResults) return factUidMap;

    for (const results of Object.values(queryResults)) {
      if (Array.isArray(results)) {
        for (const item of results) {
          if (item.uid != null && item.factUid != null) {
            factUidMap.set(Number(item.uid), Number(item.factUid));
          }
        }
      }
    }

    return factUidMap;
  }

  /**
   * Stitch query-result factUids onto resolved entities.
   *
   * Correlates by entity UID and attaches _queryFactUid so callers can
   * use it for removal operations.
   */
  private stitchQueryFactUids(
    entities: any[] | undefined,
    factUidMap: Map<number, number>
  ): any[] | undefined {
    if (!entities || factUidMap.size === 0) return entities;
    return entities.map((entity: any) => this.stitchEntity(entity, factUidMap));
  }

  /**
   * Stitch query-result factUids onto returnMap values (scalar or array).
   * Facts (no `uid` field) pass through untouched; stitching always copies,
   * so values shared with the entities array are never double-mutated.
   */
  private stitchReturnMap(
    returnMap: Record<string, any> | undefined,
    factUidMap: Map<number, number>
  ): Record<string, any> | undefined {
    if (!returnMap || factUidMap.size === 0) return returnMap;

    const stitched: Record<string, any> = {};
    for (const [key, value] of Object.entries(returnMap)) {
      stitched[key] = Array.isArray(value)
        ? value.map((v: any) => this.stitchEntity(v, factUidMap))
        : this.stitchEntity(value, factUidMap);
    }
    return stitched;
  }

  private stitchEntity(entity: any, factUidMap: Map<number, number>): any {
    const queryFactUid = entity?.uid != null ? factUidMap.get(Number(entity.uid)) : undefined;
    return queryFactUid != null ? { ...entity, _queryFactUid: queryFactUid } : entity;
  }

  private debugLog(...args: any[]) {
    if (this.debug) {
      console.log('[PortalClient]', ...args);
    }
  }
}
