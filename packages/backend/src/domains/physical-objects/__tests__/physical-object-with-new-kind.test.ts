/**
 * PhysicalObjectOperations — an individual of a new kind (#202)
 *
 * `createWithNewKind` runs one script: `createKind` on 730044 under the
 * supertype, then `create` on the new kind. All or nothing.
 */

import {
  CommitScriptResult,
  DryRunScriptResult,
  QuintessentialTypes,
  ScriptRefusedError,
  ScriptUncertainError,
} from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { MockPortalConfig } from '../../../adapters/__mocks__/portal-adapter.mock';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const PHYSICAL_OBJECT = QuintessentialTypes.PHYSICAL_OBJECT;
const AREA = '730020';
const NEW_KIND = '1900000301';
const NEW_THING = '1900000302';

const VALID = { valid: true, validationErrors: [], checked: 2 };
const DRY_RUN_OK: DryRunScriptResult = {
  ok: true,
  steps: [],
  wouldCreate: [],
  wouldDelete: [],
  validation: VALID,
  key: 'dry-run-key',
};
const COMMITTED: CommitScriptResult = {
  outcome: 'committed',
  steps: [
    { index: 0, let: 'kind', target: PHYSICAL_OBJECT, method: 'createKind', created: [], deleted: [], values: { newKind: NEW_KIND } },
    { index: 1, let: 'thing', target: NEW_KIND, method: 'create', created: [], deleted: [], values: { newEntity: NEW_THING } },
  ],
  created: [],
  deleted: [],
  validation: VALID,
};

function setup(config: MockPortalConfig = {}) {
  const portal = createTestPortalClient({
    dryRunScriptResult: DRY_RUN_OK,
    commitScriptResult: COMMITTED,
    pullData: { [AREA]: { _uid: AREA, name: { value: 'area' }, _taxonomy: [AREA, '160177', PHYSICAL_OBJECT, '730000'] } },
    ...config,
  });
  const sdk = new RelicaBackendSDK(portal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { portal, sdk };
}

describe('PhysicalObjectOperations — createWithNewKind()', () => {
  it('dry-runs then commits createKind under the supertype and create on the new kind', async () => {
    const { portal, sdk } = setup();

    const result = await sdk.physicalObjectOps.createWithNewKind({
      name: 'my office',
      description: 'second floor',
      kind: { name: 'office', supertypeUid: AREA, description: 'that is used for office work' },
    });

    expect(result).toEqual({ kindUid: NEW_KIND, uid: NEW_THING });
    const steps = [
      {
        let: 'kind',
        target: PHYSICAL_OBJECT,
        method: 'createKind',
        args: { name: 'office', supertypeUid: AREA, description: 'that is used for office work' },
      },
      { let: 'thing', target: '$kind', method: 'create', args: { name: 'my office', kindUid: '$kind', description: 'second floor' } },
    ];
    const [dryRun] = portal.getCallsTo('dryRunScript');
    expect(dryRun.args[1]).toEqual(steps);
    expect(dryRun.args[3]).toEqual({ collectionUid: '100' });
    const [commit] = portal.getCallsTo('commitScript');
    expect(commit.args[1]).toEqual(steps);
    expect(commit.args[2]).toBe('dry-run-key');
  });

  it('puts the kind under physical object when no supertype is given, without reading it', async () => {
    const { portal, sdk } = setup();

    await sdk.physicalObjectOps.createWithNewKind({ name: 'my thing', kind: { name: 'gizmo' } });

    expect(portal.getCallsTo('invokeMethod')).toHaveLength(0);
    expect(portal.getCallsTo('dryRunScript')[0].args[1][0].args).toEqual({ name: 'gizmo', supertypeUid: PHYSICAL_OBJECT });
  });

  it('passes names starting with $ as literals', async () => {
    const { portal, sdk } = setup();

    await sdk.physicalObjectOps.createWithNewKind({ name: '$1 shelf', kind: { name: '$ kind' } });

    const [kindStep, createStep] = portal.getCallsTo('dryRunScript')[0].args[1];
    expect(kindStep.args.name).toBe('$$ kind');
    expect(createStep.args.name).toBe('$$1 shelf');
  });

  it("refuses a supertype that isn't a kind of physical object, before the dry run", async () => {
    const { portal, sdk } = setup({
      pullData: { 790229: { _uid: '790229', name: { value: 'aspect' }, _taxonomy: ['790229', '730000'] } },
    });

    await expect(
      sdk.physicalObjectOps.createWithNewKind({ name: 'x', kind: { name: 'y', supertypeUid: '790229' } })
    ).rejects.toThrow("'aspect' (790229) is not a kind of physical object (730044)");
    expect(portal.getCallsTo('dryRunScript')).toHaveLength(0);
  });

  it('refuses empty names before calling Portal', async () => {
    const { portal, sdk } = setup();

    await expect(sdk.physicalObjectOps.createWithNewKind({ name: ' ', kind: { name: 'y' } })).rejects.toThrow('Name is required');
    await expect(sdk.physicalObjectOps.createWithNewKind({ name: 'x', kind: { name: '' } })).rejects.toThrow(
      'Kind name is required'
    );
    expect(portal.getCallsTo('dryRunScript')).toHaveLength(0);
  });

  it('throws ScriptRefusedError when the dry run fails, and never commits', async () => {
    const failedStep = { index: 1, target: '$kind', method: 'create', message: 'Refused' };
    const { portal, sdk } = setup({
      dryRunScriptResult: { ok: false, steps: [], wouldCreate: [], wouldDelete: [], failedStep },
    });

    const error = await sdk.physicalObjectOps
      .createWithNewKind({ name: 'x', kind: { name: 'y' } })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ScriptRefusedError);
    expect((error as ScriptRefusedError).failedStep).toEqual(failedStep);
    expect(portal.getCallsTo('commitScript')).toHaveLength(0);
  });

  it('throws ScriptUncertainError when the commit may have been written', async () => {
    const { sdk } = setup({ commitScriptResult: { outcome: 'uncertain', message: 'Lost in transit' } });

    await expect(sdk.physicalObjectOps.createWithNewKind({ name: 'x', kind: { name: 'y' } })).rejects.toBeInstanceOf(
      ScriptUncertainError
    );
  });
});
