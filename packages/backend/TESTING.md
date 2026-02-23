# Testing Guide

This guide documents testing conventions and infrastructure for the Relica Backend SDK.

## Testing Philosophy

The backend SDK uses **Test-Driven Development (TDD)** for domain operations:
1. Write tests first defining expected behavior
2. Implement minimal code to pass tests
3. Refactor while keeping tests green
4. Focus on domain logic, not Portal API implementation details

## Test Infrastructure

### Mock Portal Client

Location: `src/adapters/__mocks__/portal-adapter.mock.ts`

The `MockPortalAPIClient` provides a configurable mock for Portal API operations without actual network calls.

**Features:**
- Call tracking for assertions
- Configurable responses per method
- Helper methods for test setup
- Supports all Portal API methods

**Basic Usage:**

```typescript
import { createMockPortalClient } from '../adapters/__mocks__/portal-adapter.mock';

const mockPortal = createMockPortalClient({
  pullData: {
    [entityUid]: mockEntityData,
  },
  submitBatchResult: {
    success: true,
    facts: [{ lh_object_uid: 1000001 }],
  },
});
```

**Call Tracking:**

```typescript
// Get all calls to a method
const calls = mockPortal.getCallsTo('modelPull');
expect(calls).toHaveLength(1);
expect(calls[0].args[0]).toBe(userToken);
expect(calls[0].args[1]).toBe(entityUid);

// Reset call history
mockPortal.resetCalls();
```

**Dynamic Configuration:**

```typescript
// Update mock responses during test
mockPortal.setConfig({
  pullData: { [newUid]: newEntityData },
});
```

### Test Helpers

Location: `src/__tests__/utils/test-helpers.ts`

Utility functions reduce boilerplate in domain tests.

#### SDK Setup Helpers

```typescript
import {
  createTestPortalClient,
  createTestCacheAdapter,
  createTestPubSubAdapter,
} from '../__tests__/utils/test-helpers';

// Standard SDK setup for tests
const mockPortal = createTestPortalClient({ /* config */ });
const mockCache = createTestCacheAdapter();
const mockPubSub = createTestPubSubAdapter();

const sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);
```

#### Factory Functions

```typescript
// Create test facts
const fact = createMockFact(lhUid, relTypeUid, rhUid, {
  effective_from: '2024-01-01T00:00:00Z',
});

// Create partial entities for testing
const entity = createPartialEntity({
  name: { value: 'Test Entity' },
  _taxonomy: [730000, 730044],
});
```

#### Assertion Helpers

```typescript
// Assert taxonomy membership
assertIsPhysicalObject(entity, QuintessentialTypes.PHYSICAL_OBJECT);
assertHasKindInTaxonomy(entity, PUMP_KIND._uid);

// Assert method calls
assertMethodCalledWith(mockPortal, 'modelPull', [userToken, entityUid, spec]);
assertMethodCallCount(mockPortal, 'submitBatch', 2);

// Assert async rejections
await assertRejectsWithMessage(
  sdk.physicalObjectOps.get(999999),
  'Physical Object instance not found'
);
```

#### Async Utilities

```typescript
// Wait for async operations (use sparingly)
await waitFor(100);
```

### Test Fixtures

Location: `src/__tests__/fixtures/entities.ts`

Reusable entity data for consistent test scenarios.

**Physical Object Kinds:**
- `PUMP_KIND` - Basic pump kind (UID: 100001)
- `CENTRIFUGAL_PUMP_KIND` - Specialized pump (UID: 100002)
- `VALVE_KIND` - Valve kind (UID: 100003)
- `TABLE_KIND` - Table kind (UID: 100004)

**Physical Object Instances:**
- `PUMP_42` - Pump instance (UID: 200001)
- `VALVE_7` - Valve instance (UID: 200002)

**Non-Physical Object Entities (for negative testing):**
- `TEMPERATURE_ASPECT_KIND` - Aspect entity (UID: 300001)

**User Tokens:**
- `TEST_USER_TOKEN` - Standard test user
- `ADMIN_USER_TOKEN` - Admin user

**Collections:**
- `PHYSICAL_OBJECT_KINDS` - Array of all kind fixtures
- `PHYSICAL_OBJECT_INSTANCES` - Array of all instance fixtures

**Usage:**

```typescript
import { PUMP_KIND, TEST_USER_TOKEN } from '../__tests__/fixtures/entities';

const mockPortal = createTestPortalClient({
  pullData: {
    [PUMP_KIND._uid]: PUMP_KIND,
  },
});
```

## TDD Workflow

### 1. Write Test First

Define expected behavior before implementation:

```typescript
describe('PhysicalObjectOperations', () => {
  describe('create()', () => {
    it('should create a new Physical Object instance with name and description', async () => {
      // Arrange - setup test data and mocks
      const newInstanceData = {
        kindUid: PUMP_KIND._uid,
        name: 'Pump #5',
        description: 'New centrifugal pump',
      };

      const mockPortal = createTestPortalClient({
        pullData: {
          [PUMP_KIND._uid]: PUMP_KIND,
          [200005]: expectedResult,
        },
        submitBatchResult: {
          success: true,
          facts: [{ lh_object_uid: 200005 }],
        },
      });

      const sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);

      // Act - execute the operation
      const result = await sdk.physicalObjectOps.create(newInstanceData);

      // Assert - verify behavior
      expect(result._uid).toBe(200005);
      expect(result.name).toEqual({ value: 'Pump #5' });

      // Verify Portal API interactions
      const batchCalls = mockPortal.getCallsTo('submitBatch');
      expect(batchCalls).toHaveLength(1);
      expect(batchCalls[0].args[1][0].rel_type_uid).toBe(1225); // IS_CLASSIFIED_AS
    });
  });
});
```

### 2. Implement Method

Write minimal code to pass the test:

```typescript
async create(data: { kindUid: number; name: string; description?: string }) {
  if (!data.name?.trim()) {
    throw new Error('Name is required');
  }

  const entityUid = await this.sdk.instantiateKind(data.kindUid, data.name);
  return this.get(entityUid);
}
```

### 3. Test Edge Cases

Add tests for error conditions and edge cases:

```typescript
it('should throw error when name is missing', async () => {
  await expect(
    sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: '' })
  ).rejects.toThrow('Name is required');
});

it('should throw error when name is whitespace only', async () => {
  await expect(
    sdk.physicalObjectOps.create({ kindUid: PUMP_KIND._uid, name: '   ' })
  ).rejects.toThrow('Name is required');
});
```

### 4. Test Integration Points

Verify SDK integration:

```typescript
describe('SDK Integration', () => {
  it('should be accessible via sdk.physicalObjectOps', () => {
    expect(sdk.physicalObjectOps).toBeDefined();
    expect(sdk.physicalObjectOps).toBeInstanceOf(PhysicalObjectOperations);
  });

  it('should throw error if userToken not set', () => {
    const sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub);
    expect(() => sdk.physicalObjectOps).toThrow('User token not set');
  });
});
```

## Test Organization

### Directory Structure

```
packages/backend/src/
├── __tests__/                    # Root-level test utilities
│   ├── fixtures/
│   │   └── entities.ts          # Test fixture data
│   ├── mocks/
│   │   └── portal-client.mock.ts # Jest mock functions
│   ├── utils/
│   │   └── test-helpers.ts      # Test utility functions
│   ├── primitives.test.ts       # Core primitive tests
│   ├── smoke.test.ts            # Smoke tests
│   └── state-operations.test.ts # State domain tests
├── adapters/
│   └── __mocks__/
│       └── portal-adapter.mock.ts # MockPortalAPIClient class
├── domains/
│   └── physical-objects/
│       ├── __tests__/
│       │   └── physical-object-operations.test.ts
│       └── physical-object-operations.ts
└── specs/
    └── __tests__/
        └── block-spec.test.ts
```

### File Naming Conventions

- **Test files**: `*.test.ts` (co-located with domain code or in `__tests__/`)
- **Mock classes**: `__mocks__/*.mock.ts` (next to what they mock)
- **Fixtures**: `__tests__/fixtures/*.ts`
- **Helpers**: `__tests__/utils/*.ts`

## Common Test Patterns

### Testing Domain Operations

```typescript
describe('getKinds()', () => {
  it('should return all Physical Object kinds', async () => {
    // Arrange
    const subtypesFacts = [
      { lh_object_uid: 100001, lh_object_name: 'Pump' },
      { lh_object_uid: 100003, lh_object_name: 'Valve' },
    ];

    const mockPortal = createTestPortalClient({
      subtypesData: {
        [QuintessentialTypes.PHYSICAL_OBJECT]: subtypesFacts,
      },
    });

    const sdk = new RelicaBackendSDK(
      mockPortal,
      createTestCacheAdapter(),
      createTestPubSubAdapter()
    ).withToken(TEST_USER_TOKEN);

    // Act
    const result = await sdk.physicalObjectOps.getKinds();

    // Assert
    expect(result).toHaveLength(2);
    expect(result[0].lh_object_name).toBe('Pump');

    // Verify Portal API call
    const calls = mockPortal.getCallsTo('subtypes');
    expect(calls[0].args[1]).toBe(QuintessentialTypes.PHYSICAL_OBJECT);
  });
});
```

### Testing Fact Submission

```typescript
it('should create IS_CLASSIFIED_AS relation to kind', async () => {
  const mockPortal = createTestPortalClient({
    pullData: { [PUMP_KIND._uid]: PUMP_KIND },
    submitBatchResult: {
      success: true,
      facts: [{ lh_object_uid: 200011 }],
    },
  });

  const sdk = new RelicaBackendSDK(
    mockPortal,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);

  await sdk.physicalObjectOps.create({
    kindUid: PUMP_KIND._uid,
    name: 'Test Instance',
  });

  // Verify submitBatch was called with correct fact structure
  const batchCalls = mockPortal.getCallsTo('submitBatch');
  expect(batchCalls).toHaveLength(1);

  const submittedFact = batchCalls[0].args[1][0];
  expect(submittedFact.lh_object_name).toBe('Test Instance');
  expect(submittedFact.rel_type_uid).toBe(1225); // IS_CLASSIFIED_AS
  expect(submittedFact.rh_object_uid).toBe(PUMP_KIND._uid);
});
```

### Testing Taxonomy Validation

```typescript
it('should validate taxonomy includes PHYSICAL_OBJECT', async () => {
  const mockPortal = createTestPortalClient({
    pullData: { [VALVE_KIND._uid]: VALVE_KIND },
  });

  const sdk = new RelicaBackendSDK(
    mockPortal,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);

  const result = await sdk.physicalObjectOps.getKind(VALVE_KIND._uid);

  expect(result._taxonomy).toContain(QuintessentialTypes.PHYSICAL_OBJECT);
  expect(result._taxonomy).toContain(730044); // Explicit UID check
});
```

### Testing Error Handling

```typescript
it('should throw error when entity is not a Physical Object', async () => {
  const mockPortal = createTestPortalClient({
    pullData: {
      [TEMPERATURE_ASPECT_KIND._uid]: TEMPERATURE_ASPECT_KIND,
    },
  });

  const sdk = new RelicaBackendSDK(
    mockPortal,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);

  await expect(
    sdk.physicalObjectOps.getKind(TEMPERATURE_ASPECT_KIND._uid)
  ).rejects.toThrow('Entity is not a Physical Object kind');
});
```

### Testing Pagination

```typescript
it('should support pagination with offset and limit', async () => {
  const pumpInstances = [
    { _uid: 200001, name: { value: 'Pump #1' } },
    { _uid: 200002, name: { value: 'Pump #2' } },
    { _uid: 200003, name: { value: 'Pump #3' } },
  ];

  const mockPortal = createTestPortalClient({
    classifiedData: {
      [PUMP_KIND._uid]: pumpInstances.map(p => ({ lh_object_uid: p._uid })),
    },
    pullData: {
      [200001]: pumpInstances[0],
      [200002]: pumpInstances[1],
      [200003]: pumpInstances[2],
    },
  });

  const sdk = new RelicaBackendSDK(
    mockPortal,
    createTestCacheAdapter(),
    createTestPubSubAdapter()
  ).withToken(TEST_USER_TOKEN);

  const result = await sdk.physicalObjectOps.getByKind(PUMP_KIND._uid, {
    offset: 1,
    limit: 2,
  });

  // Should return items 2 and 3
  expect(result).toHaveLength(2);
  expect(result[0]._uid).toBe(200002);
  expect(result[1]._uid).toBe(200003);
});
```

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:cov

# Run specific test file
npm test -- physical-object-operations.test.ts

# Run tests matching pattern
npm test -- --testNamePattern="create"
```

## Best Practices

### DO

✅ **Use AAA pattern** (Arrange, Act, Assert) for test structure
✅ **Test behavior, not implementation** - focus on what, not how
✅ **Use test helpers** to reduce boilerplate
✅ **Use fixtures** for consistent test data
✅ **Verify Portal API interactions** to ensure correct fact submission
✅ **Test edge cases** (empty arrays, null values, errors)
✅ **Test taxonomy validation** for domain-specific entities
✅ **Keep tests independent** - no shared state between tests

### DON'T

❌ **Don't test Portal API internals** - use mocks, not real API calls
❌ **Don't share mutable state** between tests
❌ **Don't test private methods** - test public API only
❌ **Don't skip error cases** - they're critical for robustness
❌ **Don't use real user tokens** - use `TEST_USER_TOKEN` fixture
❌ **Don't mock what you own** - mock external dependencies (Portal API)
❌ **Don't write flaky tests** - avoid timing dependencies, use deterministic data

## Writing Your First Test

1. **Create test file** in `__tests__/` directory or co-located with code
2. **Import test infrastructure:**
   ```typescript
   import {
     createTestPortalClient,
     createTestCacheAdapter,
     createTestPubSubAdapter,
   } from '../__tests__/utils/test-helpers';
   import { TEST_USER_TOKEN } from '../__tests__/fixtures/entities';
   ```

3. **Set up describe block:**
   ```typescript
   describe('MyDomainOperations', () => {
     let sdk: RelicaBackendSDK;
     let mockPortal: MockPortalAPIClient;

     beforeEach(() => {
       mockPortal = createTestPortalClient();
       const mockCache = createTestCacheAdapter();
       const mockPubSub = createTestPubSubAdapter();
       sdk = new RelicaBackendSDK(mockPortal, mockCache, mockPubSub).withToken(TEST_USER_TOKEN);
     });

     describe('myMethod()', () => {
       it('should do something', async () => {
         // Your test here
       });
     });
   });
   ```

4. **Write tests using AAA pattern**
5. **Run tests**: `npm test`

## Troubleshooting

### Mock not returning expected data

Check that you've configured the mock correctly:

```typescript
const mockPortal = createTestPortalClient({
  pullData: {
    [entityUid]: expectedEntity, // Make sure UID matches
  },
});
```

### Call tracking shows no calls

Ensure you're checking the correct method name:

```typescript
const calls = mockPortal.getCallsTo('modelPull'); // Exact method name
```

### Async test timeout

Increase Jest timeout for slow operations (use sparingly):

```typescript
it('should handle slow operation', async () => {
  // Test code
}, 10000); // 10 second timeout
```

### TypeScript errors with mocks

Ensure mock data matches protocol types:

```typescript
import { EntityData } from '@corpus-relica/sdk-protocol';

const mockEntity: EntityData = {
  _uid: 123,
  _taxonomy: [730000],
  name: { value: 'Test' },
};
```

## Additional Resources

- **Core primitives tests**: `src/__tests__/primitives.test.ts` - canonical examples
- **Domain tests**: `src/domains/physical-objects/__tests__/` - domain patterns
- **Mock implementation**: `src/adapters/__mocks__/portal-adapter.mock.ts` - mock internals
- **Jest documentation**: https://jestjs.io/docs/getting-started
- **Testing best practices**: https://kentcdodds.com/blog/common-mistakes-with-react-testing-library
