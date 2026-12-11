/**
 * InformationOperations — recording a piece of information (#200)
 *
 * `record` runs one script (dry run, then commit with its key):
 * recordInformation on the kind, relateTo from each subject, presentOn per
 * carrier. `describe` and `presentOn` wrap one method each.
 */

import {
  CommitScriptResult,
  DryRunScriptResult,
  ScriptRefusedError,
  ScriptStep,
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

const NOTE = '490217';
const FAUCET = '1000000101';
const SINK = '1000000102';
const WHITEBOARD = '1000000103';
const NEW_INFO = '1900000001';

const VALID = { valid: true, validationErrors: [], checked: 3 };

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
    { index: 0, let: 'info', target: NOTE, method: 'recordInformation', created: [], deleted: [], values: { information: NEW_INFO } },
  ],
  created: [],
  deleted: [],
  validation: VALID,
};

function setup(config: MockPortalConfig = {}) {
  const portal = createTestPortalClient({ dryRunScriptResult: DRY_RUN_OK, commitScriptResult: COMMITTED, ...config });
  const sdk = new RelicaBackendSDK(portal, createTestCacheAdapter(), createTestPubSubAdapter()).withToken(TEST_USER_TOKEN);
  return { portal, sdk };
}

describe('InformationOperations — record a piece of information', () => {
  describe('record()', () => {
    it('dry-runs then commits one script: recordInformation, relateTo per subject, presentOn per carrier', async () => {
      const { portal, sdk } = setup();

      const result = await sdk.information.record({
        name: 'Kitchen leak note',
        kindUid: NOTE,
        text: 'Dripping under the sink since Tuesday.',
        about: [FAUCET, { subjectUid: SINK, relationUid: '1000004332' }],
        carriers: [WHITEBOARD],
      });

      expect(result).toEqual({ informationUid: NEW_INFO });

      const expected: ScriptStep[] = [
        {
          let: 'info',
          target: NOTE,
          method: 'recordInformation',
          args: { name: 'Kitchen leak note', text: 'Dripping under the sink since Tuesday.' },
        },
        { target: FAUCET, method: 'relateTo', args: { relationUid: '5046', targetUid: '$info' } },
        { target: SINK, method: 'relateTo', args: { relationUid: '1000004332', targetUid: '$info' } },
        { target: '$info', method: 'presentOn', args: { carrierUid: WHITEBOARD } },
      ];
      const [dryRun] = portal.getCallsTo('dryRunScript');
      expect(dryRun.args[1]).toEqual(expected);
      expect(dryRun.args[3]).toEqual({ collectionUid: '100' });

      const [commit] = portal.getCallsTo('commitScript');
      expect(commit.args[1]).toEqual(expected);
      expect(commit.args[2]).toBe('dry-run-key');
      expect(commit.args[4]).toEqual({ collectionUid: '100' });
    });

    it('records with no subjects, carriers or text as one recordInformation step', async () => {
      const { portal, sdk } = setup();

      await sdk.information.record({ name: 'Bare note', kindUid: NOTE });

      expect(portal.getCallsTo('dryRunScript')[0].args[1]).toEqual([
        { let: 'info', target: NOTE, method: 'recordInformation', args: { name: 'Bare note' } },
      ]);
    });

    it('passes a name or text starting with $ as a literal, not a reference', async () => {
      const { portal, sdk } = setup();

      await sdk.information.record({ name: '$5 parts list', kindUid: NOTE, text: '$$ cheap' });

      expect(portal.getCallsTo('dryRunScript')[0].args[1][0].args).toEqual({
        name: '$$5 parts list',
        text: '$$$ cheap',
      });
    });

    it('refuses an empty name or no kind before calling Portal', async () => {
      const { portal, sdk } = setup();

      await expect(sdk.information.record({ name: '  ', kindUid: NOTE })).rejects.toThrow('Name is required');
      await expect(sdk.information.record({ name: 'x', kindUid: '0' })).rejects.toThrow('kindUid is required');
      expect(portal.getCallsTo('dryRunScript')).toHaveLength(0);
    });

    it('throws ScriptRefusedError with the failed step when the dry run fails, and never commits', async () => {
      const failedStep = {
        index: 1,
        target: FAUCET,
        method: 'relateTo',
        message: "(x) can't play role2 (assembled whole) of relation (is a part of)",
      };
      const { portal, sdk } = setup({
        dryRunScriptResult: { ok: false, steps: [], wouldCreate: [], wouldDelete: [], failedStep },
      });

      const error = await sdk.information
        .record({ name: 'x', kindUid: NOTE, about: [{ subjectUid: FAUCET, relationUid: '1190' }] })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ScriptRefusedError);
      expect((error as ScriptRefusedError).reason).toBe('dry-run');
      expect((error as ScriptRefusedError).failedStep).toEqual(failedStep);
      expect((error as ScriptRefusedError).message).toBe(failedStep.message);
      expect(portal.getCallsTo('commitScript')).toHaveLength(0);
    });

    it("throws 'invalid' when Submit's check refuses the dry run, and never commits", async () => {
      const validation = { valid: false, message: 'Refused by the check', validationErrors: [], checked: 1 };
      const { portal, sdk } = setup({ dryRunScriptResult: { ...DRY_RUN_OK, validation } });

      const error = await sdk.information.record({ name: 'x', kindUid: NOTE }).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ScriptRefusedError);
      expect((error as ScriptRefusedError).reason).toBe('invalid');
      expect((error as ScriptRefusedError).validation).toEqual(validation);
      expect(portal.getCallsTo('commitScript')).toHaveLength(0);
    });

    it('throws ScriptRefusedError with the reason when the commit is refused', async () => {
      const { sdk } = setup({
        commitScriptResult: {
          outcome: 'refused',
          reason: 'changed',
          message: 'What this would write changed since the dry run',
        },
      });

      const error = await sdk.information.record({ name: 'x', kindUid: NOTE }).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ScriptRefusedError);
      expect((error as ScriptRefusedError).reason).toBe('changed');
    });

    it('throws ScriptUncertainError when the commit may have been written, and commits only once', async () => {
      const { portal, sdk } = setup({
        commitScriptResult: { outcome: 'uncertain', message: 'The commit timed out in transit' },
      });

      await expect(sdk.information.record({ name: 'x', kindUid: NOTE })).rejects.toBeInstanceOf(ScriptUncertainError);
      expect(portal.getCallsTo('commitScript')).toHaveLength(1);
    });

    it('throws when the commit answers no information UID', async () => {
      const { sdk } = setup({ commitScriptResult: { ...COMMITTED, steps: [] } });

      await expect(sdk.information.record({ name: 'x', kindUid: NOTE })).rejects.toThrow(
        'record: the commit answered no information UID'
      );
    });
  });

  describe('describe()', () => {
    it("invokes the piece's describes (5046) by default, answering the facts written", async () => {
      const { portal, sdk } = setup({ invokeMethodResults: { describes: { createdFacts: ['7001'] } } });

      const result = await sdk.information.describe(NEW_INFO, FAUCET);

      expect(result).toEqual({ factUids: ['7001'] });
      const [call] = portal.getCallsTo('invokeMethod');
      expect(call.args.slice(1, 4)).toEqual([NEW_INFO, 'describes', { subjectUid: FAUCET }]);
      expect(call.args[5]).toEqual({ collectionUid: '100' });
    });

    it('answers no facts when the description already exists', async () => {
      const { sdk } = setup({ invokeMethodResults: { describes: { createdFacts: [] } } });

      await expect(sdk.information.describe(NEW_INFO, FAUCET)).resolves.toEqual({ factUids: [] });
    });

    it("invokes relateTo on the subject for another relation from the 1273 cone", async () => {
      const { portal, sdk } = setup({ invokeMethodResults: { relateTo: { createdFacts: ['7002'] } } });

      const result = await sdk.information.describe(NEW_INFO, SINK, { relationUid: '1000004332' });

      expect(result).toEqual({ factUids: ['7002'] });
      const [call] = portal.getCallsTo('invokeMethod');
      expect(call.args.slice(1, 4)).toEqual([SINK, 'relateTo', { relationUid: '1000004332', targetUid: NEW_INFO }]);
    });
  });

  describe('presentOn()', () => {
    it("invokes the piece's presentOn (4996)", async () => {
      const { portal, sdk } = setup({ invokeMethodResults: { presentOn: { createdFacts: ['7003'] } } });

      const result = await sdk.information.presentOn(NEW_INFO, WHITEBOARD);

      expect(result).toEqual({ factUids: ['7003'] });
      const [call] = portal.getCallsTo('invokeMethod');
      expect(call.args.slice(1, 4)).toEqual([NEW_INFO, 'presentOn', { carrierUid: WHITEBOARD }]);
    });
  });
});
