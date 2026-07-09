/**
 * InformationOperations — individual search unit tests (#179)
 *
 * searchIndividuals wraps portal.classified(970002, recursive) with a
 * client-side case-insensitive substring filter on lh_object_name —
 * mirroring the pattern sightcone's entity-resolution inlines today,
 * so sightcone#433 adoption is a drop-in.
 */

import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../../../__tests__/utils/test-helpers';
import { RelicaBackendSDK } from '../../../core/backend-sdk';
import { TEST_USER_TOKEN } from '../../../__tests__/fixtures/entities';

const CONE_FACTS = [
  {
    lh_object_uid: 1000003810,
    lh_object_name: 'TheProposalDraft',
    rh_object_uid: 490211,
    rh_object_name: 'document',
  },
  {
    lh_object_uid: 1000003900,
    lh_object_name: 'MeetingNotes',
    rh_object_uid: 490212,
    rh_object_name: 'note',
  },
  {
    lh_object_uid: 1000003950,
    lh_object_name: 'proposal-final',
    rh_object_uid: 490211,
    rh_object_name: 'document',
  },
];

function makeSdk(classifiedFacts?: any[]) {
  const mockPortal = createTestPortalClient(
    classifiedFacts
      ? { classifiedData: { [QuintessentialTypes.INFORMATION]: classifiedFacts } }
      : {}
  );
  const sdk = new RelicaBackendSDK(
    mockPortal,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);
  return { sdk, mockPortal };
}

describe('InformationOperations — searchIndividuals()', () => {
  it('queries the INFORMATION cone via portal.classified', async () => {
    const { sdk, mockPortal } = makeSdk(CONE_FACTS);

    await sdk.information.searchIndividuals('proposal');

    const calls = mockPortal.getCallsTo('classified');
    expect(calls).toHaveLength(1);
    expect(calls[0].args[0]).toBe(TEST_USER_TOKEN);
    expect(calls[0].args[1]).toBe(QuintessentialTypes.INFORMATION);
    expect(calls[0].args[1]).toBe(970002);
  });

  it('filters by case-insensitive substring on lh_object_name', async () => {
    const { sdk } = makeSdk(CONE_FACTS);

    const result = await sdk.information.searchIndividuals('proposal');

    // Matches 'TheProposalDraft' (case-insensitive) and 'proposal-final',
    // not 'MeetingNotes'
    expect(result).toHaveLength(2);
    expect(result.map((f: any) => f.lh_object_uid)).toEqual([1000003810, 1000003950]);
  });

  it('returns full classification facts (individual lh, kind rh)', async () => {
    const { sdk } = makeSdk(CONE_FACTS);

    const result = await sdk.information.searchIndividuals('meetingnotes');

    expect(result).toHaveLength(1);
    expect(result[0].lh_object_uid).toBe(1000003900);
    expect(result[0].lh_object_name).toBe('MeetingNotes');
    expect(result[0].rh_object_uid).toBe(490212);
    expect(result[0].rh_object_name).toBe('note');
  });

  it('returns all cone individuals for an empty term', async () => {
    const { sdk } = makeSdk(CONE_FACTS);

    const result = await sdk.information.searchIndividuals('');
    expect(result).toHaveLength(3);
  });

  it('returns empty array when nothing matches', async () => {
    const { sdk } = makeSdk(CONE_FACTS);

    const result = await sdk.information.searchIndividuals('nonexistent');
    expect(result).toEqual([]);
  });

  it('returns empty array when the cone has no individuals', async () => {
    const { sdk } = makeSdk(); // default mock: { data: { facts: [] } }

    const result = await sdk.information.searchIndividuals('anything');
    expect(result).toEqual([]);
  });

  it('tolerates facts with missing lh_object_name', async () => {
    const { sdk } = makeSdk([
      { lh_object_uid: 1, rh_object_uid: 490211 },
      ...CONE_FACTS,
    ]);

    const result = await sdk.information.searchIndividuals('proposal');
    expect(result.map((f: any) => f.lh_object_uid)).toEqual([1000003810, 1000003950]);
  });
});
