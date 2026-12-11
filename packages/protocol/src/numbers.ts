/**
 * A number is identified by its written value (systema-relica-public#28,
 * MDR-003): its UID is `#`, a `-` when negative, the digits as written
 * without the point and without leading zeros, then `E-n` for n decimals.
 *
 *   "3.4"  → #34E-1    "3.40" → #340E-2 (a different number)
 *   "0.5"  → #5E-1     "-7"   → #-7      "0" → #0
 *
 * So a number is never looked up by name: its UID follows from the text,
 * and so does its kind (`numberKindOf`). Nothing is tidied: "5" and "5.0"
 * are different numbers, and only the writer knows which was meant.
 * Copied from @relica/types (`number-uids.ts`, `uid-constants.ts`).
 */
import type { Uid } from './uid';

/** The kinds Gellish 2020 classifies every number under, by how it is written. */
export const NUMBER_KINDS = {
  /** 920245 natural number: a positive integer. */
  natural: '920245',
  /** 920005 whole number: zero or a negative integer. */
  integer: '920005',
  /** 928233 to 928236 rational number with one to four decimals. */
  decimals: { 1: '928233', 2: '928234', 3: '928235', 4: '928236' } as Record<number, Uid>,
  /** 920008 rational number: five decimals or more. */
  rational: '920008',
} as const;

const WRITTEN_NUMBER = /^(-?)(0|[1-9][0-9]*)(?:\.([0-9]+))?$/;
const MAX_DIGITS = 40;
const MAX_DECIMALS = 99;

/**
 * The UID of a number from its written text ("3.40" → "#340E-2"), or null
 * when the text isn't plain decimal text in its own canonical writing (no
 * spaces, "+", grouping, exponent, bare point, leading zeros or "-0").
 */
export function numberUidOf(text: string): Uid | null {
  if (typeof text !== 'string') return null;
  const match = WRITTEN_NUMBER.exec(text);
  if (!match) return null;
  const [, sign, whole, decimals = ''] = match;
  const mantissa = `${whole}${decimals}`.replace(/^0+(?=[0-9])/, '');
  if (sign === '-' && mantissa === '0') return null;
  if (mantissa.length > MAX_DIGITS || decimals.length > MAX_DECIMALS) return null;
  return `#${sign}${mantissa}${decimals.length ? `E-${decimals.length}` : ''}`;
}

/**
 * The kind of a number from its written text: a positive integer is a
 * natural number, zero or a negative integer a whole number, one to four
 * decimals a rational number with that many decimals, more a rational
 * number. Null when `numberUidOf` refuses the text.
 */
export function numberKindOf(text: string): Uid | null {
  if (numberUidOf(text) === null) return null;
  const decimals = (text.split('.')[1] ?? '').length;
  if (decimals === 0) {
    return text.startsWith('-') || text === '0' ? NUMBER_KINDS.integer : NUMBER_KINDS.natural;
  }
  return NUMBER_KINDS.decimals[decimals] ?? NUMBER_KINDS.rational;
}

/** How many decimals a number kind fixes: 0 for whole numbers, 1–4 for 928233–928236. */
const DECIMALS_OF: Record<Uid, number> = {
  [NUMBER_KINDS.natural]: 0,
  [NUMBER_KINDS.integer]: 0,
  [NUMBER_KINDS.decimals[1]]: 1,
  [NUMBER_KINDS.decimals[2]]: 2,
  [NUMBER_KINDS.decimals[3]]: 3,
  [NUMBER_KINDS.decimals[4]]: 4,
};

/**
 * A JS number written with the decimals `kind` fixes (10 as a value of
 * 928234 is "10.00"), or null when `kind` fixes no count of decimals
 * (920008, or no number kind) or writing it would lose digits (10.567 with
 * two decimals). A caller that means a particular writing sends text.
 */
export function numberTextFor(value: number, kind: Uid): string | null {
  const decimals = DECIMALS_OF[kind];
  if (decimals === undefined || !Number.isFinite(value)) return null;
  const text = value.toFixed(decimals);
  if (Number(text) !== value) return null;
  return numberKindOf(text) === kind ? text : null;
}
