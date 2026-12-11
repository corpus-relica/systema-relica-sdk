/**
 * UIDs are text (systema-relica-public#26–#36).
 *
 * A UID is digits ("730044", at most "9007199254740991", no leading zero),
 * or for a number value `#` and the number as written: "#34E-1" is 3.4,
 * "#340E-2" is 3.40, a different number (MDR-003). Portal refuses a UID
 * sent as a JSON number, and a UID is never turned into one:
 * `Number("#34E-1")` is NaN, and a big digit UID loses digits.
 *
 * The rules are @relica/types' (`uid.ts`, `uid-predicates.ts`);
 * `__tests__/uid.test.ts` checks this copy against its edge cases.
 */

/** A UID, as text. */
export type Uid = string;

/** The largest digit UID: Number.MAX_SAFE_INTEGER, as text. */
export const MAX_DIGIT_UID = '9007199254740991';

const DIGIT_UID = /^[1-9][0-9]{0,15}$/;
const NUMBER_UID = /^#(?:0|-?[1-9][0-9]{0,39})(?:E-[1-9][0-9]?)?$/;

/** Whether `value` is a digit UID: no leading zero, at most MAX_DIGIT_UID. */
export function isDigitUid(value: unknown): value is Uid {
  return (
    typeof value === 'string' &&
    DIGIT_UID.test(value) &&
    (value.length < MAX_DIGIT_UID.length || value <= MAX_DIGIT_UID)
  );
}

/** Whether `value` is a number's UID, `#` and the number as written. */
export function isNumberUid(value: unknown): value is Uid {
  return typeof value === 'string' && NUMBER_UID.test(value);
}

/** Whether `value` is a UID: a digit UID or a number's UID. */
export function isUid(value: unknown): value is Uid {
  return isDigitUid(value) || isNumberUid(value);
}

/** Whether `value` is a temporary UID, "1" to "99" (a new thing in a batch or payload). */
export function isTempUid(value: unknown): value is Uid {
  return typeof value === 'string' && /^[1-9][0-9]?$/.test(value);
}

/**
 * A UID in a URL path: a bare `#` would start the fragment and cut the
 * UID off, so "#34E-1" is sent as "%2334E-1".
 */
export function pathUid(uid: Uid): string {
  return encodeURIComponent(uid);
}

/**
 * UID order: digit UIDs first, then numbers' UIDs; each shorter first, then
 * as text (numeric order for digit UIDs, which have no leading zero). Never
 * order UIDs as plain text ("1000000000" sorts before "730000") or as
 * numbers.
 */
export function compareUids(a: Uid, b: Uid): number {
  const hashA = a.startsWith('#') ? 1 : 0;
  const hashB = b.startsWith('#') ? 1 : 0;
  if (hashA !== hashB) return hashA - hashB;
  if (a.length !== b.length) return a.length - b.length;
  return a === b ? 0 : a < b ? -1 : 1;
}

/** `value` as a UID, or an error naming `name` that says how to write one. */
export function requireUid(value: unknown, name: string): Uid {
  if (isUid(value)) return value;
  if (typeof value === 'number') {
    throw new TypeError(`${name} must be a UID as text, not a number: "${value}"`);
  }
  throw new TypeError(
    `${name} must be a UID: digits ("730044") or # and a number ("#34E-1"); got ${JSON.stringify(value)}`
  );
}
