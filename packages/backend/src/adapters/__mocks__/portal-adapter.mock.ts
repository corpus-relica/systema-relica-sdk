/**
 * Mock Portal API Client for Testing
 *
 * Provides a configurable mock implementation of PortalAPIClient
 * for unit testing domain methods without actual Portal API calls.
 */

import {
  Fact,
  FactBatchResult,
  EntityData,
  MethodInvokeOptions,
  MethodInvokeResult,
  QuintessentialTypeName,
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

/**
 * The quintessential type a fixture's `_taxonomy` implies, most specific
 * first (occurrence is under state, and state under relation), as the
 * resolution layer reports it on `getEntity`. No taxonomy: physical object.
 */
const QUINT_TYPE_ORDER: Array<[number, QuintessentialTypeName]> = [
  [193671, 'occurrence'],
  [790123, 'state'],
  [160170, 'role'],
  [2850, 'relation'],
  [790229, 'aspect'],
  [730044, 'physicalObject'],
];

function quintTypeOf(taxonomy: unknown): QuintessentialTypeName {
  const uids = Array.isArray(taxonomy) ? taxonomy : [];
  return QUINT_TYPE_ORDER.find(([uid]) => uids.includes(uid))?.[1] ?? 'physicalObject';
}
import {
  BackendAuthLoginInput,
  BackendAuthLogoutInput,
  BackendAuthRefreshInput,
  BackendAuthSwitchEnvironmentInput,
  PortalAPIClient,
  PortalRequestContext,
} from '../../core/backend-sdk';
import type { PortalResponse } from '../portal-client';

/** What the mock's invokeMethod() answers, or throws when it's an `Error` */
export type MockInvokeAnswer = MethodInvokeResult | Error;

/** What the mock's queryExecute() answers for a query, in PortalClient's shape */
export type MockQueryAnswer = PortalResponse<{ facts?: Fact[]; totalCount?: number }>;

export interface MockPortalConfig {
  /** Mock data to return from classified() queries - facts with lh_object_uid */
  classifiedData?: Record<number, Array<{ lh_object_uid: number }>>;

  /** Mock data to return from modelPull() queries */
  pullData?: Record<number, EntityData | null>;

  /** Mock data to return from modelScaffold() */
  scaffoldData?: EntityData;

  /** Mock result for submitBatch() */
  submitBatchResult?: FactBatchResult;

  /** Mock result for relate() - matches Portal's nested response structure */
  relateResult?: { success: boolean; data?: { success: boolean; fact?: Fact }; error?: string };

  /** Mock data to return from subtypes() queries */
  subtypesData?: Record<number, any[]>;

  /**
   * Mock answer for invokeMethod(). An `Error` is thrown instead, the way
   * the real client refuses (e.g. `new MethodInvokeError(msg, method, uid, 422)`).
   */
  invokeMethodResult?: MockInvokeAnswer;

  /** Mock answers per method name for invokeMethod(), taking precedence over `invokeMethodResult` */
  invokeMethodResults?: Record<string, MockInvokeAnswer>;

  /** Mock answers for queryExecute(), by the exact GEL query. Others answer no facts. */
  queryExecuteResults?: Record<string, MockQueryAnswer>;

  /**
   * Mock answer for dryRunScript(), or one per call in order (the last
   * repeats). An `Error` is thrown instead.
   */
  dryRunScriptResult?: MockScriptAnswers<DryRunScriptResult>;

  /**
   * Mock answer for commitScript(), or one per call in order (the last
   * repeats). An `Error` is thrown instead (a lost answer).
   */
  commitScriptResult?: MockScriptAnswers<CommitScriptResult>;

  /** Track method calls for assertions */
  trackCalls?: boolean;

  /** Mock auth lifecycle responses */
  authLoginResponse?: any;
  authRefreshResponse?: any;
  authLogoutResponse?: any;
  authSwitchEnvironmentResponse?: any;
}

/** One answer for every call, or one per call in order, the last repeating. */
export type MockScriptAnswers<T> = T | Error | Array<T | Error>;

export interface MockCallRecord {
  method: string;
  args: any[];
  timestamp: number;
}

/**
 * Mock Portal API Client
 *
 * Configurable mock that simulates Portal API responses for testing.
 * Tracks method calls when trackCalls is enabled.
 */
export class MockPortalAPIClient implements PortalAPIClient {
  private config: MockPortalConfig;
  public calls: MockCallRecord[] = [];
  private scriptCallCounts: Record<string, number> = {};

  constructor(config: MockPortalConfig = {}) {
    this.config = {
      trackCalls: true,
      ...config,
    };
  }

  /** The configured answer for this call of a script method. */
  private nextScriptAnswer<T>(method: string, answers: MockScriptAnswers<T> | undefined): T | Error | undefined {
    if (!Array.isArray(answers)) return answers;
    const call = (this.scriptCallCounts[method] = (this.scriptCallCounts[method] ?? 0) + 1);
    return answers[Math.min(call, answers.length) - 1];
  }

  private recordCall(method: string, args: any[]) {
    if (this.config.trackCalls) {
      this.calls.push({
        method,
        args,
        timestamp: Date.now(),
      });
    }
  }

  /**
   * Reset call tracking
   */
  resetCalls() {
    this.calls = [];
  }

  /**
   * Get calls to a specific method
   */
  getCallsTo(method: string): MockCallRecord[] {
    return this.calls.filter(c => c.method === method);
  }

  /**
   * Update mock configuration
   */
  setConfig(config: Partial<MockPortalConfig>) {
    this.config = { ...this.config, ...config };
  }

  // PortalAPIClient interface implementation

  async modelPull(
    userToken: string,
    rootUid: number,
    spec?: any,
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('modelPull', [userToken, rootUid, spec, requestContext]);

    if (this.config.pullData && this.config.pullData[rootUid] !== undefined) {
      const entityData = this.config.pullData[rootUid];

      // Wrap entity data in Portal API response structure
      // PortalClient returns { success, data: { success, result: entityData } }
      return {
        success: true,
        data: {
          success: true,
          result: entityData
        }
      };
    }

    // Default: return null (not found)
    return {
      success: true,
      data: {
        success: true,
        result: null
      }
    };
  }

  async classified(
    userToken: string,
    kindUid: number,
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('classified', [userToken, kindUid, requestContext]);

    if (this.config.classifiedData && this.config.classifiedData[kindUid]) {
      // Wrap in Portal API response structure
      return {
        data: {
          facts: this.config.classifiedData[kindUid],
        },
      };
    }

    // Default: return empty facts array
    return {
      data: {
        facts: [],
      },
    };
  }

  async modelScaffold(
    userToken: string,
    spec: any,
    data: any,
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('modelScaffold', [userToken, spec, data, requestContext]);

    if (this.config.scaffoldData) {
      return this.config.scaffoldData;
    }

    // Default: return scaffolded entity with generated UID
    return {
      uid: Math.floor(Math.random() * 1000000),
      name: data.name || 'Unnamed Entity',
      ...data,
    };
  }

  async modelPersist(
    userToken: string,
    facts: any[],
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('modelPersist', [userToken, facts, requestContext]);
    return { success: true, persisted: facts.length };
  }

  async deleteEntities(
    userToken: string,
    uids: number[],
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('deleteEntities', [userToken, uids, requestContext]);
    return { success: true, deleted: uids.length };
  }

  async deleteFact(
    userToken: string,
    factUid: number,
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('deleteFact', [userToken, factUid, requestContext]);
    return { success: true, data: { success: true, fact_uid: factUid } };
  }

  async relate(
    userToken: string,
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
    additionalFields?: Record<string, any>,
    requestContext?: PortalRequestContext
  ): Promise<{ success: boolean; data?: { success: boolean; fact?: Fact }; error?: string }> {
    this.recordCall('relate', [userToken, lhUid, relTypeUid, rhUid, additionalFields, requestContext]);

    if (this.config.relateResult) {
      return this.config.relateResult;
    }

    // Default: return success with mock fact (matches Portal's nested response structure)
    return {
      success: true,
      data: {
        success: true,
        fact: {
          fact_uid: Math.floor(Math.random() * 1000000),
          lh_object_uid: lhUid,
          rel_type_uid: relTypeUid,
          rh_object_uid: rhUid,
          ...additionalFields,
        } as Fact,
      },
    };
  }

  async unrelate(
    userToken: string,
    lhUid: number,
    relTypeUid: number,
    rhUid: number,
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('unrelate', [userToken, lhUid, relTypeUid, rhUid, requestContext]);
    return { success: true };
  }

  async submitBatch(
    userToken: string,
    facts: Fact[],
    requestContext?: PortalRequestContext
  ): Promise<FactBatchResult> {
    this.recordCall('submitBatch', [userToken, facts, requestContext]);

    if (this.config.submitBatchResult) {
      return this.config.submitBatchResult;
    }

    // Default: return success with fact submission results
    // Map temp UIDs (1-99) to real UIDs for simulation
    const uidMap: Record<number, number> = {};
    facts.forEach((fact) => {
      if (fact.lh_object_uid < 100) {
        uidMap[fact.lh_object_uid] = Math.floor(Math.random() * 1000000);
      }
      if (typeof fact.rh_object_uid === 'number' && fact.rh_object_uid < 100) {
        uidMap[fact.rh_object_uid] = Math.floor(Math.random() * 1000000);
      }
    });

    // Count facts by relation type for summary
    const byRelationType: Record<number, number> = {};
    facts.forEach((fact) => {
      byRelationType[fact.rel_type_uid] = (byRelationType[fact.rel_type_uid] || 0) + 1;
    });

    return {
      success: true,
      facts: facts.map(f => ({
        ...f,
        lh_object_uid: uidMap[f.lh_object_uid] || f.lh_object_uid,
        rh_object_uid: typeof f.rh_object_uid === 'number'
          ? (uidMap[f.rh_object_uid] || f.rh_object_uid)
          : f.rh_object_uid,
      })) as Fact[],
      summary: {
        totalFacts: facts.length,
        byRelationType,
      },
    };
  }

  async subtypes(
    userToken: string,
    kindUid: number,
    requestContext?: PortalRequestContext
  ): Promise<any> {
    this.recordCall('subtypes', [userToken, kindUid, requestContext]);

    if (this.config.subtypesData && this.config.subtypesData[kindUid]) {
      return {
        data: {
          success: true,
          subtypes: this.config.subtypesData[kindUid],
        },
      };
    }

    // Default: return empty subtypes array
    return {
      data: {
        success: true,
        subtypes: [],
      },
    };
  }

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
  ): Promise<{ success: boolean; data?: { facts?: Fact[] } }> {
    this.recordCall('queryExecute', [userToken, query, options, requestContext]);

    const configured = this.config.queryExecuteResults?.[query];
    if (configured) return configured;

    // Default: no facts, in the shape PortalClient answers once it has
    // unwrapped Portal's envelope
    return {
      success: true,
      data: { facts: [] },
    };
  }

  async listCollections(
    userToken: string,
    requestContext?: PortalRequestContext
  ): Promise<CollectionInfo[]> {
    this.recordCall('listCollections', [userToken, requestContext]);
    return [];
  }

  async createCollection(
    userToken: string,
    name: string,
    description?: string,
    requestContext?: PortalRequestContext
  ): Promise<CreatedCollection> {
    this.recordCall('createCollection', [userToken, name, description, requestContext]);
    return { uid: 9000001, name, description };
  }

  async collectionReferences(
    userToken: string,
    collectionUid: number,
    requestContext?: PortalRequestContext
  ): Promise<CollectionReferences> {
    this.recordCall('collectionReferences', [userToken, collectionUid, requestContext]);
    return { uid: collectionUid, count: 0, examples: [] };
  }

  async emptyCollection(
    userToken: string,
    collectionUid: number,
    options?: CollectionRemoveOptions,
    requestContext?: PortalRequestContext
  ): Promise<CollectionEmptied> {
    this.recordCall('emptyCollection', [userToken, collectionUid, options, requestContext]);
    return { uid: collectionUid, name: 'mock', deletedFactCount: 0 };
  }

  async dropCollection(
    userToken: string,
    collectionUid: number,
    options?: CollectionRemoveOptions,
    requestContext?: PortalRequestContext
  ): Promise<CollectionDropped> {
    this.recordCall('dropCollection', [userToken, collectionUid, options, requestContext]);
    return { deletedCollection: { uid: collectionUid, name: 'mock' }, affectedFacts: { count: 0, action: 'deleted' } };
  }

  async previewModel(
    userToken: string,
    model: ModellingPayload,
    requestContext?: PortalRequestContext
  ): Promise<ModelPreview> {
    this.recordCall('previewModel', [userToken, model, requestContext]);
    return { modelType: model.modelType, facts: [], key: 'mock-preview-key' };
  }

  async submitModel(
    userToken: string,
    model: ModellingPayload,
    previewKey?: string,
    requestContext?: PortalRequestContext
  ): Promise<SubmitModelResult> {
    this.recordCall('submitModel', [userToken, model, previewKey, requestContext]);
    return { outcome: 'written', preview: { modelType: model.modelType, facts: [] }, facts: [], factIds: [] };
  }

  async search(
    userToken: string,
    query: string,
    options?: SearchOptions,
    requestContext?: PortalRequestContext
  ): Promise<SearchResult> {
    this.recordCall('search', [userToken, query, options, requestContext]);
    return { hits: [], retrieval: { vectors: 'skipped' } };
  }

  async listMethods(
    userToken: string,
    entityUid: number,
    options?: { forIndividuals?: boolean },
    requestContext?: PortalRequestContext
  ): Promise<MethodList> {
    this.recordCall('listMethods', [userToken, entityUid, options, requestContext]);
    return { entityUid, methods: [] };
  }

  async dryRun(
    userToken: string,
    entityUid: number,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<DryRunResult> {
    this.recordCall('dryRun', [userToken, entityUid, methodName, params, requestContext, options]);
    return { wouldCreate: [], wouldDelete: [] };
  }

  async dryRunScript(
    userToken: string,
    steps: ScriptStep[],
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<DryRunScriptResult> {
    this.recordCall('dryRunScript', [userToken, steps, requestContext, options]);
    const configured = this.nextScriptAnswer('dryRunScript', this.config.dryRunScriptResult);
    if (configured instanceof Error) throw configured;
    if (configured) return configured;
    return { ok: true, steps: [], wouldCreate: [], wouldDelete: [], key: 'mock-key' };
  }

  async commitScript(
    userToken: string,
    steps: ScriptStep[],
    key: string,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<CommitScriptResult> {
    this.recordCall('commitScript', [userToken, steps, key, requestContext, options]);
    const configured = this.nextScriptAnswer('commitScript', this.config.commitScriptResult);
    if (configured instanceof Error) throw configured;
    if (configured) return configured;
    return {
      outcome: 'committed',
      steps: [],
      created: [],
      deleted: [],
      validation: { valid: true, validationErrors: [], checked: 0 },
    };
  }

  async invokeMethod(
    userToken: string,
    entityUid: number,
    methodName: string,
    params?: Record<string, unknown>,
    requestContext?: PortalRequestContext,
    options?: MethodInvokeOptions
  ): Promise<MethodInvokeResult> {
    this.recordCall('invokeMethod', [userToken, entityUid, methodName, params, requestContext, options]);

    // Check per-method answers first, then fall back to the single answer
    const configured =
      (methodName && this.config.invokeMethodResults?.[methodName]) || this.config.invokeMethodResult;
    if (configured instanceof Error) {
      throw configured;
    }
    if (configured) {
      return configured;
    }

    // Auto-generate getEntity response from pullData if available
    if (methodName === 'getEntity' && this.config.pullData && entityUid in this.config.pullData) {
      const entityData = this.config.pullData[entityUid];
      if (!entityData) {
        return { createdFacts: [], deletedFacts: [], entities: [], facts: [] };
      }
      return {
        createdFacts: [],
        deletedFacts: [],
        entities: [{
          uid: entityData._uid,
          quintType: quintTypeOf(entityData._taxonomy),
          nature: 'individual',
          model: entityData,
        }],
        facts: [],
      };
    }

    // Default: a mock entity UID
    return {
      createdFacts: [Math.floor(Math.random() * 1000000)],
      entityUid: Math.floor(Math.random() * 1000000),
    };
  }

  async login(input: BackendAuthLoginInput): Promise<any> {
    this.recordCall('login', [input]);
    if (this.config.authLoginResponse) {
      return this.config.authLoginResponse;
    }
    return {
      success: true,
      access_token: `mock-access-token-${input.username}`,
      refresh_token: 'mock-refresh-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 1,
        username: input.username,
      },
      defaultCollectionId: 100,
      visibleCollections: [100],
      environmentId: 'env-a',
    };
  }

  async refresh(input: BackendAuthRefreshInput): Promise<any> {
    this.recordCall('refresh', [input]);
    if (this.config.authRefreshResponse) {
      return this.config.authRefreshResponse;
    }
    return {
      success: true,
      access_token: 'mock-refreshed-access-token',
      refresh_token: input.refresh_token,
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 1,
        username: 'mock-user',
      },
      defaultCollectionId: 100,
      visibleCollections: [100],
      environmentId: 'env-a',
    };
  }

  async logout(input: BackendAuthLogoutInput): Promise<any> {
    this.recordCall('logout', [input]);
    if (this.config.authLogoutResponse) {
      return this.config.authLogoutResponse;
    }
    return {
      success: true,
      message: 'Logged out',
    };
  }

  async switchEnvironment(input: BackendAuthSwitchEnvironmentInput): Promise<any> {
    this.recordCall('switchEnvironment', [input]);
    if (this.config.authSwitchEnvironmentResponse) {
      return this.config.authSwitchEnvironmentResponse;
    }
    return {
      success: true,
      access_token: 'mock-switched-access-token',
      refresh_token: input.refresh_token ?? 'mock-refresh-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 1,
        username: 'mock-user',
      },
      defaultCollectionId: 100,
      visibleCollections: [100],
      environmentId: input.environmentId,
    };
  }
}

/**
 * Create a mock Portal client with sensible defaults
 */
export function createMockPortalClient(config: MockPortalConfig = {}): MockPortalAPIClient {
  return new MockPortalAPIClient(config);
}
