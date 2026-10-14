# ADR-001: Bidirectional Relation Traversal API Pattern

**Date**: 2026-01-22
**Status**: Superseded for connections (4.0.0, #184)
**Context**: Adding `connectedTo` (inbound connections) to PHYSICAL_OBJECT_SPEC revealed need for bidirectional relation traversal
**Decision**: Use direction parameter pattern with typed union for all bidirectional relations

> **Superseded for connections (2026-10-14, #184).** Since systema-relica#1302
> only connection assemblies (340022) can be on the left of 1487, so an
> object's "outbound connections" no longer exist. Backend
> `getConnections(uid)` answers the assemblies on a thing; `getConnected(assemblyUid)`
> answers what an assembly joins; the `direction` option is gone. The
> pattern below still describes the frontend's cache-only readers
> (`getConnections(direction)`, `getLocation(direction)`).

## Context

While implementing quintessential type-specific methods (issue #59), we added a `connectedTo` field to PHYSICAL_OBJECT_SPEC to capture inbound connections (things connected TO a physical object). This raised the question: how should the `getConnections()` API method handle bidirectional traversal?

### Problem Statement

Graph relations in Relica are inherently directional:
- **Outbound**: Relations where this entity is the left-hand object (subject)
- **Inbound**: Relations where this entity is the right-hand object (object)

Several relation types in our specs need bidirectional traversal:
1. **Connections** (PHYSICAL_OBJECT): `connections` (outbound) and `connectedTo` (inbound)
2. **Successions** (STATE): `succession` shows next state, but we may need previous states
3. **Future relations**: Dependencies, participations, containment hierarchies, etc.

### Constraints

1. Must maintain backward compatibility with existing `getConnections()` usage
2. Should establish a pattern applicable to other bidirectional relations
3. Must be type-safe and prevent runtime errors from typos
4. Should be explicit and self-documenting
5. Must align with SDK's philosophy of clarity over brevity

### Alternatives Considered

We evaluated two primary approaches:

#### Option A: Separate Methods per Direction
```typescript
async getConnections(uid: number): Promise<EntityData[]>
async getInboundConnections(uid: number): Promise<EntityData[]>
async getAllConnections(uid: number): Promise<EntityData[]>

async getSuccessions(uid: number): Promise<EntityData[]>
async getInboundSuccessions(uid: number): Promise<EntityData[]>
async getAllSuccessions(uid: number): Promise<EntityData[]>
```

#### Option B: Direction Parameter (Chosen)
```typescript
async getConnections(
  uid: number,
  direction: RelationDirection = 'outbound'
): Promise<EntityData[]>

async getSuccessions(
  uid: number,
  direction: RelationDirection = 'outbound'
): Promise<EntityData[]>
```

## Decision

**We will use a direction parameter with a typed union (`RelationDirection`) for all bidirectional relation methods.**

The pattern establishes:
1. Shared `RelationDirection` type in protocol package: `'outbound' | 'inbound' | 'both'`
2. Direction parameter defaults to `'outbound'` (backward compatible)
3. Consistent naming: 'outbound', 'inbound', 'both' (explicit, not abbreviated)
4. All future bidirectional relation methods follow this pattern

## Consequences

### Positive

1. **Establishes consistent vocabulary**: "Direction" becomes a first-class concept across all relation methods
2. **Scales gracefully**: Every new bidirectional relation uses same pattern - no method explosion
3. **Type-safe**: Union type prevents typos and invalid direction values
4. **Self-documenting**: Clear intent with explicit direction names (not 'out'/'in' abbreviations)
5. **Backward compatible**: Default 'outbound' maintains existing behavior
6. **DRY principle**: One pattern to learn, applies universally
7. **Flexible composition**: Easy to add more direction variants if needed (e.g., 'upstream', 'downstream')

### Negative

1. **Requires enum/constants for best DX**: Consumers may prefer `RELATION_DIRECTIONS.INBOUND` over string literals
2. **Slightly more verbose**: `getConnections(uid, 'inbound')` vs hypothetical `getInboundConnections(uid)`
3. **Runtime validation needed**: Must validate direction parameter at runtime (though TypeScript catches at compile time)
4. **Parameter ordering matters**: If we add more parameters later, direction position is fixed

## Technical Analysis

### Implementation Structure

**Protocol Package** (`@corpus-relica/sdk-protocol`):
```typescript
// types.ts
export type RelationDirection = 'outbound' | 'inbound' | 'both';

// constants.ts
export const RELATION_DIRECTIONS = {
  OUTBOUND: 'outbound' as const,
  INBOUND: 'inbound' as const,
  BOTH: 'both' as const,
} as const;
```

**Backend SDK** (`@corpus-relica/sdk-backend`):
```typescript
import { RelationDirection, EntityData } from '@corpus-relica/sdk-protocol';

async getConnections(
  uid: number,
  direction: RelationDirection = 'outbound'
): Promise<EntityData[]> {
  const token = this.ensureToken();

  switch (direction) {
    case 'outbound':
      // Fetch entity with PHYSICAL_OBJECT_SPEC (has connections field)
      const entity = await this.get(uid, PHYSICAL_OBJECT_SPEC);
      return entity.connections || [];

    case 'inbound':
      // Fetch entity with spec including connectedTo field
      const specWithInbound = {
        ...PHYSICAL_OBJECT_SPEC,
        connectedTo: {
          _via: 5526, // IS_CONNECTED_TO relation
          _inverse: true, // Inbound traversal
          _array: true,
          name: { _field: 'lh_object_name' },
        },
      };
      const entityWithInbound = await this.get(uid, specWithInbound);
      return entityWithInbound.connectedTo || [];

    case 'both':
      // Fetch both and merge
      const outbound = await this.getConnections(uid, 'outbound');
      const inbound = await this.getConnections(uid, 'inbound');
      return [...outbound, ...inbound];
  }
}

async getSuccessions(
  uid: number,
  direction: RelationDirection = 'outbound'
): Promise<EntityData[]> {
  // Similar pattern for state succession traversal
  const token = this.ensureToken();

  switch (direction) {
    case 'outbound':
      // Next states (IS_CHANGED_INTO)
      const entity = await this.get(uid, STATE_SPEC);
      return entity.succession ? [entity.succession] : [];

    case 'inbound':
      // Previous states (inverse of IS_CHANGED_INTO)
      const specWithPrevious = {
        ...STATE_SPEC,
        predecessors: {
          _via: 1199, // IS_CHANGED_INTO
          _inverse: true,
          _array: true,
          name: { _field: 'lh_object_name' },
        },
      };
      const entityWithPrevious = await this.get(uid, specWithPrevious);
      return entityWithPrevious.predecessors || [];

    case 'both':
      const next = await this.getSuccessions(uid, 'outbound');
      const previous = await this.getSuccessions(uid, 'inbound');
      return [...previous, ...next];
  }
}
```

**Frontend SDK** (`@corpus-relica/sdk-frontend`):
```typescript
import { RelationDirection, EntityData } from '@corpus-relica/sdk-protocol';
import { SemanticEntity } from './semantic-entity';

async getConnections(
  uid: number,
  direction: RelationDirection = 'outbound'
): Promise<SemanticEntity[]> {
  const response = await fetch(
    `${this.backendUrl}/entities/${uid}/connections?direction=${direction}`,
    { headers: this.getHeaders() }
  );
  const data: EntityData[] = await response.json();
  return data.map(d => new SemanticEntity(d, this));
}

async getSuccessions(
  uid: number,
  direction: RelationDirection = 'outbound'
): Promise<SemanticEntity[]> {
  const response = await fetch(
    `${this.backendUrl}/entities/${uid}/successions?direction=${direction}`,
    { headers: this.getHeaders() }
  );
  const data: EntityData[] = await response.json();
  return data.map(d => new SemanticEntity(d, this));
}
```

### Example Usage in Consuming Apps

**Using String Literals**:
```typescript
// Outbound (default)
const connections = await sdk.getConnections(tableUid);

// Explicit inbound
const connectedTo = await sdk.getConnections(tableUid, 'inbound');

// Both directions
const allConnections = await sdk.getConnections(tableUid, 'both');
```

**Using Constants (Recommended)**:
```typescript
import { RELATION_DIRECTIONS } from '@corpus-relica/sdk-protocol';

const inbound = await sdk.getConnections(
  tableUid,
  RELATION_DIRECTIONS.INBOUND
);

const all = await sdk.getSuccessions(
  stateUid,
  RELATION_DIRECTIONS.BOTH
);
```

**In React Components**:
```typescript
import { useEntity, RELATION_DIRECTIONS } from '@corpus-relica/sdk-frontend';

function ConnectionsView({ uid }: { uid: number }) {
  const [direction, setDirection] = useState(RELATION_DIRECTIONS.OUTBOUND);
  const connections = useConnections(uid, direction);

  return (
    <div>
      <select value={direction} onChange={e => setDirection(e.target.value)}>
        <option value={RELATION_DIRECTIONS.OUTBOUND}>Connected From</option>
        <option value={RELATION_DIRECTIONS.INBOUND}>Connected To</option>
        <option value={RELATION_DIRECTIONS.BOTH}>All Connections</option>
      </select>
      {connections.map(conn => <ConnectionCard key={conn.uid} entity={conn} />)}
    </div>
  );
}
```

### Performance Considerations

| Scenario | Direction | API Calls | Portal Queries | Notes |
|----------|-----------|-----------|----------------|-------|
| Single direction | `'outbound'` or `'inbound'` | 1 | 1 | Optimal |
| Both directions | `'both'` | 1 | 2 | Two sequential fetches, could optimize with parallel fetch |
| Cached entities | Any | 1 | 0-1 | Cache hit reduces Portal load |

**Future Optimization**: For `'both'` direction, we could implement parallel fetching:
```typescript
case 'both':
  const [outbound, inbound] = await Promise.all([
    this.getConnections(uid, 'outbound'),
    this.getConnections(uid, 'inbound'),
  ]);
  return [...outbound, ...inbound];
```

## Alternatives Considered

### Option 1: Separate Methods per Direction
- **Pros**:
  - Extremely explicit: `getInboundConnections()` is self-documenting
  - No parameters to remember
  - Slightly simpler implementation per method
- **Cons**:
  - Method explosion: 3 methods × N relation types = 3N methods
  - Inconsistent with SDK philosophy (we chose `getPhysicalObject()` not `get(uid, 'physical')`)
  - Harder to maintain: each new relation type requires 3 method definitions
  - DRY violation: shared logic duplicated across methods
- **Why rejected**: Doesn't scale well as we add more bidirectional relations. Would result in dozens of nearly-identical methods.

### Option 2: Abbreviated Direction ('out', 'in', 'both')
- **Pros**:
  - Slightly less verbose
  - Common in other graph databases
- **Cons**:
  - Ambiguous: 'in' vs 'inbound' - which is clearer?
  - Inconsistent with SDK's explicit naming philosophy
  - Harder to grep/search for: 'in' has many false positives
- **Why rejected**: Explicitness trumps brevity in SDK API design.

### Option 3: Boolean Flags (inbound: boolean, outbound: boolean)
```typescript
getConnections(uid, { inbound: true, outbound: false })
```
- **Pros**:
  - Maximum flexibility
  - Can express any combination
- **Cons**:
  - Overly complex for common case (single direction)
  - Easy to create invalid states: `{ inbound: false, outbound: false }`
  - More verbose than necessary
- **Why rejected**: Over-engineered for the problem space.

## Lessons Learned

1. **Patterns matter more early**: Establishing this pattern now (ADR-001) prevents inconsistent APIs later
2. **Graph semantics are complex**: Directionality is fundamental to graph traversal and deserves first-class treatment
3. **Explicit beats clever**: Using full words ('outbound'/'inbound') over abbreviations improves clarity
4. **Type safety is worth it**: Union types catch errors at compile time, not runtime
5. **Constants enhance DX**: Providing `RELATION_DIRECTIONS` constants improves autocomplete and discoverability

## Future Considerations

### When to Use This Pattern

**DO use direction parameter** for:
- Relations that naturally have meaningful inverse (connections, containment, succession)
- Relations frequently traversed in both directions
- Relations where "both" is a common use case

**DON'T use direction parameter** for:
- Unidirectional relations (classifications, aspects)
- Relations where inverse doesn't make semantic sense
- Relations rarely traversed in reverse

### Potential Extensions

1. **Recursive Traversal**: Add depth parameter for transitive closure
   ```typescript
   getConnections(uid, 'outbound', { maxDepth: 3 })
   ```

2. **Filtered Traversal**: Add predicate for selective traversal
   ```typescript
   getConnections(uid, 'both', { filter: conn => conn.type === 'electrical' })
   ```

3. **Path Finding**: Specialized methods for graph algorithms
   ```typescript
   findPath(fromUid, toUid, 'connections')
   ```

4. **Additional Directions**: If domain requires (e.g., temporal graphs)
   ```typescript
   type RelationDirection = 'outbound' | 'inbound' | 'both' | 'upstream' | 'downstream';
   ```

### Post-V1.0: Ergonomic Method Names

**Note (2026-01-22)**: During prototyping, the direction parameter pattern serves us well for consistency and reducing API surface area. However, once the system stabilizes and we move toward production-ready frontend APIs, we may want to revisit this decision in favor of **semantically explicit method names** that prioritize ergonomics over consistency.

**Potential future API** (frontend SDK only):
```typescript
// Instead of direction parameter:
getConnections(uid, 'inbound')
getConnections(uid, 'outbound')
getConnections(uid, 'both')

// Could become separate methods:
getConnectedTo(uid)      // Things connected TO this (inbound)
getConnectedWith(uid)    // Things this connects WITH (outbound)
getAllConnections(uid)   // Both directions

// Similarly for succession:
getPredecessorStates(uid)  // States that came before (inbound)
getSuccessorStates(uid)    // States that come after (outbound)
getAllStateTransitions(uid)
```

**Rationale for future change:**
- **Frontend ergonomics**: Method names convey semantic meaning without requiring parameter knowledge
- **Discoverability**: IDE autocomplete surfaces `getConnectedTo` vs remembering direction parameter
- **Natural language**: "Get things connected to X" is more intuitive than "Get connections inbound"
- **Reduced cognitive load**: No need to remember 'outbound'/'inbound' semantics per relation type

**Challenges:**
- Semantic naming is tricky: "connected with" vs "connected to" vs "connections from"
- Method proliferation: 3 methods per bidirectional relation type
- Inconsistency with backend SDK (which may keep direction parameters for flexibility)

**Timeline:**
- **Now (V1.0 development)**: Keep direction parameter pattern for consistency during prototyping
- **Post-V1.0**: Consider separate methods once relation semantics solidify and we have real usage patterns
- **Implementation**: Could maintain both APIs during transition (direction parameter for power users, named methods for ergonomics)

**This is NOT a decision change** - just a note for future consideration once we've lived with the current pattern and understand real-world usage better.

### Migration Path

If we later discover this pattern doesn't work:
1. Deprecate direction parameter (mark with `@deprecated`)
2. Introduce new methods with improved API
3. Maintain both for 2-3 versions
4. Remove deprecated API in next major version

### Related Patterns to Watch

- **Pagination**: Large connection sets may need cursor-based pagination
- **Lazy Loading**: Defer fetching connection details until accessed
- **Caching**: Direction-aware cache keys to prevent stale data

## References

- [Issue #59: Add quintessential type-specific get methods](https://github.com/corpus-relica/systema-relica-sdk/issues/59)
- [PR #60: Implement quintessential type methods](https://github.com/corpus-relica/systema-relica-sdk/pull/60)
- [PHYSICAL_OBJECT_SPEC with connections and connectedTo](../backend/src/specs/physical-object-spec.ts)
- [STATE_SPEC with succession](../backend/src/specs/state-spec.ts)
- [Gellish Methodology](https://gellish.net/) - Semantic foundation for relation types
- [Neo4j Direction Traversal](https://neo4j.com/docs/cypher-manual/current/clauses/match/#match-relationship-types) - Similar pattern in other graph systems

## Decision

**We will implement the direction parameter pattern for all bidirectional relation methods.**

### Action Items

1. ✅ Add `RelationDirection` type to protocol package
2. ✅ Add `RELATION_DIRECTIONS` constants to protocol package
3. [ ] Update `getConnections()` in backend SDK with direction parameter
4. [ ] Update `getConnections()` in frontend SDK with direction parameter
5. [ ] Add direction parameter to future bidirectional methods (getSuccessions, etc.)
6. [ ] Document pattern in CLAUDE.md for future contributors
7. [ ] Add examples to QUICKSTART.md showing direction usage
8. [ ] Update TypeScript JSDoc comments with direction parameter details

### Review Criteria

This ADR should be reviewed when:
- Implementing the 5th+ bidirectional relation method (validate pattern still scales)
- User feedback suggests confusion about direction semantics
- Performance issues emerge with 'both' direction queries
- New relation types don't fit the 'outbound'/'inbound' model
