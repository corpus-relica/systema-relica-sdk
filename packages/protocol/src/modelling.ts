/**
 * Modelling Payload Types (#185 §7)
 *
 * SDK-side mirror of the modelling payloads (`@relica/types` modelling,
 * systema-relica#1106) and Clarity2's preview and submit answers
 * (systema-relica#1261). `@relica/types` isn't an SDK dependency, so a
 * payload is typed by its `modelType` tag; each type's own fields are
 * Portal's to check (an untagged model is refused since #1247).
 */

import type { FactValidationError } from './methods';
import type { Uid } from './uid';

/** Every adopted modelling payload type. */
export type ModellingModelType =
  | 'binary-fact'
  | 'date'
  | 'individual-aspect'
  | 'individual-occurrence'
  | 'individual-physical-object'
  | 'individual-state'
  | 'kind-of-aspect'
  | 'kind-of-information'
  | 'kind-of-occurrence'
  | 'kind-of-physical-object'
  | 'kind-of-relation'
  | 'kind-of-role'
  | 'kind-of-state'
  | 'name'
  | 'piece-of-information'
  | 'qualify-aspect'
  | 'qualify-information'
  | 'temporal-entity';

/**
 * A modelling payload: the form's fields, tagged with what it models.
 * `meta.collection.uid` is where a submit writes.
 */
export interface ModellingPayload {
  modelType: ModellingModelType;
  meta?: {
    collection?: { uid: Uid; name?: string };
    [key: string]: unknown;
  };
  [field: string]: unknown;
}

/** The payload's own checks. */
export interface ModelValidationSummary {
  valid: boolean;
  errors?: string[];
  warnings?: string[];
}

/**
 * What Submit would say about a preview's facts. `unavailable` means the
 * check couldn't run (Archivist still decides at submit).
 */
export interface PreviewFactCheck {
  status: 'checked' | 'unavailable';
  valid?: boolean;
  message?: string;
  validationErrors: FactValidationError[];
}

/**
 * The facts a submit would write, nothing written. Send `key` back as the
 * submit's `previewKey` to refuse the submit if they changed since.
 */
export interface ModelPreview {
  modelType: string;
  facts: Array<Record<string, unknown>>;
  validation?: ModelValidationSummary;
  factCheck?: PreviewFactCheck;
  key?: string;
}

/**
 * A submit's answer, by `outcome`:
 * - `written`: the facts are in the graph;
 * - `refused`: nothing was written, `reasons` says why;
 * - `uncertain`: the write didn't answer in time and may have happened.
 *   Look the new things up before submitting again: a second submit would
 *   make them twice.
 */
export type SubmitModelResult =
  | {
      outcome: 'written';
      preview: ModelPreview;
      facts: Array<Record<string, unknown>>;
      factIds: Uid[];
    }
  | {
      outcome: 'refused';
      message: string;
      reasons: string[];
      preview?: ModelPreview;
    }
  | { outcome: 'uncertain'; message: string };
