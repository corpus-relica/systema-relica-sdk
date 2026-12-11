import { EntityCommand, EntityCommandType, QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { RelicaFrontendSDK } from '../core/frontend-sdk';

function createResponse(status: number, body: any = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 201 ? 'Created' : status === 403 ? 'Forbidden' : 'OK',
    json: async () => body,
  };
}

const PUMP_UID = '73';
const IMPELLER_UID = '74';

const pumpData = () => ({
  _uid: PUMP_UID,
  name: { value: 'Pump' },
  _taxonomy: [QuintessentialTypes.ANYTHING, QuintessentialTypes.PHYSICAL_OBJECT],
  parts: [{ _uid: IMPELLER_UID, name: { value: 'Impeller' } }],
  states: [],
});

/**
 * #190: the host's POST /entities/commands answers the backend's
 * CommandResult, so a refused command arrives as a 2xx { success: false }.
 */
describe('Frontend executeCommand', () => {
  let sdk: RelicaFrontendSDK;
  let commandAnswer: { status: number; body: any };

  beforeEach(() => {
    jest.resetAllMocks();
    sdk = new RelicaFrontendSDK('http://mock-backend', {
      token: 'token',
      optimisticUpdates: true,
    });
    (global as any).fetch = jest.fn(async (url: string) => {
      if (url.endsWith('/entities/commands')) {
        return createResponse(commandAnswer.status, commandAnswer.body);
      }
      return createResponse(200, pumpData());
    });
  });

  const command: EntityCommand<EntityCommandType.REMOVE_PART> = {
    type: EntityCommandType.REMOVE_PART,
    entityUid: PUMP_UID,
    args: { partUid: IMPELLER_UID },
  };

  it('throws the error of a 2xx { success: false } and rolls back', async () => {
    commandAnswer = { status: 201, body: { success: false, error: 'Not allowed to write in collection 7' } };
    const pump = await sdk.get(PUMP_UID);

    await expect(sdk.executeCommand(command)).rejects.toThrow('Not allowed to write in collection 7');
    // The rollback refreshed the entity, which clears the optimistic mark
    expect(pump.isOptimistic()).toBe(false);
  });

  it('throws the body error of a non-2xx', async () => {
    commandAnswer = { status: 403, body: { success: false, error: 'Forbidden: collection 7' } };

    await expect(sdk.executeCommand(command)).rejects.toThrow('Forbidden: collection 7');
  });

  it('falls back to the status text when a non-2xx has no body error', async () => {
    commandAnswer = { status: 403, body: undefined };

    await expect(sdk.executeCommand(command)).rejects.toThrow('Command failed: Forbidden');
  });

  it('answers data on success', async () => {
    commandAnswer = { status: 201, body: { success: true, data: { removed: [] }, correlationId: 'c1' } };

    await expect(sdk.executeCommand(command)).resolves.toEqual({ removed: [] });
  });

  it('answers a body that is not a CommandResult as is', async () => {
    commandAnswer = { status: 200, body: { stateUid: '5' } };

    await expect(sdk.executeCommand(command)).resolves.toEqual({ stateUid: '5' });
  });

  describe('through behaviors', () => {
    it('removePart rejects on a refusal and puts the part back', async () => {
      commandAnswer = { status: 201, body: { success: false, error: 'removePart refused' } };
      const pump: any = await sdk.get(PUMP_UID);

      await expect(pump.removePart(IMPELLER_UID)).rejects.toThrow('removePart refused');
      expect(pump.getPullData().parts.map((p: any) => p._uid)).toEqual([IMPELLER_UID]);
    });

    it('removePart resolves when nothing matched ({ removed: [] })', async () => {
      commandAnswer = { status: 201, body: { success: true, data: { removed: [] } } };
      const pump: any = await sdk.get(PUMP_UID);

      await expect(pump.removePart(IMPELLER_UID)).resolves.toBeUndefined();
    });

    it('enterState answers the stateUid inside data', async () => {
      commandAnswer = { status: 201, body: { success: true, data: { stateUid: '87001', factUids: ['1', '2'] } } };
      const pump: any = await sdk.get(PUMP_UID);

      await expect(pump.enterState('5000')).resolves.toBe('87001');
    });
  });
});
