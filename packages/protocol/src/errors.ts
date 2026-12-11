import type { DryRunValidation, ScriptCommitRefusal, ScriptFailedStep } from './methods';
import type { Uid } from './uid';

/**
 * Authentication error thrown when a user token is required but not provided.
 *
 * Consuming apps can catch this with `instanceof AuthenticationError`
 * and map it to HTTP 401 responses.
 */
export class AuthenticationError extends Error {
  readonly code = 'AUTHENTICATION_REQUIRED';

  constructor(message = 'User authentication required for data access') {
    super(message);
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

/**
 * Thrown when the method runtime is unavailable (e.g., Portal endpoint
 * not deployed, Archivist runtime not initialized).
 */
export class MethodRuntimeUnavailableError extends Error {
  readonly code = 'METHOD_RUNTIME_UNAVAILABLE';

  constructor(
    message = 'Method runtime is not available',
    public readonly methodName?: string,
  ) {
    super(message);
    this.name = 'MethodRuntimeUnavailableError';
    Object.setPrototypeOf(this, MethodRuntimeUnavailableError.prototype);
  }
}

/**
 * Thrown when a Portal call that answers data (not a `PortalResponse`)
 * fails. `statusCode` is the HTTP status when there was one (a refusal
 * answered with a 2xx `{success:false}` keeps its 2xx); `body` is Portal's
 * whole answer, so a refusal's extra fields (`reasons`, `matches`, …)
 * aren't lost.
 */
export class PortalRequestError extends Error {
  readonly code = 'PORTAL_REQUEST_FAILED';

  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = 'PortalRequestError';
    Object.setPrototypeOf(this, PortalRequestError.prototype);
  }
}

/**
 * One fact Submit's check refused, as a refused invoke's message names it:
 * by its triple's names (or UIDs), never a fact UID — the invoke was rolled
 * back, so the fact never existed (systema-relica#1266).
 */
export interface FactRefusal {
  lh: string;
  rel: string;
  rh: string;
  reason: string;
}

/**
 * Parse the per-fact lines of a refused invoke's message.
 *
 * Archivist writes the headline ("Submit's check refuses what this method
 * would write. Nothing was written."), then one `lh / rel / rh: reason` line
 * per refused fact (the first 10), then "and N more" when there were more.
 * Lines that aren't fact lines (the headline, a check's own message) are
 * skipped.
 */
export function parseFactRefusals(message: string): { refusals: FactRefusal[]; more: number } {
  const refusals: FactRefusal[] = [];
  let more = 0;
  for (const line of message.split('\n')) {
    const andMore = /^and (\d+) more$/.exec(line.trim());
    if (andMore) {
      more = Number(andMore[1]);
      continue;
    }
    const fact = /^(.+?) \/ (.+?) \/ (.+?): (.+)$/.exec(line);
    if (fact) {
      refusals.push({ lh: fact[1], rel: fact[2], rh: fact[3], reason: fact[4] });
    }
  }
  return { refusals, more };
}

/**
 * A fact that wasn't written because it already exists (systema-relica#810,
 * #1324), and the existing fact's UID: a caller that only wants the fact to
 * exist can take that as done.
 */
export interface DuplicateFact {
  /** The fact as Archivist describes it: "lh rel rh" by name. */
  description: string;
  factUid: Uid;
}

/**
 * Parse a duplicate refusal: "Not written: <fact> already exists (fact N);
 * <fact> already exists (fact M); and K more." (the first 10 named).
 */
export function parseDuplicateFacts(message: string): { duplicates: DuplicateFact[]; more: number } {
  const body = /^Not written: ([\s\S]*?)\.?$/.exec(message.trim());
  if (!body) return { duplicates: [], more: 0 };
  const duplicates: DuplicateFact[] = [];
  let more = 0;
  for (const part of body[1].split('; ')) {
    const andMore = /^and (\d+) more$/.exec(part);
    if (andMore) {
      more = Number(andMore[1]);
      continue;
    }
    const duplicate = /^(.+) already exists \(fact (\d+)\)$/.exec(part);
    if (duplicate) {
      duplicates.push({ description: duplicate[1], factUid: duplicate[2] });
    }
  }
  return { duplicates, more };
}

/**
 * Thrown when a method invocation fails (method exists but execution errored).
 *
 * `statusCode` tells the kinds of failure apart: 403 is "not allowed" (e.g. a
 * target collection the caller doesn't own), 422 is "refused": the method
 * failed, a fact it would write already exists, or Submit's check refused
 * what it would write (e.g. a thing left without a supertype or
 * classification). On a 422:
 * - `refusals`: Submit's per-fact reasons;
 * - `duplicates`: the facts that already exist, with their UIDs;
 * - `refusalsNotShown`: how many of either the message left out.
 */
export class MethodInvokeError extends Error {
  readonly code = 'METHOD_INVOKE_FAILED';
  readonly refusals: FactRefusal[];
  readonly duplicates: DuplicateFact[];
  readonly refusalsNotShown: number;

  constructor(
    message: string,
    public readonly methodName: string,
    public readonly entityUid: Uid,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'MethodInvokeError';
    const refused = statusCode === 422 ? parseFactRefusals(message) : { refusals: [], more: 0 };
    const duplicated = statusCode === 422 ? parseDuplicateFacts(message) : { duplicates: [], more: 0 };
    this.refusals = refused.refusals;
    this.duplicates = duplicated.duplicates;
    this.refusalsNotShown = refused.more + duplicated.more;
    Object.setPrototypeOf(this, MethodInvokeError.prototype);
  }
}

/**
 * Why a script wrote nothing: a commit's refusal reason, or `dry-run` when
 * a step failed in the dry run, before any commit.
 */
export type ScriptRefusalReason = ScriptCommitRefusal | 'dry-run';

/**
 * Thrown by an operation that writes through a script (dry run, then
 * commit) when nothing was written: a step failed (`failedStep`, whose
 * `message` is the method's or Submit's reason), the dry run's key went
 * stale (`changed`), Submit's check refused it (`validation`), or the
 * commit timed out or was busy.
 */
export class ScriptRefusedError extends Error {
  readonly code = 'SCRIPT_REFUSED';

  constructor(
    message: string,
    public readonly reason: ScriptRefusalReason,
    public readonly failedStep?: ScriptFailedStep,
    public readonly validation?: DryRunValidation,
  ) {
    super(message);
    this.name = 'ScriptRefusedError';
    Object.setPrototypeOf(this, ScriptRefusedError.prototype);
  }
}

/**
 * Thrown when a script's commit may or may not have been written (the
 * answer was lost, e.g. a timeout in transit). Look at the graph before
 * trying again: a blind retry makes every new thing twice.
 */
export class ScriptUncertainError extends Error {
  readonly code = 'SCRIPT_UNCERTAIN';

  constructor(message: string) {
    super(message);
    this.name = 'ScriptUncertainError';
    Object.setPrototypeOf(this, ScriptUncertainError.prototype);
  }
}
