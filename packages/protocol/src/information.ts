import type { Uid } from './uid';
/**
 * Pieces of information (#200)
 *
 * A piece of information (a note, a report, a requirement) is a value of an
 * information kind, not an individual: `info > 1726 > kind`, with its text
 * in that fact's definition columns (systema-relica#1121). What it is about
 * is written subject first, `subject > 5046 > info` by default (any relation
 * in the 1273 cone), and what presents it carrier first, `carrier > 4996 >
 * info`.
 */

/** A subject of a piece of information, and how the information is about it. */
export interface InformationSubjectInput {
  subjectUid: Uid;
  /** A relation in the 1273 cone. Defaults to 5046 "is described in". */
  relationUid?: Uid;
}

/** What `information.record` writes. */
export interface RecordInformationInput {
  /** A short name. Never looked up: every call makes a new piece of information. */
  name: string;
  /** The kind of information it is a value of (e.g. note, 490217). */
  kindUid: Uid;
  text?: string;
  /** What it is about: a UID (about it by 5046), or a subject with its relation. */
  about?: Array<Uid | InformationSubjectInput>;
  /** Individual physical objects it is presented on (4996). */
  carriers?: Uid[];
}

/** What `information.record` answers. */
export interface RecordInformationResult {
  informationUid: Uid;
}

/** A thing a piece of information refers to, by UID and name. */
export interface InformationRef {
  uid: Uid;
  name: string;
}

/**
 * The thing at the other end of an aboutness fact (`subject > 1273-cone >
 * info`), with the relation as stored: a piece's subject, or a piece about
 * a subject.
 */
export interface InformationLink extends InformationRef {
  relationUid: Uid;
  /** The relation's stored phrase, e.g. "is described in". */
  relation: string;
}

/** A piece of information as `information.getPiece` answers it. */
export interface PieceOfInformation {
  uid: Uid;
  name: string;
  /** Its text: the 1726 fact's partial definition. Empty when it has none. */
  text: string;
  /** The kinds it is a value of. */
  kinds: InformationRef[];
  subjects: InformationLink[];
  carriers: InformationRef[];
}
