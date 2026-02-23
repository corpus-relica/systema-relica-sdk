# Integration Tests

Integration tests for Systema Relica SDK that verify end-to-end workflows with **real Portal API** instead of mocks.

## Philosophy

### Integration vs Unit Tests

**Unit Tests** (`__tests__/*.test.ts`):
- Test individual operations in isolation
- Use `MockPortalAPIClient` and fixtures
- Fast execution, no external dependencies
- Verify logic correctness

**Integration Tests** (`__tests__/integration/*.integration.test.ts`):
- Test complete workflows end-to-end
- Use **real Portal API** with actual database
- Verify Portal integration, events, cache
- Require running Portal instance

## Why Real Portal?

Integration tests interact with a real Portal API instance to verify:

1. **Portal API Integration**: SDK methods correctly translate to Portal endpoints
2. **Database Persistence**: Relations actually persist in Portal database
3. **Event Publishing**: Real Portal operations trigger events
4. **Cache Invalidation**: Cache updates work with real data flows
5. **Error Handling**: Actual Portal error responses handled correctly

## Prerequisites

### Running Portal API

Integration tests require a running Portal instance:

```bash
# Start Portal (from Portal repository)
npm run start:dev

# Portal should be available at http://localhost:2204
```

### Environment Variables

Configure Portal connection:

```bash
export PORTAL_API_URL=http://localhost:2204
export TEST_USER_USERNAME=HugoEbris
export TEST_USER_PASSWORD=***REMOVED***
```

Or create `.env.test` in backend package:

```
PORTAL_API_URL=http://localhost:2204
TEST_USER_USERNAME=HugoEbris
TEST_USER_PASSWORD=***REMOVED***
```

### Test User Credentials

Integration tests authenticate as:
- **Username:** `HugoEbris`
- **Password:** `***REMOVED***`

This user must exist in Portal and have permissions to create/delete entities.

## Running Integration Tests

### All Integration Tests

```bash
cd packages/backend
npm test -- --testPathPattern=integration
```

### Specific Integration Test Suite

```bash
npm test -- physical-object-connection.integration.test
```

### Watch Mode

```bash
npm test -- --testPathPattern=integration --watch
```

## Test Structure

### Standard Test Lifecycle

Every integration test follows this pattern:

```typescript
import { PortalAPITestClient, createPortalTestClient, createTestEntities, cleanupTestEntities } from './test-setup';

describe('Physical Object Integration', () => {
  let portalClient: PortalAPITestClient;
  let testEntityUids: number[] = [];

  beforeAll(async () => {
    // 1. Login to Portal
    portalClient = createPortalTestClient();
    const loginResponse = await portalClient.login({
      username: 'HugoEbris',
      password: '***REMOVED***'
    });

    // 2. Create test entities via scaffold + persist
    const entities = await createTestEntities(portalClient, [
      { kind: 730044, name: 'test-table-001' },
      { kind: 730044, name: 'test-pump-001' }
    ]);
    testEntityUids = entities.map(e => e.uid);
  });

  afterAll(async () => {
    // 3. Cleanup - delete test entities
    await cleanupTestEntities(portalClient, testEntityUids);
  });

  it('should perform operation with real Portal', async () => {
    const [tableUid, pumpUid] = testEntityUids;

    // Test implementation using real Portal API...
  });
});
```

### Key Points

1. **beforeAll**: Login once, create entities once
2. **Tests**: Operate on real Portal data
3. **afterAll**: Clean up entities (relations auto-deleted)

## Portal API Operations

### Authentication

```typescript
const loginResponse = await portalClient.login({
  username: 'HugoEbris',
  password: '***REMOVED***'
});

// Response:
{
  success: true,
  access_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  user: {
    id: 114,
    username: "HugoEbris",
    email: "admin@admin.net",
    is_admin: false
  }
}
```

### Entity Creation (Scaffold + Persist)

```typescript
// 1. Scaffold domain object to fact drafts
const scaffoldResponse = await portalClient.scaffold({
  spec: {
    _kind: 730044, // PHYSICAL_OBJECT
    name: { _field: 'lh_object_name' }
  },
  payload: {
    name: 'test-table-001'
  }
});

// 2. Persist fact drafts to database
const persistResponse = await portalClient.persist({
  drafts: scaffoldResponse.data.facts
});

// 3. Extract created entity UID
const createdUid = persistResponse.data.created[0].lh_object_uid;
```

### Entity Deletion (Cleanup)

```typescript
await portalClient.deleteEntities({
  uids: [tableUid, pumpUid, valveUid]
});
// Relations involving these entities are automatically cleaned up
```

## Test Helpers

### createTestEntities

Create multiple entities in one call:

```typescript
const entities = await createTestEntities(portalClient, [
  { kind: 730044, name: 'test-table-001' },
  { kind: 730044, name: 'test-pump-001' },
  { kind: 730044, name: 'test-valve-001' }
]);

const [tableUid, pumpUid, valveUid] = entities.map(e => e.uid);
```

### cleanupTestEntities

Delete entities in afterAll:

```typescript
await cleanupTestEntities(portalClient, testEntityUids);
```

### setupIntegrationTest

Login + create entities in one call:

```typescript
const { portalClient, entities } = await setupIntegrationTest([
  { kind: 730044, name: 'test-table-001' },
  { kind: 730044, name: 'test-pump-001' }
]);
```

## Test Patterns

### Relation Verification

```typescript
// Create relation via SDK
await sdk.physicalObjectOps.connect(tableUid, pumpUid);

// Verify relation exists in Portal by querying
const connections = await sdk.physicalObjectOps.getConnections(tableUid);
expect(connections.map(c => c._uid)).toContain(pumpUid);
```

### Event Assertion

```typescript
const eventCollector = createEventCollector();
const unsubscribe = eventCollector.subscribe(`entity:${tableUid}`, (evt) => {
  // Event captured
});

await sdk.physicalObjectOps.connect(tableUid, pumpUid);

expect(eventCollector.events).toHaveLength(1);
expect(eventCollector.events[0].type).toBe(EntityEventType.UPDATED);

unsubscribe();
```

### Error Handling

```typescript
// Attempt invalid operation
const invalidUid = 999999;

await expect(
  sdk.physicalObjectOps.connect(tableUid, invalidUid)
).rejects.toThrow();

// Verify no event published on error
expect(eventCollector.events).toHaveLength(0);
```

## Known UIDs

### Quintessential Types (Real UIDs)

- **ANYTHING:** 730000
- **PHYSICAL_OBJECT:** 730044
- **ASPECT:** 790229
- **STATE:** 790123
- **OCCURRENCE:** 193671

### Relation Types (Real UIDs)

- **IS_CONNECTED_TO:** 1487
- **IS_CONTAINED_BY:** 4692
- **IS_LOCATED_IN:** 5138
- **IS_PART_OF:** 1190

## Test Scenarios Covered

### Connection Operations (`physical-object-connection.integration.test.ts`)

**Basic Operations:**
- Create connection between two entities (`connect`)
- Retrieve connections for an entity (`getConnections`)
- Remove connection between entities (`disconnect`)

**Bidirectional Traversal:**
- Get outbound connections (default direction)
- Get inbound connections (entities connecting TO this entity)
- Get all connections (both directions with deduplication)

**Depth Traversal:**
- Get direct connections (depth 1)
- Get chained connections (depth 2+)
- Circular connection detection and prevention

**Kind Filtering:**
- Filter connections by kind UID

### Containment Operations (`physical-object-containment.integration.test.ts`)

**Basic Operations:**
- Put item into container (`putIn`)
- Get contents of container (`getContents`)
- Get containers of item (`getContainers`)
- Take item out of container (`takeOut`)
- Alternative API: `putInto` (reversed argument order)

**Nested Containment:**
- Depth traversal for nested containers (box in box)
- Recursive retrieval of all contained items

**Multiple Containers:**
- Item in multiple containers simultaneously

### Composition Operations (`physical-object-composition.integration.test.ts`)

**Basic Operations:**
- Add part to whole (`addPart`)
- Get parts of whole (`getParts`)
- Get wholes containing part (`getWholes`)
- Remove part from whole (`removePart`)
- Alternative API: `makePartOf` (part first, whole second)

**Hierarchical Composition:**
- Depth traversal for complex assemblies
- Recursive retrieval of all parts

**Kind Filtering:**
- Filter parts by kind UID

### Location Operations (`physical-object-location.integration.test.ts`)

**Basic Operations:**
- Locate object in location (`locate`)
- Get location of object (`getLocation`)
- Get objects located in location (`getLocatedIn`)
- Unlocate object from all locations (`unlocate`)
- Check if object is in location (`isLocatedIn` predicate)

**Multiple Locations:**
- Object in multiple locations simultaneously

**Kind Filtering:**
- Filter located objects by kind UID

### State and Aspect Accessors (`physical-object-accessors.integration.test.ts`)

**Position Accessor:**
- Retrieve position aspect (`getPosition`)
- Verify position value structure

**Dimensional Accessors:**
- Retrieve width aspect (`getWidth`)
- Retrieve depth aspect (`getDepth`)
- Retrieve height aspect (`getHeight`)
- Verify aspect structure (value + unit of measure)

**State Accessor:**
- Retrieve states array (`getStates`)

**Spec Integration:**
- Fetch physical object with PHYSICAL_OBJECT_SPEC
- Fetch table with TABLE_SPEC
- Verify all aspects persisted correctly

### Error Handling (`physical-object-error-handling.integration.test.ts`)

**Invalid UID Errors:**
- Connection to non-existent entity
- Operations on deleted entity

**Duplicate Relation Handling:**
- Connecting already-connected entities
- Portal idempotency behavior

**Missing Entity Errors:**
- 404/not found for missing entity

**Portal API Failures:**
- Network timeout handling
- Proper error structure on failure

**Permission Errors:**
- Operations without auth token (401/403)

**Cache and Event Integrity:**
- No events published on failed operations
- Cache unchanged on failed operations

## Troubleshooting

### "Portal API not available"

**Cause:** Portal instance not running

**Fix:** Start Portal API:
```bash
cd /path/to/portal
npm run start:dev
```

### "Login failed: 401"

**Cause:** Invalid test credentials

**Fix:** Verify test user exists in Portal database with correct password

### "Entity not found after creation"

**Cause:** Scaffold/persist failed silently

**Fix:** Add logging to `createTestEntities`:
```typescript
console.log('Scaffold response:', scaffoldResponse);
console.log('Persist response:', persistResponse);
```

### Integration tests passing but unit tests failing

**Cause:** Different behavior between real Portal and mocks

**Fix:** Update `MockPortalAPIClient` to match actual Portal behavior

## CI/CD Configuration

### Environment Variables

Set in CI pipeline:

```yaml
env:
  PORTAL_API_URL: http://portal-test-instance:2204
  TEST_USER_USERNAME: HugoEbris
  TEST_USER_PASSWORD: ${{ secrets.TEST_USER_PASSWORD }}
```

### Skip Integration Tests if Portal Unavailable

```typescript
beforeAll(async () => {
  try {
    portalClient = await loginToPortal();
  } catch (error) {
    console.warn('Portal not available, skipping integration tests');
    return;
  }
});
```

## Best Practices

### ✅ DO:

- Create entities in `beforeAll`, delete in `afterAll`
- Use unique entity names per test suite to avoid conflicts
- Track created UIDs for cleanup
- Test real Portal error scenarios
- Verify events published from actual Portal operations

### ❌ DON'T:

- Skip cleanup (leaves test data in Portal database)
- Hardcode entity UIDs (create them dynamically)
- Mix unit test mocks with integration tests
- Run integration tests without Portal
- Create entities in individual tests (slow, duplicative)

## Adding New Integration Tests

1. **Create test file**: `{domain}.integration.test.ts`
2. **Import setup helpers**: `import { ... } from './test-setup'`
3. **Follow standard lifecycle**: Login → Create → Test → Cleanup
4. **Document test scenarios** in this README
5. **Add to test suite** (runs with `--testPathPattern=integration`)

## Related Documentation

- [Portal API Documentation](../../../../../../../portal/API.md)
- [Test Fixtures](../fixtures/README.md) - For unit test mocks
- [Backend SDK Architecture](../../../../../docs/ARCHITECTURE.md)

---

**Last Updated:** 2026-01-24
**Maintained By:** Backend SDK Team
