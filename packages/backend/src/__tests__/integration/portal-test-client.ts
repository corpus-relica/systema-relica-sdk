/**
 * Portal API Test Client
 *
 * HTTP client wrapper for integration tests that interact with real Portal API.
 * Handles authentication, entity lifecycle (scaffold → persist → delete),
 * and proper request/response formatting.
 */

import axios, { AxiosInstance } from 'axios';

const PORTAL_API_URL = process.env.PORTAL_API_URL || 'http://localhost:2204';

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  token: string;
  user: {
    id: number;
    username: string;
    email: string;
    is_admin: boolean;
  };
}

export interface ScaffoldSpec {
  _type: [number, number],
  [key: string]: any; // Additional spec fields like name: { _field: 'lh_object_name' }
}

export interface ScaffoldPayload {
  name?: string;
  [key: string]: any; // Additional payload fields
}

export interface ScaffoldRequest {
  spec: ScaffoldSpec;
  payload: ScaffoldPayload;
}

export interface ScaffoldResponse {
  success: boolean;
  object: any; // Domain object with temp UID and fact references
  facts: any[]; // Fact drafts to persist
}

export interface PersistRequest {
  drafts: any[]; // Fact drafts from scaffold
}

export interface PersistResponse {
  success: boolean;
  created: Array<{ lh_object_uid: number }>;
}

export interface DeleteEntitiesRequest {
  uids: number[];
}

export interface DeleteEntitiesResponse {
  success: boolean;
  deletedUids: number[];
}

/**
 * Portal API Test Client
 *
 * Provides methods for integration test lifecycle:
 * - login() - Authenticate and get JWT token
 * - scaffold() - Convert domain objects to fact drafts
 * - persist() - Save fact drafts to Portal database
 * - deleteEntities() - Clean up test data
 */
export class PortalAPITestClient {
  private client: AxiosInstance;
  private token: string | null = null;

  constructor(baseURL: string = PORTAL_API_URL) {
    this.client = axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Login to Portal and store JWT token for subsequent requests
   *
   * @param credentials - Username and password
   * @returns Login response with token and user info
   *
   * @example
   * ```typescript
   * const loginResponse = await portalClient.login({
   *   username: 'HugoEbris',
   *   password: '***REMOVED***'
   * });
   * const token = loginResponse.token;
   * ```
   */
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    const response = await this.client.post<LoginResponse>('/auth/login', credentials);

    if (response.status === 201 && response.data.success) {
      this.token = response.data.token;

      // Set Authorization header for subsequent requests
      this.client.defaults.headers.common['Authorization'] = `Bearer ${this.token}`;

      return response.data;
    }

    throw new Error(`Login failed: ${response.statusText}`);
  }

  /**
   * Scaffold domain object to fact drafts
   *
   * Converts a domain object representation to fact triples ready for persistence.
   *
   * @param request - Scaffold specification and payload
   * @returns Scaffold response with fact drafts
   *
   * @example
   * ```typescript
   * const scaffoldResponse = await portalClient.scaffold({
   *   spec: { _kind: 730044, name: { _field: 'lh_object_name' } },
   *   payload: { name: 'test-table-001' }
   * });
   * const drafts = scaffoldResponse.data.facts;
   * ```
   */
  async scaffold(request: ScaffoldRequest): Promise<ScaffoldResponse> {
    this.ensureAuthenticated();

    const response = await this.client.post<ScaffoldResponse>('/model/scaffold', request);

    if (response.data.success) {
      return response.data;
    }

    throw new Error('Scaffold failed');
  }

  /**
   * Persist fact drafts to Portal database
   *
   * @param request - Fact drafts from scaffold
   * @returns Persist response with created entity UIDs
   *
   * @example
   * ```typescript
   * const persistResponse = await portalClient.persist({
   *   drafts: scaffoldResponse.data.facts
   * });
   * const createdUids = persistResponse.data.created.map(e => e.lh_object_uid);
   * ```
   */
  async persist(request: PersistRequest): Promise<PersistResponse> {
    this.ensureAuthenticated();

    const response = await this.client.post<PersistResponse>('/model/persist', request);

    if (response.data.success) {
      return response.data;
    }

    throw new Error('Persist failed');
  }

  /**
   * Delete entities by UIDs (cleanup after tests)
   *
   * Relations involving deleted entities are automatically cleaned up.
   *
   * @param request - UIDs to delete
   * @returns Delete response with count
   *
   * @example
   * ```typescript
   * await portalClient.deleteEntities({ uids: [1001, 1002, 1003] });
   * ```
   */
  async deleteEntities(request: DeleteEntitiesRequest): Promise<DeleteEntitiesResponse> {
    this.ensureAuthenticated();

    const response = await this.client.post<DeleteEntitiesResponse>(
      '/concept/entities/delete',
      request
    );

    if (response.data.success) {
      return response.data;
    }

    throw new Error('Delete failed');
  }

  /**
   * Get current auth token
   */
  getToken(): string | null {
    return this.token;
  }

  /**
   * Set auth token manually (for testing)
   */
  setToken(token: string): void {
    this.token = token;
    this.client.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  }

  /**
   * Clear auth token and header
   */
  clearToken(): void {
    this.token = null;
    delete this.client.defaults.headers.common['Authorization'];
  }

  /**
   * Ensure client is authenticated
   */
  private ensureAuthenticated(): void {
    if (!this.token) {
      throw new Error('Not authenticated - call login() first');
    }
  }
}

/**
 * Create a Portal API test client for integration tests
 *
 * Convenience factory with default Portal URL from environment.
 *
 * @returns Configured PortalAPITestClient
 */
export function createPortalTestClient(): PortalAPITestClient {
  return new PortalAPITestClient();
}
