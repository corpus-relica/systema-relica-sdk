import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Tests: recording and reading a piece of information (#200)
 *
 * Records a note about a physical object, presented on another, as one
 * script, then reads it back with getPiece (the model getEntity answers
 * since systema-relica#1360) and getAbout (GEL). Writes to the caller's
 * default collection and deletes what it made.
 */

import { IBackendSDK } from '../../core/backend-sdk';
import { QuintessentialTypes, ScriptRefusedError } from '@corpus-relica/sdk-protocol';
import {
  PortalAPITestClient,
  createPortalTestClient,
  createTestEntities,
  cleanupTestEntities,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

const NOTE = '490217';

describeIntegration('Information record integration (#200)', () => {
  let portalClient: PortalAPITestClient;
  let sdk: IBackendSDK;
  let made: Uid[] = [];
  let subjectUid: Uid;
  let otherSubjectUid: Uid;
  let carrierUid: Uid;

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);
    sdk = createIntegrationTestSdk(loginResponse.access_token).sdk;

    const suffix = Date.now();
    const entities = await createTestEntities(portalClient, [
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-faucet-info-${suffix}` },
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-sink-info-${suffix}` },
      { kind: QuintessentialTypes.PHYSICAL_OBJECT, name: `test-whiteboard-info-${suffix}` },
    ]);
    made = entities.map((e) => e.uid);
    [subjectUid, otherSubjectUid, carrierUid] = made;
  }, 30000);

  afterAll(async () => {
    await cleanupTestEntities(portalClient, made);
  }, 30000);

  test('record a note about a thing, presented on another, and read it back', async () => {
    const name = `test-leak-note-${Date.now()}`;
    const { informationUid } = await sdk.information.record({
      name,
      kindUid: NOTE,
      text: 'Dripping under the sink since Tuesday.',
      about: [subjectUid],
      carriers: [carrierUid],
    });
    made.push(informationUid);
    expect(isUid(informationUid)).toBe(true);

    const piece = await sdk.information.getPiece(informationUid);
    expect(piece).toMatchObject({
      uid: informationUid,
      name,
      text: 'Dripping under the sink since Tuesday.',
      kinds: [{ uid: NOTE, name: 'note' }],
      subjects: [{ uid: subjectUid, relationUid: '5046', relation: 'is described in' }],
      carriers: [{ uid: carrierUid }],
    });

    const about = await sdk.information.getAbout(subjectUid);
    expect(about).toEqual([{ uid: informationUid, name, relationUid: '5046', relation: 'is described in' }]);

    // describe adds a subject; describing it again writes nothing
    const described = await sdk.information.describe(informationUid, otherSubjectUid);
    expect(described.factUids).toHaveLength(1);
    await expect(sdk.information.describe(informationUid, otherSubjectUid)).resolves.toEqual({ factUids: [] });
    expect((await sdk.information.getAbout(otherSubjectUid)).map((link) => link.uid)).toEqual([informationUid]);
  }, 60000);

  test('a thing with no notes is about nothing', async () => {
    await expect(sdk.information.getAbout(carrierUid)).resolves.toEqual([]);
  }, 30000);

  test('a kind that is not information is refused in the dry run, and nothing is written', async () => {
    const error = await sdk.information
      .record({ name: `test-refused-${Date.now()}`, kindUid: QuintessentialTypes.PHYSICAL_OBJECT })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ScriptRefusedError);
    expect((error as ScriptRefusedError).reason).toBe('dry-run');
    expect((error as ScriptRefusedError).failedStep?.method).toBe('recordInformation');
  }, 30000);
});
