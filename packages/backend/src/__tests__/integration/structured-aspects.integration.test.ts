/**
 * Integration Tests: getAspectsStructured
 *
 * Tests the full round-trip of creating physical objects with both
 * quantified and qualified aspects, then verifying getAspectsStructured
 * returns correctly typed StructuredAspect objects.
 *
 * Requires a running Portal instance.
 *
 * Issue: #131
 */

import { IBackendSDK } from '../../core/backend-sdk';
import {
  IntegrationTestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
} from './test-setup';

// Known Gellish UIDs
const COLOUR_KIND_UID = 550003;   // "colour" — qualified aspect kind
const WIDTH_KIND_UID = 550464;    // "width" / "breadth" — quantified aspect kind
const HEIGHT_KIND_UID = 550465;   // "height" — quantified aspect kind
const CM_UNIT = 570399;           // centimeter UOM
const SCALAR_RATIONAL = 928234;   // rational number with two decimals

describe('getAspectsStructured Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  let testEntityUids: number[] = [];
  let tableUid: number;

  beforeAll(async () => {
    // Login
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: 'HugoEbris',
      password: '***REMOVED***',
    });
    expect(loginResponse.success).toBe(true);

    // Create SDK
    const testSdk = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk.sdk;

    // Create test physical object
    const entities = await createTestEntities(portalClient, [
      { kind: 730044, name: 'test-structured-aspects-001' },
    ]);
    testEntityUids = entities.map((e) => e.uid);
    [tableUid] = testEntityUids;

    console.log('Created test entity:', { tableUid });
  }, 30000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, testEntityUids);
  }, 30000);

  describe('Empty object', () => {
    test('should return empty array for object with no aspects', async () => {
      const result = await sdk.physicalObjectOps.getAspectsStructured(tableUid);

      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(0);

      console.log('✓ Empty object returns []');
    });
  });

  describe('Quantified aspect', () => {
    let widthAspectUid: number;
    let widthFactUid: number;

    afterAll(async () => {
      if (widthAspectUid && widthFactUid) {
        try {
          await sdk.physicalObjectOps.removeAspect(widthFactUid, widthAspectUid);
        } catch (_) { /* ignore */ }
      }
    }, 30000);

    test('should return correct structure for quantified aspect', async () => {
      // Add width = 120 cm
      const result = await sdk.physicalObjectOps.addAspect(
        tableUid,
        WIDTH_KIND_UID,
        {
          value: 120,
          scalarKind: SCALAR_RATIONAL,
          unit: CM_UNIT,
          name: 'width-structured-test',
        }
      );
      widthAspectUid = result.aspectUid;
      widthFactUid = result.factUid;

      console.log('Created quantified aspect:', { widthAspectUid, widthFactUid });

      const structured = await sdk.physicalObjectOps.getAspectsStructured(tableUid);

      console.log('Structured result:', JSON.stringify(structured, null, 2));

      expect(structured.length).toBeGreaterThanOrEqual(1);

      const width = structured.find((a) => a.uid === widthAspectUid);
      expect(width).toBeDefined();

      // Core discrimination
      expect(width!.isQualified).toBe(false);

      // Kind info from IS_CLASSIFIED_AS traversal
      expect(width!.kindUid).toBe(WIDTH_KIND_UID);
      expect(width!.kindName).toBeTruthy(); // "breadth" in Gellish

      // Value and UOM
      expect(width!.value).toBe('120.00');
      expect(width!.unitUid).toBe(CM_UNIT);

      // Should NOT have qualification fields
      expect(width!.qualificationName).toBeUndefined();
      expect(width!.qualificationUid).toBeUndefined();

      console.log('✓ Quantified aspect:', {
        kindName: width!.kindName,
        kindUid: width!.kindUid,
        isQualified: width!.isQualified,
        value: width!.value,
        unitUid: width!.unitUid,
      });
    }, 30000);
  });

  describe('Qualified aspect', () => {
    let colourAspectUid: number;
    let colourFactUid: number;

    afterAll(async () => {
      if (colourAspectUid && colourFactUid) {
        try {
          await sdk.physicalObjectOps.removeAspect(colourFactUid, colourAspectUid);
        } catch (_) { /* ignore */ }
      }
    }, 30000);

    test('should return correct structure for qualified aspect', async () => {
      // Get a valid qualification UID for colour
      const qualifications = await sdk.aspects.getQualificationsForKind(COLOUR_KIND_UID);
      expect(qualifications.length).toBeGreaterThan(0);
      const qual = qualifications[0];

      console.log(`Using qualification: ${qual.name} (${qual.uid}) for colour aspect`);

      // Add colour aspect qualified with the picked qualification
      const result = await sdk.physicalObjectOps.addAspect(
        tableUid,
        COLOUR_KIND_UID,
        {
          qualification: qual.uid,
          name: 'colour-structured-test',
        }
      );
      colourAspectUid = result.aspectUid;
      colourFactUid = result.factUid;

      console.log('Created qualified aspect:', { colourAspectUid, colourFactUid });

      const structured = await sdk.physicalObjectOps.getAspectsStructured(tableUid);

      console.log('Structured result:', JSON.stringify(structured, null, 2));

      const colour = structured.find((a) => a.uid === colourAspectUid);
      expect(colour).toBeDefined();

      // Core discrimination
      expect(colour!.isQualified).toBe(true);

      // Kind info from IS_CLASSIFIED_AS traversal
      expect(colour!.kindUid).toBe(COLOUR_KIND_UID);
      expect(colour!.kindName).toBeTruthy(); // "colour"

      // Qualification resolved correctly
      expect(colour!.qualificationUid).toBe(qual.uid);
      expect(colour!.qualificationName).toBe(qual.name);

      // Should NOT have quantified fields
      expect(colour!.value).toBeUndefined();
      expect(colour!.unitName).toBeUndefined();
      expect(colour!.unitUid).toBeUndefined();

      console.log('✓ Qualified aspect:', {
        kindName: colour!.kindName,
        kindUid: colour!.kindUid,
        isQualified: colour!.isQualified,
        qualificationUid: colour!.qualificationUid,
        qualificationName: colour!.qualificationName,
      });
    }, 30000);
  });

  describe('Mixed aspects', () => {
    let widthUid: number;
    let widthFUid: number;
    let heightUid: number;
    let heightFUid: number;
    let colourUid: number;
    let colourFUid: number;

    afterAll(async () => {
      const pairs: [number, number][] = [[widthFUid, widthUid], [heightFUid, heightUid], [colourFUid, colourUid]];
      for (const [fUid, aUid] of pairs) {
        if (fUid && aUid) {
          try {
            await sdk.physicalObjectOps.removeAspect(fUid, aUid);
          } catch (_) { /* ignore */ }
        }
      }
    }, 30000);

    test('should correctly distinguish mixed quantified and qualified aspects', async () => {
      // Get a qualification for colour
      const qualifications = await sdk.aspects.getQualificationsForKind(COLOUR_KIND_UID);
      expect(qualifications.length).toBeGreaterThan(0);
      const qual = qualifications[0];

      // Create three aspects
      const widthResult = await sdk.physicalObjectOps.addAspect(
        tableUid,
        WIDTH_KIND_UID,
        { value: 200, scalarKind: SCALAR_RATIONAL, unit: CM_UNIT, name: 'width-mixed' }
      );
      widthUid = widthResult.aspectUid;
      widthFUid = widthResult.factUid;

      const heightResult = await sdk.physicalObjectOps.addAspect(
        tableUid,
        HEIGHT_KIND_UID,
        { value: 75, scalarKind: SCALAR_RATIONAL, unit: CM_UNIT, name: 'height-mixed' }
      );
      heightUid = heightResult.aspectUid;
      heightFUid = heightResult.factUid;

      const colourResult = await sdk.physicalObjectOps.addAspect(
        tableUid,
        COLOUR_KIND_UID,
        { qualification: qual.uid, name: 'colour-mixed' }
      );
      colourUid = colourResult.aspectUid;
      colourFUid = colourResult.factUid;

      console.log('Created mixed aspects:', { widthUid, heightUid, colourUid });

      const structured = await sdk.physicalObjectOps.getAspectsStructured(tableUid);

      console.log('Mixed structured result:', JSON.stringify(structured, null, 2));

      expect(structured.length).toBeGreaterThanOrEqual(3);

      // Verify width (quantified)
      const width = structured.find((a) => a.uid === widthUid);
      expect(width).toBeDefined();
      expect(width!.isQualified).toBe(false);
      expect(width!.kindUid).toBe(WIDTH_KIND_UID);
      expect(width!.value).toBe('200.00');
      expect(width!.unitUid).toBe(CM_UNIT);

      // Verify height (quantified)
      const height = structured.find((a) => a.uid === heightUid);
      expect(height).toBeDefined();
      expect(height!.isQualified).toBe(false);
      expect(height!.kindUid).toBe(HEIGHT_KIND_UID);
      expect(height!.value).toBe('75.00');
      expect(height!.unitUid).toBe(CM_UNIT);

      // Verify colour (qualified)
      const colour = structured.find((a) => a.uid === colourUid);
      expect(colour).toBeDefined();
      expect(colour!.isQualified).toBe(true);
      expect(colour!.kindUid).toBe(COLOUR_KIND_UID);
      expect(colour!.qualificationUid).toBe(qual.uid);
      expect(colour!.qualificationName).toBe(qual.name);

      // All have kind info
      for (const aspect of [width!, height!, colour!]) {
        expect(aspect.kindUid).toBeGreaterThan(0);
        expect(aspect.kindName).toBeTruthy();
      }

      console.log('✓ Mixed aspects correctly distinguished:');
      console.log(`  width:  isQualified=${width!.isQualified}, kindUid=${width!.kindUid}, kindName=${width!.kindName}`);
      console.log(`  height: isQualified=${height!.isQualified}, kindUid=${height!.kindUid}, kindName=${height!.kindName}`);
      console.log(`  colour: isQualified=${colour!.isQualified}, kindUid=${colour!.kindUid}, kindName=${colour!.kindName}`);
    }, 45000);
  });

  describe('Number entity reuse', () => {
    let table2Uid: number;
    let aspect1Uid: number;
    let aspect1FactUid: number;
    let aspect2Uid: number;
    let aspect2FactUid: number;

    beforeAll(async () => {
      // Create a second physical object
      const entities = await createTestEntities(portalClient, [
        { kind: 730044, name: 'test-reuse-obj-001' },
      ]);
      table2Uid = entities[0].uid;
      testEntityUids.push(table2Uid);
    }, 30000);

    afterAll(async () => {
      if (aspect1Uid && aspect1FactUid) {
        try { await sdk.physicalObjectOps.removeAspect(aspect1FactUid, aspect1Uid); } catch (_) { /* ignore */ }
      }
      if (aspect2Uid && aspect2FactUid) {
        try { await sdk.physicalObjectOps.removeAspect(aspect2FactUid, aspect2Uid); } catch (_) { /* ignore */ }
      }
    }, 30000);

    test('should reuse existing number entity when same value is added twice', async () => {
      // Add width = 120 cm to first object
      const result1 = await sdk.physicalObjectOps.addAspect(
        tableUid,
        WIDTH_KIND_UID,
        { value: 120, scalarKind: SCALAR_RATIONAL, unit: CM_UNIT, name: 'reuse-width-1' }
      );
      aspect1Uid = result1.aspectUid;
      aspect1FactUid = result1.factUid;

      // Get the value entity UID from the first aspect
      const structured1 = await sdk.physicalObjectOps.getAspectsStructured(tableUid);
      const width1 = structured1.find((a) => a.uid === aspect1Uid);
      expect(width1).toBeDefined();
      expect(width1!.value).toBe('120.00');

      // Pull the raw aspect to get the value entity UID (bypasses resolution layer
      // because we need the specific value UID at the HAS_AS_ASPECT→HAS_ON_SCALE_AS_VALUE edge).
      const rawAspect1Resp = await sdk.portal.modelPull(
        sdk._resolveAuthContext().token,
        tableUid,
        {
          aspects: {
            _via: 1727,
            _array: true,
            value: { _via: 5025 },
          },
        }
      );
      const rawAspect1 = rawAspect1Resp.data?.result ?? {};
      const rawWidth1 = (rawAspect1.aspects as any[])?.find((a: any) => a._uid === aspect1Uid);
      const valueUid1 = rawWidth1?.value?._uid;
      expect(valueUid1).toBeGreaterThan(0);

      console.log(`First aspect: aspectUid=${aspect1Uid}, valueUid=${valueUid1}`);

      // Add width = 120 cm to second object (same value)
      const result2 = await sdk.physicalObjectOps.addAspect(
        table2Uid,
        WIDTH_KIND_UID,
        { value: 120, scalarKind: SCALAR_RATIONAL, unit: CM_UNIT, name: 'reuse-width-2' }
      );
      aspect2Uid = result2.aspectUid;
      aspect2FactUid = result2.factUid;

      // Get the value entity UID from the second aspect (see note above on raw pull).
      const rawAspect2Resp = await sdk.portal.modelPull(
        sdk._resolveAuthContext().token,
        table2Uid,
        {
          aspects: {
            _via: 1727,
            _array: true,
            value: { _via: 5025 },
          },
        }
      );
      const rawAspect2 = rawAspect2Resp.data?.result ?? {};
      const rawWidth2 = (rawAspect2.aspects as any[])?.find((a: any) => a._uid === aspect2Uid);
      const valueUid2 = rawWidth2?.value?._uid;
      expect(valueUid2).toBeGreaterThan(0);

      console.log(`Second aspect: aspectUid=${aspect2Uid}, valueUid=${valueUid2}`);

      // THE KEY ASSERTION: both aspects should reference the SAME value entity
      expect(valueUid2).toBe(valueUid1);

      console.log(`✓ Number entity reused: both aspects point to value entity ${valueUid1}`);
    }, 45000);
  });
});
