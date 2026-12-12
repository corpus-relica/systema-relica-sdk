import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Integration Smoke Test
 *
 * Minimal test to validate Portal API connectivity and basic entity lifecycle.
 * If this passes, the infrastructure is working correctly.
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  describeIntegration,
  testCredentials,
} from './test-setup';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Physical Object Integration Smoke Test', () => {
  let portalClient: IntegrationTestClient;
  let createdEntityUid: Uid | null = null;

  afterAll(async () => {
    // Cleanup: Delete test entity if created
    if (createdEntityUid && portalClient) {
      try {
        await portalClient.deleteEntities({ uids: [createdEntityUid] });
        console.log(`Cleaned up test entity: ${createdEntityUid}`);
      } catch (error) {
        console.error('Cleanup failed:', error);
      }
    }
  }, 10000);

  it('should successfully login to Portal', async () => {
    portalClient = createPortalTestClient();

    const loginResponse = await portalClient.login(testCredentials());

    expect(loginResponse.success).toBe(true);
    expect(loginResponse.access_token).toBeDefined();
    expect(loginResponse.user).toBeDefined();
    expect(loginResponse.user.username).toBe(testCredentials().username);

    console.log('✓ Login successful');
  }, 5000);

  it('should create a single physical object entity', async () => {
    // Step 1: Scaffold domain object to fact drafts
    const scaffoldResponse = await portalClient.scaffold({
      spec: {
        _type: ['1225', '730044'], // IS_CLASSIFIED_AS PHYSICAL_OBJECT
        name: { _field: 'lh_object_name' },
      },
      payload: {
        _uid: '1', // Temp UID for scaffold (will be replaced by Portal on persist)
        name: 'smoke-test-entity-001',
      },
    });

    expect(scaffoldResponse.success).toBe(true);
    expect(scaffoldResponse.object).toBeDefined();
    expect(scaffoldResponse.facts).toBeDefined();
    expect(Array.isArray(scaffoldResponse.facts)).toBe(true);
    expect(scaffoldResponse.facts.length).toBeGreaterThan(0);

    console.log(`✓ Scaffold successful: ${scaffoldResponse.facts.length} facts generated`);
    console.log(`  Temp object UID: ${scaffoldResponse.object._uid}`);

    // Step 2: Persist fact drafts to database
    const persistResponse = await portalClient.persist({
      drafts: scaffoldResponse.facts,
    });

    expect(persistResponse.success).toBe(true);
    expect(persistResponse).toBeDefined();
    expect(persistResponse.created).toBeDefined();
    expect(Array.isArray(persistResponse.created)).toBe(true);
    expect(persistResponse.created.length).toBeGreaterThan(0);

    // Extract created entity UID (Portal replaces temp UID with real one)
    createdEntityUid = persistResponse.created[0]?.lh_object_uid;

    expect(createdEntityUid).toBeDefined();
    expect(isUid(createdEntityUid)).toBe(true);
    expect(createdEntityUid).not.toBe(1); // Should not be temp UID

    console.log(`✓ Persist successful: Created entity UID ${createdEntityUid}`);
  }, 10000);

  it('should delete the created entity', async () => {
    expect(createdEntityUid).toBeDefined();
    expect(isUid(createdEntityUid)).toBe(true);

    const deleteResponse = await portalClient.deleteEntities({
      uids: [createdEntityUid!],
    });

    expect(deleteResponse.success).toBe(true);
    expect(deleteResponse.deletedUids).toBeDefined();
    expect(deleteResponse.deletedUids.length).toBeGreaterThan(0);
    expect(deleteResponse.deletedUids).toContain(createdEntityUid);

    console.log(`✓ Delete successful: Removed entity ${createdEntityUid}`);

    // Mark as cleaned up
    createdEntityUid = null;
  }, 10000);
});
