/**
 * Integration Test Setup Helpers
 *
 * Utilities for setting up integration tests with real Portal API.
 * Handles entity creation, SDK initialization, event collection, and cleanup.
 */

import { RelicaBackendSDK } from '../../core/backend-sdk';
import { EntityEvent } from '@corpus-relica/sdk-protocol';
import { PortalClient } from '../../adapters/portal-client';

import {
  IS_CLASSIFIED_AS,
} from '@corpus-relica/sdk-protocol';

const PORTAL_API_URL = process.env.PORTAL_API_URL || 'http://localhost:2204';
const TEST_USERNAME = process.env.TEST_USER_USERNAME || 'HugoEbris';
const TEST_PASSWORD = process.env.TEST_USER_PASSWORD || '***REMOVED***';

/**
 * Integration test Portal client wrapper
 *
 * Wraps PortalClient with token management for test convenience.
 */
export class IntegrationTestClient {
  private client: PortalClient;
  private token: string | null = null;

  constructor(baseUrl: string = PORTAL_API_URL) {
    this.client = new PortalClient({ baseUrl });
  }

  /**
   * Login to Portal and store JWT token
   */
  async login(credentials: { username: string; password: string }): Promise<{
    success: boolean;
    token: string;
    user: { id: number; username: string; email: string; is_admin: boolean };
  }> {
    const response = await this.client.authenticateUser(
      credentials.username,
      credentials.password
    );

    if (!response.success || !response.data) {
      throw new Error(`Login failed: ${response.error}`);
    }

    // Portal's login response is in response.data
    const loginData = response.data;
    this.token = loginData.token;

    return loginData;
  }

  /**
   * Scaffold domain object to fact drafts
   */
  async scaffold(request: { spec: any; payload: any }): Promise<{
    success: boolean;
    object: any;
    facts: any[];
  }> {
    this.ensureAuthenticated();

    const response = await this.client.modelScaffold(
      this.token!,
      request.spec,
      request.payload
    );

    if (!response.success || !response.data) {
      throw new Error(`Scaffold failed: ${response.error}`);
    }

    // Portal's scaffold response is in response.data
    return response.data;
  }

  /**
   * Persist fact drafts to Portal database
   */
  async persist(request: { drafts: any[] }): Promise<{
    success: boolean;
    created: Array<{ lh_object_uid: number }>;
  }> {
    this.ensureAuthenticated();

    const response = await this.client.modelPersist(this.token!, request.drafts);

    if (!response.success || !response.data) {
      throw new Error(`Persist failed: ${response.error}`);
    }

    // Portal's persist response is in response.data
    return response.data;
  }

  /**
   * Delete entities by UIDs
   */
  async deleteEntities(request: { uids: number[] }): Promise<{
    success: boolean;
    deletedUids: number[];
  }> {
    this.ensureAuthenticated();

    const response = await this.client.deleteEntities(this.token!, request.uids);

    if (!response.success || !response.data) {
      throw new Error(`Delete failed: ${response.error}`);
    }

    // Portal's delete response is in response.data
    return response.data;
  }

  /**
   * Pull entity model with specification
   *
   * Fetches an entity and its related data according to the spec.
   */
  async pull(rootUid: number, spec?: any): Promise<any> {
    this.ensureAuthenticated();

    const response = await this.client.modelPull(this.token!, rootUid, spec);

    if (!response.success || !response.data) {
      throw new Error(`Pull failed: ${response.error}`);
    }

    // Portal's pull response is in response.data
    return response.data;
  }

  /**
   * Get current auth token
   */
  getToken(): string | null {
    return this.token;
  }

  private ensureAuthenticated(): void {
    if (!this.token) {
      throw new Error('Not authenticated - call login() first');
    }
  }
}

// Re-export for convenience
export { PortalClient } from '../../adapters/portal-client';

/**
 * Create an integration test client
 */
export function createPortalTestClient(): IntegrationTestClient {
  return new IntegrationTestClient();
}

// Legacy type alias for backward compatibility with existing tests
export type PortalAPITestClient = IntegrationTestClient;

/**
 * Entity creation specification
 */
export interface TestEntitySpec {
  kind: number; // Kind UID (e.g., 730044 for PHYSICAL_OBJECT)
  name: string; // Entity name
  aspects?: Record<string, any>; // Optional aspects to create with entity
}

/**
 * Created entity result
 */
export interface CreatedEntity {
  uid: number;
  name: string;
  kind: number;
}

/**
 * Create test entities in Portal via scaffold + persist
 *
 * Convenience method for creating multiple physical objects or other entities
 * for integration tests.
 *
 * @param portalClient - Authenticated Portal API client
 * @param specs - Entity specifications
 * @returns Array of created entities with UIDs
 *
 * @example
 * ```typescript
 * const entities = await createTestEntities(portalClient, [
 *   { kind: 730044, name: 'test-table-001' },
 *   { kind: 730044, name: 'test-pump-001' }
 * ]);
 * const [tableUid, pumpUid] = entities.map(e => e.uid);
 * ```
 */
export async function createTestEntities(
  portalClient: IntegrationTestClient,
  specs: TestEntitySpec[]
): Promise<CreatedEntity[]> {
  const createdEntities: CreatedEntity[] = [];

  for (const spec of specs) {
    // Scaffold domain object to fact drafts
    const scaffoldResponse = await portalClient.scaffold({
      spec: {
        _type: [IS_CLASSIFIED_AS, spec.kind],
        name: { _field: 'lh_object_name' },
        ...(spec.aspects && { _aspects: spec.aspects }),
      },
      payload: {
        _uid: 1, // Temp UID for scaffold
        name: spec.name,
        ...(spec.aspects && { _aspects: spec.aspects }),
      },
    });

    // Persist fact drafts to database
    const persistResponse = await portalClient.persist({
      drafts: scaffoldResponse.facts,
    });

    // Extract created entity UID
    const createdUid = persistResponse.created[0]?.lh_object_uid;

    if (!createdUid) {
      throw new Error(`Failed to create entity: ${spec.name}`);
    }

    createdEntities.push({
      uid: createdUid,
      name: spec.name,
      kind: spec.kind,
    });
  }

  return createdEntities;
}

/**
 * Clean up test entities after tests complete
 *
 * Deletes entities by UID. Relations are automatically cleaned up.
 *
 * @param portalClient - Authenticated Portal API client
 * @param uids - Entity UIDs to delete
 *
 * @example
 * ```typescript
 * await cleanupTestEntities(portalClient, testEntityUids);
 * ```
 */
export async function cleanupTestEntities(
  portalClient: IntegrationTestClient,
  uids: number[]
): Promise<void> {
  if (uids.length === 0) {
    return;
  }

  await portalClient.deleteEntities({ uids });
}

/**
 * Create integration test SDK with real Portal client adapter
 *
 * Sets up a RelicaBackendSDK instance configured for integration testing:
 * - Real Portal API client (authenticated)
 * - In-memory cache adapter
 * - Mock PubSub adapter for event collection
 *
 * @param portalClient - Authenticated Portal API client
 * @param token - JWT token from login
 * @returns Configured RelicaBackendSDK instance
 *
 * @example
 * ```typescript
 * const loginResponse = await portalClient.login({ username, password });
 * const sdk = createIntegrationTestSdk(portalClient, loginResponse.token);
 * ```
 */
export async function createIntegrationTestSdk(
  portalClient: IntegrationTestClient,
  token: string
): Promise<RelicaBackendSDK> {
  // For integration tests, we need a Portal adapter that uses the test client
  // The SDK expects a PortalAPIClient interface, but we're using the real HTTP client
  // We'll need to create an adapter that wraps IntegrationTestClient

  // TODO: This requires creating a PortalAPIClient adapter for the test client
  // For now, this is a placeholder structure showing the intended pattern

  throw new Error('createIntegrationTestSdk not yet implemented - requires Portal adapter');
}

/**
 * Event collector for PubSub integration tests
 *
 * Captures published events for assertion in tests.
 *
 * @returns Event collector with subscribe method and events array
 *
 * @example
 * ```typescript
 * const eventCollector = createEventCollector();
 * const unsubscribe = eventCollector.subscribe(`entity:${tableUid}`, (evt) => {
 *   console.log('Event received:', evt);
 * });
 *
 * // Perform operation...
 * await sdk.physicalObjectOps.connect(tableUid, pumpUid);
 *
 * // Assert on collected events
 * expect(eventCollector.events).toHaveLength(1);
 * expect(eventCollector.events[0].type).toBe(EntityEventType.UPDATED);
 *
 * unsubscribe();
 * ```
 */
export function createEventCollector() {
  const events: EntityEvent[] = [];
  const subscribers: Map<string, Array<(event: EntityEvent) => void>> = new Map();

  return {
    events,
    subscribe(channel: string, handler: (event: EntityEvent) => void) {
      if (!subscribers.has(channel)) {
        subscribers.set(channel, []);
      }
      subscribers.get(channel)!.push(handler);

      // Capture events
      const wrappedHandler = (event: EntityEvent) => {
        events.push(event);
        handler(event);
      };

      // Return unsubscribe function
      return () => {
        const channelHandlers = subscribers.get(channel);
        if (channelHandlers) {
          const index = channelHandlers.indexOf(handler);
          if (index > -1) {
            channelHandlers.splice(index, 1);
          }
        }
      };
    },
    clear() {
      events.length = 0;
    },
  };
}

/**
 * Login to Portal and return authenticated client
 *
 * Convenience method for test setup.
 *
 * @returns Authenticated Portal test client with token set
 *
 * @example
 * ```typescript
 * const portalClient = await loginToPortal();
 * // portalClient is now authenticated and ready to use
 * ```
 */
export async function loginToPortal(): Promise<IntegrationTestClient> {
  const portalClient = createPortalTestClient();

  await portalClient.login({
    username: TEST_USERNAME,
    password: TEST_PASSWORD,
  });

  return portalClient;
}

/**
 * Complete integration test setup: login + create entities
 *
 * @param entitySpecs - Entities to create
 * @returns Authenticated portal client and created entity UIDs
 *
 * @example
 * ```typescript
 * const { portalClient, entities } = await setupIntegrationTest([
 *   { kind: 730044, name: 'test-table-001' },
 *   { kind: 730044, name: 'test-pump-001' }
 * ]);
 * const [tableUid, pumpUid] = entities.map(e => e.uid);
 * ```
 */
export async function setupIntegrationTest(entitySpecs: TestEntitySpec[]) {
  const portalClient = await loginToPortal();
  const entities = await createTestEntities(portalClient, entitySpecs);

  return {
    portalClient,
    entities,
  };
}
