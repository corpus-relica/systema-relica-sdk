/**
 * Method Runtime Operations
 *
 * Calls on the method runtime itself rather than on one quintessential
 * category: the method list, dry runs, and scripts that chain several method calls into one
 * all-or-nothing write (systema-relica#1264, #1276).
 *
 * Why scripts: an app often makes several invokes for one user action. If a
 * later one is refused, the earlier writes stay. A script dry-runs the whole
 * chain, shows what it would write, and commits it in one transaction.
 *
 * @example
 * const steps = [
 *   { let: 'task', target: TASK_KIND, method: 'create', args: { name: 'Fix pump' } },
 *   { target: '$task', method: 'relateTo', args: { relationUid: '4767', targetUid: pumpUid } },
 * ];
 * const run = await sdk.methods.dryRunScript(steps);
 * if (run.ok && run.key) {
 *   const commit = await sdk.methods.commitScript(steps, run.key);
 *   if (commit.outcome === 'uncertain') {
 *     // check the graph before trying again: a retry makes the task twice
 *   }
 * }
 */

import type {
  CommitScriptResult,
  DryRunResult,
  DryRunScriptResult,
  MethodInfo,
  MethodInvokeOptions,
  ScriptStep,
} from '@corpus-relica/sdk-protocol';
import { DomainOperations } from '../base/domain-operations';
import type { Uid } from '@corpus-relica/sdk-protocol';

export class MethodOperations extends DomainOperations {
  /**
   * The methods an entity offers, inherited ones included, with their
   * params and declared returns.
   *
   * Methods are side-specific (systema-relica#1304): a kind lists only its
   * own kind-side methods. Pass `forIndividuals: true` on a kind for the
   * methods its individuals are offered.
   */
  async listMethods(entityUid: Uid, options?: { forIndividuals?: boolean }): Promise<MethodInfo[]> {
    const list = await this.portal.listMethods(this.userToken, entityUid, options);
    return list.methods ?? [];
  }

  /**
   * What a method would create and delete, its return values, and Submit's
   * verdict (`validation`, report only), without writing anything.
   *
   * @param options.collectionUid - Where it would write: the caller's
   *   default (when omitted) or a collection they own
   * @throws MethodInvokeError when the method fails (422) or the caller may
   *   not write there (403)
   */
  async dryRun(
    entityUid: Uid,
    methodName: string,
    params: Record<string, unknown> = {},
    options?: MethodInvokeOptions
  ): Promise<DryRunResult> {
    return this.portal.dryRun(this.userToken, entityUid, methodName, params, undefined, options);
  }

  /**
   * Dry-run a script: its steps run in order as one run and nothing is
   * written. A step's `let` name lets later steps use its results: `$name`
   * is its first return value, `$name.key` a named one. At most 500 steps.
   *
   * A failing step is part of the answer, not an error: check `ok`, then
   * `failedStep`. When every step ran, `key` is what `commitScript` needs.
   *
   * @throws PortalRequestError when the script is malformed (400), the
   *   caller may not write there (403), or it's refused before running (422)
   */
  async dryRunScript(steps: ScriptStep[], options?: MethodInvokeOptions): Promise<DryRunScriptResult> {
    return this.portal.dryRunScript(this.userToken, steps, undefined, options);
  }

  /**
   * Commit a script, all or nothing: the same steps that were dry-run, with
   * the `key` that dry run answered. Check `outcome`:
   * - `committed`: everything was written;
   * - `refused`: nothing was written; `reason` says why (`changed` means
   *   dry-run it again and review);
   * - `uncertain`: it may or may not have been written. Check the graph
   *   before committing again. **Never retry blindly**: a second commit
   *   makes every new thing twice.
   *
   * The entity cache is cleared after a commit that wrote, or may have.
   *
   * @throws PortalRequestError when Portal refuses before running: a
   *   malformed script or no key (400), a collection the caller may not
   *   write to (403), Archivist unreachable (422)
   */
  async commitScript(
    steps: ScriptStep[],
    key: string,
    options?: MethodInvokeOptions
  ): Promise<CommitScriptResult> {
    const result = await this.portal.commitScript(this.userToken, steps, key, undefined, options);
    if (result.outcome !== 'refused') {
      await this.sdk.clearCache();
    }
    return result;
  }
}
