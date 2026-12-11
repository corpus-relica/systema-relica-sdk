/**
 * Scalar Kind UIDs from the Gellish number taxonomy.
 *
 * Number taxonomy hierarchy:
 *   number -> rational number -> rational number with N decimals
 *          -> integer number
 *          -> natural number
 *          -> real number
 *          -> imaginary number
 *          -> irrational number
 *
 * Numeric values in Gellish are entities - e.g. "30" is a qualification
 * of "rational number with two decimals". The scalar kind selects which
 * number type to use when creating value entities via addAspect.
 */
export const ScalarKinds = {
  RATIONAL_NUMBER: '928234',
  INTEGER: '920005',
  // TODO: verify these UIDs against the KG
  // NATURAL_NUMBER: TBD,
  // REAL_NUMBER: TBD,
} as const;

export type ScalarKind = (typeof ScalarKinds)[keyof typeof ScalarKinds];
