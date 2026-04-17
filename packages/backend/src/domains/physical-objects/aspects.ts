/**
 * Physical Object Aspect Operations
 *
 * Handles aspect lifecycle for physical objects using relation UID 1727 (HAS_AS_ASPECT).
 * Aspects represent properties, qualities, and characteristics of physical objects.
 *
 * Unlike parts/connections which relate existing entities, aspects must be:
 * - CREATED then related (addAspect)
 * - UNRELATED then DELETED when removed (removeAspect) - aspects have no independent existence
 */

import {
  EntityData,
  QuintessentialTypes,
  IS_CLASSIFIED_AS,
} from '@corpus-relica/sdk-protocol';
import { AspectOperationsContext } from '../shared/aspects';

export { addAspect, AspectOperationsContext } from '../shared/aspects';

/** Relation UID for "has as aspect" */
const HAS_AS_ASPECT = 1727;

/** Relation UID for "has on scale as value" */
const HAS_ON_SCALE_AS_VALUE = 5025;

/** Relation UID for "is qualified as" */
const IS_QUALIFIED_AS = 5020;

/**
 * Structured representation of an aspect for display and narration
 *
 * Provides a typed, flat format that distinguishes qualified (categorical)
 * from quantified (numeric) aspects without requiring callers to understand
 * the underlying graph structure.
 */
export interface StructuredAspect {
  /** Aspect instance UID */
  uid: number;
  /** Aspect kind UID (most specific ASPECT subtype in taxonomy) */
  kindUid: number;
  /** Aspect kind name (e.g. "height", "color") */
  kindName: string;
  /** true = qualified (categorical), false = quantified (numeric) */
  isQualified: boolean;
  /** Numeric value (quantified aspects only) */
  value?: number | string;
  /** Unit of measure name (quantified aspects only, e.g. "cm") */
  unitName?: string;
  /** Unit of measure UID (quantified aspects only) */
  unitUid?: number;
  /** Qualification name (qualified aspects only, e.g. "blue") */
  qualificationName?: string;
  /** Qualification UID (qualified aspects only) */
  qualificationUid?: number;
}

/**
 * Get aspects of a physical object
 *
 * Retrieves all aspects attached to a physical object via HAS_AS_ASPECT.
 * Each aspect includes its value if available.
 *
 * @param ctx - Operation context with SDK, Portal, and userToken
 * @param objectUid - UID of the physical object
 * @param options - Optional configuration
 * @param options.kindUid - Filter by aspect kind UID
 * @returns Array of aspect entities with values
 *
 * @example
 * const aspects = await getAspects(ctx, tableUid);
 * const widthAspects = await getAspects(ctx, tableUid, { kindUid: 550464 });
 */
/**
 * Well-known top-level UIDs to exclude when extracting aspect kind UID from taxonomy
 */
const TOP_LEVEL_UIDS = new Set([
  730000,  // ANYTHING
  790229,  // ASPECT
]);

/**
 * Extract the most specific aspect kind UID from taxonomy
 *
 * Filters out well-known top-level UIDs (ANYTHING, ASPECT) and returns the
 * last remaining entry, which is typically the most specific kind.
 */
function extractKindUid(taxonomy: number[]): number {
  const specific = taxonomy.filter((uid) => !TOP_LEVEL_UIDS.has(uid));
  return specific.length > 0
    ? specific[specific.length - 1]
    : QuintessentialTypes.ASPECT;
}

/**
 * Get aspects of a physical object in a structured format
 *
 * Returns typed StructuredAspect objects that distinguish qualified (categorical)
 * from quantified (numeric) aspects with resolved values and names.
 *
 * Uses a single pull spec that captures both the quantified value path
 * (HAS_ON_SCALE_AS_VALUE 5025) and qualified path (IS_QUALIFIED_AS 5020)
 * to avoid N+1 queries.
 *
 * @param ctx - Operation context with SDK and Portal
 * @param objectUid - UID of the physical object
 * @returns Array of structured aspect objects
 *
 * @example
 * const aspects = await getAspectsStructured(ctx, tableUid);
 * for (const a of aspects) {
 *   if (a.isQualified) {
 *     console.log(`${a.kindName}: ${a.qualificationName}`); // "color: blue"
 *   } else {
 *     console.log(`${a.kindName}: ${a.value} ${a.unitName}`); // "width: 120 cm"
 *   }
 * }
 */
export async function getAspectsStructured(
  ctx: AspectOperationsContext,
  objectUid: number
): Promise<StructuredAspect[]> {
  const spec = {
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
      qualification: {
        _via: IS_QUALIFIED_AS,
        name: { _field: 'rh_object_name' },
      },
    },
  };

  // Internal multi-hop hydration — the resolution layer's canonical specs
  // don't combine aspect kind + value + qualification in one pass. This is an
  // implementation detail, not a consumer-facing spec escape hatch.
  const token = ctx.sdk._resolveAuthContext().token;
  const response = await ctx.portal.modelPull(token, objectUid, spec);
  const entity = (response.data?.result || {}) as EntityData;
  const aspects = (entity.aspects || []) as EntityData[];

  return aspects.map((aspect) => {
    // Kind info from IS_CLASSIFIED_AS traversal
    const kindData = aspect.kind as EntityData | undefined;
    const kindUid = kindData?._uid as number ?? extractKindUid((aspect._taxonomy || []) as number[]);
    const kindName = extractFieldValue(kindData?.name) || extractFieldValue(aspect.name) || '';

    const qualification = aspect.qualification as EntityData | undefined;
    const valueData = aspect.value as EntityData | undefined;

    const hasQualification = qualification != null && qualification._uid != null;

    if (hasQualification) {
      return {
        uid: aspect._uid,
        kindUid,
        kindName,
        isQualified: true,
        qualificationName: extractFieldValue(qualification!.name) || '',
        qualificationUid: qualification!._uid,
      } as StructuredAspect;
    }

    // Quantified (or empty aspect with no value yet)
    const result: StructuredAspect = {
      uid: aspect._uid,
      kindUid,
      kindName,
      isQualified: false,
    };

    if (valueData != null && valueData._uid != null) {
      result.value = extractFieldValue(valueData.name) || undefined;
      result.unitName = extractFieldValue(valueData.uom_name) || undefined;

      const rawUomUid = typeof valueData.uom_uid === 'object' && valueData.uom_uid !== null
        ? (valueData.uom_uid as any).value
        : valueData.uom_uid;
      result.unitUid = typeof rawUomUid === 'number' ? rawUomUid : undefined;
    }

    return result;
  });
}

/**
 * Extract a scalar value from a Portal Pull API V2 field.
 *
 * Fields come back as either:
 *   - `{ _factUid: number, value: string }` (standard Pull V2 wrapper)
 *   - A plain string (in some contexts)
 *   - null/undefined
 */
function extractFieldValue(field: unknown): string | undefined {
  if (field == null) return undefined;
  if (typeof field === 'string') return field;
  if (typeof field === 'object' && 'value' in (field as any)) {
    return String((field as any).value);
  }
  return String(field);
}
