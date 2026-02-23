# Test Fixtures Documentation

This directory contains reusable test data (fixtures) for backend SDK tests. Fixtures provide realistic, consistent entity data that matches Portal API response structures.

## Philosophy

**Fixtures should be:**
- **Realistic:** Match actual Portal API response structures exactly
- **Minimal:** Include only fields that tests actually use
- **Reusable:** Shared across multiple test suites
- **Stable:** Use consistent UIDs across all fixtures

## Directory Structure

```
fixtures/
├── README.md           # This file
├── index.ts            # Central export point
├── kinds.ts            # Kind entity fixtures (STATE, BLOCK, etc.)
├── entities.ts         # Entity instance fixtures (BLOCK_73, STATE_87, etc.)
└── portal-mock.ts      # Helper functions for mock configuration
```

## Using Fixtures

### Import from Central Index

All fixtures are exported from `index.ts` for clean imports:

```typescript
import { STATE_KIND, BLOCK_73, TEST_USER_TOKEN } from './fixtures';
```

### Kind Fixtures

Use kind fixtures for tests that need to look up kind information:

```typescript
import { STATE_KIND } from './fixtures/kinds';

mockPortal.modelPull.mockResolvedValue({
  success: true,
  data: { result: STATE_KIND }
});
```

**Available kind fixtures:**
- `STATE_KIND` (790123) - State quintessential type
- `BLOCK_KIND` (1000001) - Block test kind
- `QUANTIFIED_ASPECT_KIND` (553729) - Quantified aspect kind
- `PUMP_KIND`, `VALVE_KIND`, `TEMPERATURE_ASPECT_KIND` - Physical object test kinds

### Entity Instance Fixtures

Use entity instances for tests that fetch specific entities:

```typescript
import { BLOCK_73_WITH_STATES } from './fixtures/entities';

const mockPortal = createPortalWithFixtures({
  pullData: {
    73: BLOCK_73_WITH_STATES
  }
});
```

**Available entity fixtures:**
- `BLOCK_73` - Basic block entity
- `STATE_87`, `STATE_91` - State entities with temporal metadata
- `BLOCK_73_WITH_STATES` - Block with nested states array
- `TEST_USER_TOKEN` - Standard test authentication token

### Portal Mock Helpers

Use helper functions to reduce test boilerplate:

```typescript
import { createPortalWithFixtures } from './fixtures/portal-mock';

// Pre-configured with common entities
const mockPortal = createPortalWithFixtures();

// Add custom entities
const mockPortal = createPortalWithFixtures({
  pullData: {
    200: MY_CUSTOM_ENTITY
  }
});
```

**Available helpers:**
- `createPortalWithFixtures()` - Pre-configured with standard test entities
- `mockKindInstantiation()` - For kind creation tests
- `mockRelationCreation()` - For relation tests with nested response structure
- `createTestPortalClient()` - Convenience wrapper with call tracking

## Adding New Fixtures

### 1. Determine Fixture Type

**Kind Fixture** (add to `kinds.ts`):
- Represents a type/classification
- Used in modelPull responses
- Should have `_uid`, `name`, `_taxonomy`

**Entity Instance Fixture** (add to `entities.ts`):
- Represents a specific entity
- Used in modelPull responses
- May include relations, metadata, aspects

### 2. Follow EntityData Structure

All fixtures must conform to the `EntityData` interface from `@corpus-relica/sdk-protocol`:

```typescript
export const MY_FIXTURE: EntityData = {
  _uid: 12345,                        // Required
  name: { value: 'my-entity' },       // FactValue wrapper
  _taxonomy: [730000, 730044, 12345], // Classification chain
  // Optional fields as needed
};
```

**Critical requirements:**
- Use `_uid` field (not `uid`)
- Wrap scalar values in FactValue: `{ value: T }`
- Always include `_taxonomy` array with classification chain
- Use `null` for absent optional fields (don't omit)

### 3. Choose Appropriate UIDs

Follow these UID conventions:

**Quintessential Types (Real UIDs):**
- ANYTHING: 730000
- PHYSICAL_OBJECT: 730044
- ASPECT: 790229
- STATE: 790123
- OCCURRENCE: 193671

**Relation Types (Real UIDs):**
- IS_CLASSIFIED_AS: 1225
- HAS_AS_ASPECT: 1727
- IS_CHANGED_INTO: 1199
- IS_LOCATED_IN: 5138

**Test Kinds:**
- Range: 1000000-1999999
- Examples: BLOCK_KIND (1000001)

**Test Instances:**
- Use stable, recognizable UIDs: 73, 87, 91, 200, 300, etc.
- Match existing test UID patterns for consistency

**Temp UIDs (for Portal batch operations):**
- Range: 1-99
- Portal replaces these with actual UIDs after persistence

### 4. Add to Central Export

Add your new fixture to `index.ts`:

```typescript
export * from './kinds';
export * from './entities';
export * from './portal-mock';

// Explicitly export specific fixtures if needed
export { MY_NEW_FIXTURE } from './entities';
```

## Portal API Response Structures

Fixtures must match Portal's actual response format:

### modelPull Response

```typescript
{
  result: EntityData | null
}
```

### relate Response (Note nested structure!)

```typescript
{
  success: true,
  data: {
    success: true,  // Nested success field
    fact: {
      fact_uid: number,
      lh_object_uid: number,
      rel_type_uid: number,
      rh_object_uid: number,
      effective_from?: string,
      ...metadata
    }
  }
}
```

### submitBatch Response

```typescript
{
  success: true,
  facts: Fact[],
  summary: {
    totalFacts: number,
    byRelationType: Record<number, number>
  }
}
```

### modelScaffold Response

```typescript
{
  success: true,
  data: {
    facts: Fact[]
  }
}
```

### modelPersist Response

```typescript
{
  success: true,
  data: {
    created: Array<{ lh_object_uid: number }>
  }
}
```

## Common Patterns

### Temporal Metadata

For entities with temporal context (states, events):

```typescript
export const STATE_87: EntityData = {
  _uid: 87,
  name: { value: 'block-001-state-1' },
  _taxonomy: [730000, 790229, 790123],
  _metadata: {
    effective_from: '2024-01-15T10:00:00Z',
    created_at: '2024-01-15T10:00:00Z',
    latest_update: '2024-01-15T10:30:00Z',
    updated_at: '2024-01-15T10:30:00Z',
  },
};
```

### Nested Entities

For entities with related entities (blocks with states):

```typescript
export const BLOCK_73_WITH_STATES: EntityData = {
  ...BLOCK_73,
  states: [STATE_87, STATE_91],  // Array of nested entities
};
```

### Entity References

For relations to other entities:

```typescript
export const STATE_87: EntityData = {
  _uid: 87,
  // ...
  successor: { _uid: 91 },  // Reference to another entity
};
```

## Migration Examples

### Before (Inline Mock Data)

```typescript
mockPortal.modelPull.mockResolvedValue({
  result: {
    _uid: 790123,
    name: { value: 'state' },
    _taxonomy: [730000, 790229, 790123]
  }
});
```

### After (Using Fixture)

```typescript
import { STATE_KIND } from './fixtures/kinds';

mockPortal.modelPull.mockResolvedValue({
  result: STATE_KIND
});
```

### Before (Manual Mock Configuration)

```typescript
const mockPortal = createMockPortalClient();
mockPortal.modelPull.mockResolvedValue({
  success: true,
  data: { result: BLOCK_73 }
});
mockPortal.relate.mockResolvedValue({
  success: true,
  data: { success: true, fact: {...} }
});
```

### After (Using Helper)

```typescript
const mockPortal = createPortalWithFixtures({
  pullData: { 73: BLOCK_73 }
});
// relate() already configured with proper nested structure
```

## Best Practices

### ✅ DO:

- Keep fixtures minimal - only include fields tests actually use
- Use realistic UIDs that match production patterns
- Include proper taxonomy chains for all entities
- Document complex fixture structures with comments
- Share fixtures across multiple test suites
- Use Portal mock helpers to reduce boilerplate

### ❌ DON'T:

- Create fixtures for one-time use (use inline data instead)
- Include unnecessary fields that no tests read
- Mix test UID ranges (keep test entities in 1M+ range)
- Omit `_taxonomy` - all entities should have classification chain
- Use `uid` instead of `_uid` (EntityData requires `_uid`)
- Forget FactValue wrappers for scalar fields

## Troubleshooting

### "Property 'data' does not exist in type..." TypeScript errors

**Cause:** Using old `createMockPortalClient()` Jest mock instead of `MockPortalAPIClient`

**Fix:** Import and use `MockPortalAPIClient` or fixture helpers:
```typescript
import { createPortalWithFixtures } from './fixtures/portal-mock';
const mockPortal = createPortalWithFixtures();
```

### "Failed to retrieve name for kind X"

**Cause:** Kind fixture missing or modelPull not configured

**Fix:** Add kind to fixtures and configure mock:
```typescript
import { STATE_KIND } from './fixtures/kinds';
mockPortal.modelPull.mockResolvedValue({
  success: true,
  data: { result: STATE_KIND }
});
```

### "Entity X not found"

**Cause:** Entity not in mock pullData configuration

**Fix:** Add entity to pullData:
```typescript
const mockPortal = createPortalWithFixtures({
  pullData: { 73: BLOCK_73 }
});
```

## Related Documentation

- Portal API documentation (for response structures)
- `@corpus-relica/sdk-protocol` types (EntityData, FactValue, etc.)
- MockPortalAPIClient documentation (`adapters/__mocks__/portal-adapter.mock.ts`)

---

**Last Updated:** 2026-01-24
**Maintained By:** Backend SDK Team
