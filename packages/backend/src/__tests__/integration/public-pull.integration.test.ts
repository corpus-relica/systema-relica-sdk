/**
 * Integration Tests: sdk.pull(uid, spec) — public spec-driven pull (#170)
 *
 * Verifies the public method against a live portal with a non-trivial
 * multi-hop spec. Exercises the same path getAspectsStructured exercises
 * internally, but through the consumer-facing API.
 *
 * Requires a running Portal instance (PORTAL_API_URL).
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { EntityData, EntitySpec } from '@corpus-relica/sdk-protocol';
import {
  IntegrationTestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
} from './test-setup';

// Known Gellish UIDs
const PHYSICAL_OBJECT_KIND = 730044;
const WIDTH_KIND_UID = 550464;
const CM_UNIT = 570399;
const SCALAR_RATIONAL = 928234;

const HAS_AS_ASPECT = 1727;
const IS_CLASSIFIED_AS = 1225;
const HAS_ON_SCALE_AS_VALUE = 5025;

describe('sdk.pull(uid, spec) Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  let testEntityUids: number[] = [];
  let tableUid: number;
  let widthAspectUid: number;
  let widthFactUid: number;

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: 'HugoEbris',
      password: '***REMOVED***',
    });
    expect(loginResponse.success).toBe(true);

    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;

    // Seed a physical object with a quantified aspect so the spec has
    // interesting hops to traverse.
    const entities = await createTestEntities(portalClient, [
      { kind: PHYSICAL_OBJECT_KIND, name: 'test-public-pull-170' },
    ]);
    testEntityUids = entities.map((e) => e.uid);
    [tableUid] = testEntityUids;

    const result = await sdk.physicalObjectOps.addAspect(
      tableUid,
      WIDTH_KIND_UID,
      {
        value: 120,
        scalarKind: SCALAR_RATIONAL,
        unit: CM_UNIT,
        name: 'width-public-pull',
      }
    );
    widthAspectUid = result.aspectUid;
    widthFactUid = result.factUid;

    console.log('Seeded:', { tableUid, widthAspectUid });
  }, 45000);

  afterAll(async () => {
    if (widthFactUid && widthAspectUid) {
      try {
        await sdk.physicalObjectOps.removeAspect(widthFactUid, widthAspectUid);
      } catch (_) { /* ignore */ }
    }
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  test('should pull a single-hop name field', async () => {
    const spec: EntitySpec = {
      name: { _field: 'rh_object_name' },
    };

    const result = await sdk.pull(tableUid, spec);

    expect(result).toBeDefined();
    expect(result._uid).toBe(tableUid);
    // name resolves through the spec field — exact extraction format is
    // portal-internal; we care that the key exists.
    expect(result.name).toBeDefined();
  }, 30000);

  test('should pull a multi-hop spec (aspects + kind + value)', async () => {
    const spec: EntitySpec = {
      aspects: {
        _via: HAS_AS_ASPECT,
        _array: true,
        name: { _field: 'rh_object_name' },
        kind: {
          _via: IS_CLASSIFIED_AS as number,
          name: { _field: 'rh_object_name' },
        },
        value: {
          _via: HAS_ON_SCALE_AS_VALUE,
          name: { _field: 'rh_object_name' },
          uom_uid: { _field: 'uom_uid' },
          uom_name: { _field: 'uom_name' },
        },
      },
    };

    const result = await sdk.pull(tableUid, spec);

    expect(result).toBeDefined();
    expect(result._uid).toBe(tableUid);

    const aspects = result.aspects as EntityData[] | undefined;
    expect(Array.isArray(aspects)).toBe(true);
    expect(aspects!.length).toBeGreaterThanOrEqual(1);

    const width = aspects!.find((a) => a._uid === widthAspectUid);
    expect(width).toBeDefined();

    // Kind hop resolved
    const kind = width!.kind as EntityData | undefined;
    expect(kind).toBeDefined();
    expect(kind!._uid).toBe(WIDTH_KIND_UID);

    // Value hop resolved with UOM metadata. `_field` extractions come back
    // as envelopes: `{_factUid, value}`. Unwrap to compare.
    const value = width!.value as EntityData | undefined;
    expect(value).toBeDefined();
    const uomUid = (value as any).uom_uid;
    const uomUidValue = uomUid?.value ?? uomUid;
    expect(uomUidValue).toBe(CM_UNIT);

    console.log('✓ Multi-hop pull returned expected aspect + kind + value nesting');
  }, 30000);
});
