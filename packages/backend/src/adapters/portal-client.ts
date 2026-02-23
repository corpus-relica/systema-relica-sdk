/**
 * Portal API Client
 *
 * Concrete HTTP client for Portal API operations.
 * Framework-agnostic implementation using axios.
 */

import axios, { AxiosInstance, AxiosResponse } from 'axios';
import { Fact, FactBatchResult, AuthenticationError } from '@corpus-relica/sdk-protocol';

export interface PortalResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface PortalClientConfig {
  baseUrl: string;
  apiToken?: string;
  debug?: boolean;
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
    requireUserToken = false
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

    return headers;
  }

  private async makeRequest<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    data?: any,
    userToken?: string,
    requireUserToken = false
  ): Promise<PortalResponse<T>> {
    try {
      const url = endpoint;
      const headers = this.getHeaders(userToken, requireUserToken);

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
        return {
          success: false,
          error: error.response.data?.error || error.response.statusText,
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
    kindUid: number
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/fact/classified?uid=${kindUid}&recursive=true`,
      undefined,
      userToken,
      true
    );
  }

  /**
   * Pull entity model with specification
   * Maps to POST /model/pull
   */
  async modelPull(
    userToken: string,
    rootUid: number,
    spec?: any
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/model/pull',
      { rootUid, spec },
      userToken,
      true
    );
  }

  /**
   * Scaffold entity structure from spec and payload
   * Maps to POST /model/scaffold
   */
  async modelScaffold(
    userToken: string,
    spec: any,
    data: any
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/model/scaffold',
      { spec, payload: data },
      userToken,
      true
    );
  }

  /**
   * Persist fact drafts to database
   * Maps to POST /model/persist
   */
  async modelPersist(
    userToken: string,
    facts: any[]
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/model/persist',
      { drafts: facts },
      userToken,
      true
    );
  }

  /**
   * Delete entities by UIDs
   * Maps to POST /concept/entities/delete
   */
  async deleteEntities(
    userToken: string,
    uids: number[]
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/concept/entities/delete',
      { uids },
      userToken,
      true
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
    additionalFields?: Record<string, any>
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
      true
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
    rhUid: number
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'POST',
      '/fact/unrelate',
      {
        lh_object_uid: lhUid,
        rel_type_uid: relTypeUid,
        rh_object_uid: rhUid,
      },
      userToken,
      true
    );
  }

  /**
   * Submit batch of facts atomically
   * Maps to POST /fact/submit-batch
   */
  async submitBatch(
    userToken: string,
    facts: Fact[]
  ): Promise<FactBatchResult> {
    const response = await this.makeRequest<FactBatchResult>(
      'POST',
      '/fact/submit-batch',
      { facts },
      userToken,
      true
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
    kindUid: number
  ): Promise<PortalResponse<{ success: boolean; subtypes: any[] }>> {
    const response = await this.makeRequest<{ success: boolean; subtypes: any[] }>(
      'GET',
      `/fact/subtypes?uid=${kindUid}`,
      undefined,
      userToken,
      true
    );

    return response;
  }

  /**
   * Authentication endpoints
   */

  async authenticateUser(
    username: string,
    password: string
  ): Promise<PortalResponse<any>> {
    // Public endpoint - no token required
    return this.makeRequest('POST', '/auth/login', { username, password });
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

  async logoutUser(): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/auth/logout', {});
  }

  /**
   * Additional Portal endpoints
   */

  async getModel(
    uid: number,
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('GET', `/model/${uid}`, undefined, userToken, true);
  }

  async getKindModel(
    uid: number,
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('GET', `/model/kind/${uid}`, undefined, userToken, true);
  }

  async getIndividualModel(
    uid: number,
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/model/individual/${uid}`,
      undefined,
      userToken,
      true
    );
  }

  async getClassifiedModels(
    kindUid: number,
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/model/kinds/classified-as/${kindUid}`,
      undefined,
      userToken,
      true
    );
  }

  async getRelatedOnUidSubtypeCone(
    subjectUid: number,
    relationUid: number,
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest(
      'GET',
      `/fact/related-subtypes-cone/?lh_object_uid=${subjectUid}&rel_type_uid=${relationUid}`,
      undefined,
      userToken,
      true
    );
  }

  async submitFacts(
    facts: any[],
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/fact/submit-batch', { facts }, userToken, true);
  }

  async previewModel(
    model: any,
    userToken: string
  ): Promise<PortalResponse<any>> {
    return this.makeRequest('POST', '/model/preview', model, userToken, true);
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
    }
  ): Promise<PortalResponse<{ success: boolean; facts?: any[] }>> {
    const body: any = {
      query,
      page: options?.page ?? 1,
      pageSize: options?.pageSize ?? 5000,
    };

    if (options?.filterOptions) {
      body.filterOptions = options.filterOptions;
    }

    return this.makeRequest('POST', '/query/execute', body, userToken, true);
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

  private debugLog(...args: any[]) {
    if (this.debug) {
      console.log('[PortalClient]', ...args);
    }
  }
}
