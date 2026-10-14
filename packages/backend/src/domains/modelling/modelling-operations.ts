/**
 * Modelling Operations
 *
 * Write a modelling payload (a form's fields, tagged with its `modelType`)
 * the way Viewfinder's forms do: preview the facts it would write, then
 * submit it, checked and written on the server in one batch
 * (systema-relica#1106, #1261).
 *
 * @example
 * const preview = await sdk.modelling.preview(payload);
 * // … show preview.facts, then:
 * const submit = await sdk.modelling.submit(payload, preview.key);
 * if (submit.outcome === 'refused') console.warn(submit.reasons);
 * if (submit.outcome === 'uncertain') {
 *   // look the new things up before submitting again
 * }
 */

import type { ModellingPayload, ModelPreview, SubmitModelResult } from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';

export class ModellingOperations extends DomainOperations {
  /**
   * The facts a payload would write, nothing written: `facts`, the
   * payload's own `validation`, Submit's `factCheck`, and the `key` to
   * submit it with.
   *
   * @throws PortalRequestError when Portal refuses the payload
   */
  async preview(model: ModellingPayload): Promise<ModelPreview> {
    return this.portal.previewModel(this.userToken, model);
  }

  /**
   * Preview, check and write a payload in one batch, where its
   * `meta.collection.uid` says. With the preview's `key` as `previewKey`,
   * it's refused if the facts changed since. Check `outcome`:
   * - `written`: with `factIds`;
   * - `refused`: nothing written, `reasons` says why;
   * - `uncertain`: it may have been written. **Never resubmit blindly**:
   *   look the new things up first, or they are made twice.
   *
   * The entity cache is cleared after a submit that wrote, or may have.
   *
   * @throws PortalRequestError on a denial (403) or a malformed request
   */
  async submit(model: ModellingPayload, previewKey?: string): Promise<SubmitModelResult> {
    const result = await this.portal.submitModel(this.userToken, model, previewKey);
    if (result.outcome !== 'refused') {
      await this.sdk.clearCache();
    }
    return result;
  }
}
