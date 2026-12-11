/**
 * Physical Object Structured Aspect Tests
 *
 * Tests for getAspectsStructured which returns typed StructuredAspect objects
 * that distinguish qualified (categorical) from quantified (numeric) aspects.
 */

import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

/** Test UIDs */
const OBJECT_UID = '10001';
const WIDTH_ASPECT_UID = '50001';
const COLOR_ASPECT_UID = '50002';
const WIDTH_KIND_UID = '550464';
const COLOR_KIND_UID = '550100';
const WIDTH_VALUE_UID = '60001';
const BLUE_UID = '70001';

describe('PhysicalObjectOperations - getAspectsStructured', () => {
  function createSdk(pullData?: Record<number, any>) {
    const mockPortalClient = createTestPortalClient({
      pullData: pullData as any,
    });

    const sdk = new RelicaBackendSDK(
      mockPortalClient,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    return { sdk, mockPortalClient };
  }

  it('should return quantified aspect with value and unit', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
        aspects: [
          {
            _uid: WIDTH_ASPECT_UID,
            _taxonomy: ['730000', '790229', WIDTH_KIND_UID],
            name: { value: 'width' },
            value: {
              _uid: WIDTH_VALUE_UID,
              _taxonomy: [],
              name: { value: '120' },
              uom_uid: { value: '570423' },
              uom_name: { value: 'mm' },
            },
          },
        ],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      uid: WIDTH_ASPECT_UID,
      kindUid: WIDTH_KIND_UID,
      kindName: 'width',
      isQualified: false,
      value: '120',
      unitName: 'mm',
      unitUid: '570423',
    });
  });

  it('should return qualified aspect with qualification name and UID', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
        aspects: [
          {
            _uid: COLOR_ASPECT_UID,
            _taxonomy: ['730000', '790229', COLOR_KIND_UID],
            name: { value: 'colour' },
            qualification: {
              _uid: BLUE_UID,
              _taxonomy: [],
              name: { value: 'blue' },
            },
          },
        ],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      uid: COLOR_ASPECT_UID,
      kindUid: COLOR_KIND_UID,
      kindName: 'colour',
      isQualified: true,
      qualificationName: 'blue',
      qualificationUid: BLUE_UID,
    });
  });

  it('should return empty array for entity with no aspects', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toEqual([]);
  });

  it('should handle mixed quantified and qualified aspects', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
        aspects: [
          {
            _uid: WIDTH_ASPECT_UID,
            _taxonomy: ['730000', '790229', WIDTH_KIND_UID],
            name: { value: 'width' },
            value: {
              _uid: WIDTH_VALUE_UID,
              _taxonomy: [],
              name: { value: '200' },
              uom_uid: { value: '570423' },
              uom_name: { value: 'mm' },
            },
          },
          {
            _uid: COLOR_ASPECT_UID,
            _taxonomy: ['730000', '790229', COLOR_KIND_UID],
            name: { value: 'colour' },
            qualification: {
              _uid: BLUE_UID,
              _taxonomy: [],
              name: { value: 'blue' },
            },
          },
        ],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toHaveLength(2);

    const quantified = result.find((a) => a.uid === WIDTH_ASPECT_UID)!;
    expect(quantified.isQualified).toBe(false);
    expect(quantified.value).toBe('200');
    expect(quantified.unitName).toBe('mm');
    expect(quantified.kindName).toBe('width');

    const qualified = result.find((a) => a.uid === COLOR_ASPECT_UID)!;
    expect(qualified.isQualified).toBe(true);
    expect(qualified.qualificationName).toBe('blue');
    expect(qualified.kindName).toBe('colour');
  });

  it('should handle aspect with no value or qualification yet', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
        aspects: [
          {
            _uid: WIDTH_ASPECT_UID,
            _taxonomy: ['730000', '790229', WIDTH_KIND_UID],
            name: { value: 'width' },
            // No value or qualification — empty/new aspect
          },
        ],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      uid: WIDTH_ASPECT_UID,
      kindUid: WIDTH_KIND_UID,
      kindName: 'width',
      isQualified: false,
    });
  });

  it('should use kind from IS_CLASSIFIED_AS when available', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
        aspects: [
          {
            _uid: WIDTH_ASPECT_UID,
            // No _taxonomy on nested aspect (matches real Portal behavior)
            name: { value: 'width-instance' },
            kind: {
              _uid: WIDTH_KIND_UID,
              name: { value: 'breadth' },
            },
            value: {
              _uid: WIDTH_VALUE_UID,
              name: { value: '120' },
              uom_uid: { value: '570423' },
              uom_name: { value: 'mm' },
            },
          },
        ],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toHaveLength(1);
    // kindUid and kindName come from the `kind` field (IS_CLASSIFIED_AS), not _taxonomy
    expect(result[0].kindUid).toBe(WIDTH_KIND_UID);
    expect(result[0].kindName).toBe('breadth');
    expect(result[0].value).toBe('120');
  });

  it('should fall back to ASPECT UID when taxonomy has only top-level entries', async () => {
    const { sdk } = createSdk({
      [OBJECT_UID]: {
        _uid: OBJECT_UID,
        _taxonomy: ['730000', '730044'],
        aspects: [
          {
            _uid: '99999',
            _taxonomy: ['730000', '790229'], // Only ANYTHING and ASPECT
            name: { value: 'unknown' },
          },
        ],
      },
    });

    const result = await sdk.physicalObjectOps.getAspectsStructured(OBJECT_UID);

    expect(result).toHaveLength(1);
    expect(result[0].kindUid).toBe('790229'); // Falls back to ASPECT
  });
});
