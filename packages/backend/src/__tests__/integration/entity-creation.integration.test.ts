import { isUid } from '@corpus-relica/sdk-protocol';
/**
 * Entity Creation Integration Tests
 *
 * Integration tests for createKind and create methods across domains,
 * verifying the invokeMethod() rewiring works end-to-end.
 *
 * Methods tested:
 * - sdk.physicalObjectOps.createKind({ name, description? })
 * - sdk.physicalObjectOps.create({ kindUid, name, description? })
 * - sdk.occurrences.createKind({ name, description? })
 *
 * Issue: #143
 */

import {
  IntegrationTestClient,
  createPortalTestClient,
  createIntegrationTestSdk,
  describeIntegration,
  testCredentials,
} from './test-setup';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';
import { IBackendSDK } from '../../core/backend-sdk';
import type { Uid } from '@corpus-relica/sdk-protocol';

describeIntegration('Entity Creation Integration Tests', () => {
  let portalClient: IntegrationTestClient;
  let sdk: IBackendSDK;
  const createdUids: Uid[] = [];

  beforeAll(async () => {
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login(testCredentials());
    expect(loginResponse.success).toBe(true);

    const { sdk: testSdk } = createIntegrationTestSdk(loginResponse.access_token);
    sdk = testSdk;
  }, 10000);

  afterAll(async () => {
    if (createdUids.length > 0 && portalClient) {
      try {
        await portalClient.deleteEntities({ uids: createdUids });
        console.log(`Cleaned up ${createdUids.length} test entities: ${createdUids.join(', ')}`);
      } catch (error) {
        console.error('Cleanup failed:', error);
      }
    }
  }, 15000);

  describe('Physical Object - createKind()', () => {
    it('should create a new PO kind with name only', async () => {
      const name = `test-po-kind-${Date.now()}-a`;

      const kind = await sdk.physicalObjectOps.createKind({ name });
      createdUids.push(kind._uid);

      expect(kind).toBeDefined();
      expect(isUid(kind._uid)).toBe(true);
      expect(kind.name?.value || kind.name).toBe(name);

      console.log(`✓ PO createKind (name only): UID ${kind._uid}`);
    }, 15000);

    it('should create a new PO kind with name and description', async () => {
      const name = `test-po-kind-${Date.now()}-b`;
      const description = 'A test physical object kind';

      const kind = await sdk.physicalObjectOps.createKind({ name, description });
      createdUids.push(kind._uid);

      expect(kind).toBeDefined();
      expect(isUid(kind._uid)).toBe(true);

      console.log(`✓ PO createKind (with description): UID ${kind._uid}`);
    }, 15000);

    it('should throw error when name is empty', async () => {
      await expect(
        sdk.physicalObjectOps.createKind({ name: '' })
      ).rejects.toThrow(/name is required/i);
    }, 10000);
  });

  describe('Physical Object - create()', () => {
    let testKindUid: Uid;

    beforeAll(async () => {
      // Create a kind to instantiate under
      const kind = await sdk.physicalObjectOps.createKind({
        name: `test-po-parent-kind-${Date.now()}`,
      });
      testKindUid = kind._uid;
      createdUids.push(testKindUid);
    }, 15000);

    it('should create a new PO instance with name', async () => {
      const name = `test-po-instance-${Date.now()}-a`;

      const instance = await sdk.physicalObjectOps.create({
        kindUid: testKindUid,
        name,
      });
      createdUids.push(instance._uid);

      expect(instance).toBeDefined();
      expect(isUid(instance._uid)).toBe(true);
      expect(instance.name?.value || instance.name).toBe(name);

      console.log(`✓ PO create (instance): UID ${instance._uid}`);
    }, 15000);

    it('should create instance with taxonomy including the kind', async () => {
      const instance = await sdk.physicalObjectOps.create({
        kindUid: testKindUid,
        name: `test-po-instance-${Date.now()}-b`,
      });
      createdUids.push(instance._uid);

      expect(instance._taxonomy).toBeDefined();
      expect(instance._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);

      console.log(`✓ PO create taxonomy: ${instance._taxonomy.join(', ')}`);
    }, 15000);

    it('should throw error when name is empty', async () => {
      await expect(
        sdk.physicalObjectOps.create({ kindUid: testKindUid, name: '' })
      ).rejects.toThrow(/name is required/i);
    }, 10000);

    it('should throw error when name is whitespace only', async () => {
      await expect(
        sdk.physicalObjectOps.create({ kindUid: testKindUid, name: '   ' })
      ).rejects.toThrow(/name is required/i);
    }, 10000);
  });

  describe('Occurrence - createKind()', () => {
    it('should create a new occurrence kind with name only', async () => {
      const name = `test-occ-kind-${Date.now()}-a`;

      const kind = await sdk.occurrences.createKind({ name });
      createdUids.push(kind._uid);

      expect(kind).toBeDefined();
      expect(isUid(kind._uid)).toBe(true);
      expect(kind.name?.value || kind.name).toBe(name);

      console.log(`✓ Occurrence createKind (name only): UID ${kind._uid}`);
    }, 15000);

    it('should create a new occurrence kind with name and description', async () => {
      const name = `test-occ-kind-${Date.now()}-b`;
      const description = 'A test occurrence kind';

      const kind = await sdk.occurrences.createKind({ name, description });
      createdUids.push(kind._uid);

      expect(kind).toBeDefined();
      expect(isUid(kind._uid)).toBe(true);

      console.log(`✓ Occurrence createKind (with description): UID ${kind._uid}`);
    }, 15000);

    it('should throw error when name is empty', async () => {
      await expect(
        sdk.occurrences.createKind({ name: '' })
      ).rejects.toThrow(/name is required/i);
    }, 10000);
  });

  describe('Full Lifecycle', () => {
    it('should create a PO kind, instantiate it, verify, and clean up', async () => {
      // Create kind
      const kindName = `lifecycle-po-kind-${Date.now()}`;
      const kind = await sdk.physicalObjectOps.createKind({
        name: kindName,
        description: 'Lifecycle test kind',
      });
      expect(isUid(kind._uid)).toBe(true);
      console.log(`  ✓ Created kind: ${kind._uid}`);

      // Create instance under that kind
      const instanceName = `lifecycle-po-instance-${Date.now()}`;
      const instance = await sdk.physicalObjectOps.create({
        kindUid: kind._uid,
        name: instanceName,
      });
      expect(isUid(instance._uid)).toBe(true);
      console.log(`  ✓ Created instance: ${instance._uid}`);

      // Verify instance can be retrieved
      const fetched = await sdk.physicalObjectOps.get(instance._uid);
      expect(fetched._uid).toBe(instance._uid);
      console.log(`  ✓ Fetched instance: ${fetched._uid}`);

      // Cleanup
      await portalClient.deleteEntities({ uids: [instance._uid, kind._uid] });
      console.log(`  ✓ Cleaned up kind + instance`);
    }, 30000);
  });
});
