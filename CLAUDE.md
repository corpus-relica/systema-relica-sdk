# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

Systema Relica SDK is a **dual-architecture monorepo** providing backend and frontend SDKs for building semantic knowledge applications with the Relica platform. The architecture separates data operations (backend) from presentation logic (frontend) while maintaining a unified developer experience through a shared protocol.

**Key Principle**: Backend SDK = Data Layer (Producer), Frontend SDK = Presentation Layer (Consumer), Protocol = Shared Contract

## Monorepo Structure

This is a Yarn workspaces monorepo with three packages:

```
packages/
├── protocol/     # @corpus-relica/sdk-protocol - Shared types and interfaces
├── backend/      # @corpus-relica/sdk-backend  - Data layer, caching, pub/sub
└── frontend/     # @corpus-relica/sdk-frontend - Rich semantic entity model
```

### Package Dependencies

- `protocol` has no dependencies (foundation package)
- `backend` depends on `protocol`
- `frontend` depends on `protocol` and `socket.io-client`

**Critical**: Always build `protocol` first, as other packages depend on it.

**Package Manager**: This project uses **Yarn** exclusively. Do NOT use npm install - it will create conflicting package-lock.json files. Always use `yarn` commands.

## Development Commands

### Building

```bash
# Build all packages (in correct dependency order)
yarn build:all

# Build individual packages (only after protocol is built)
yarn build:protocol
yarn build:backend
yarn build:frontend

# Clean all build artifacts
yarn clean

# Clean and rebuild everything
yarn clean && yarn build:all
```

### Publishing to GitHub Packages

Packages are published to GitHub Packages registry (`@corpus-relica` scope).

```bash
# Publish protocol first (has no deps)
cd packages/protocol && npm publish && cd ../..

# Then backend and frontend (order doesn't matter)
cd packages/backend && npm publish && cd ../..
cd packages/frontend && npm publish && cd ../..
```

**Important**: Update version numbers using `npm version patch|minor|major` before publishing.

### Local Development with Verdaccio

**Verdaccio** is a lightweight private npm registry for local development and integration testing.

```bash
# Start Verdaccio (runs on http://localhost:4873 by default)
verdaccio

# In SDK repo - bump to dev version and publish locally
npm version 1.3.0-dev.1 --workspaces --no-git-tag-version
yarn install
yarn build:all

# Publish to local Verdaccio
cd packages/protocol && npm publish --registry http://localhost:4873 && cd ../..
cd packages/backend && npm publish --registry http://localhost:4873 && cd ../..
cd packages/frontend && npm publish --registry http://localhost:4873 && cd ../..

# In consuming project - install from local registry
npm install @corpus-relica/sdk-backend@1.3.0-dev.1 --registry http://localhost:4873
npm install @corpus-relica/sdk-frontend@1.3.0-dev.1 --registry http://localhost:4873
```

**Dev Version Strategy:**
- Use `-dev.x` suffix for local iterative development (e.g., `1.3.0-dev.1`, `1.3.0-dev.2`)
- Increment `.x` for each local iteration as you work out integration issues
- When ready for production release, remove `-dev.x` suffix and publish to GitHub Packages

## Commit Conventions

**IMPORTANT**: Do NOT include Claude Code attribution or co-authorship in commit messages.

Write clean, conventional commits without the "Generated with Claude Code" footer or "Co-Authored-By: Claude" trailer.

Good commit format:
```
type(scope): brief description

Optional longer explanation of what and why.
```

Example:
```
feat(backend): add TABLE_SPEC for physical object dimensions

Includes position and dimensional aspects (width, depth, height)
with nested value structures and units of measure.
```

## Architecture Patterns

### Command/Event Pattern

The SDK uses a **Producer-Consumer** architecture with command/event messaging:

1. **Commands** (frontend → backend): Requests to modify entities
   - `EntityCommandType`: SET_NAME, ADD_PARTICIPANT, SET_PERIOD, etc.
   - Commands are executed by backend, translated to Portal API operations

2. **Events** (backend → frontend): Notifications of state changes
   - `EntityEventType`: CREATED, UPDATED, DELETED, REFRESHED
   - Events trigger real-time UI updates via WebSocket

### Data Flow

```
Frontend SDK                Backend SDK
    ↓ (command)                ↓
    → REST/WebSocket     →  Portal API
    ← (event)                  ↓
    ← WebSocket         ←  Cache/PubSub
```

### Protocol Package (`@corpus-relica/sdk-protocol`)

Defines the shared contract between backend and frontend:

- **Core Types**: `EntityData`, `EntitySpec`, `FactValue`
- **Commands**: `EntityCommand`, `EntityCommandType`
- **Events**: `EntityEvent`, `EntityEventType`
- **Interfaces**: `EntityProducer` (backend), `EntityConsumer` (frontend)
- **Quintessential Types**: Gellish-based type system constants

**Key Files**:
- `types.ts`: EntityData, EntitySpec, Pull API V2 structures
- `commands.ts`: Command definitions for entity modifications
- `events.ts`: Event definitions for real-time updates
- `quintessential.ts`: Gellish type constants (PHYSICAL_OBJECT, ASPECT, ROLE, RELATION, STATE, OCCURRENCE)

### Backend Package (`@corpus-relica/sdk-backend`)

Handles data persistence, caching, authorization, and real-time pub/sub:

- **RelicaBackendSDK**: Main class implementing `EntityProducer`
- **Cache Adapters**: `InMemoryCacheAdapter`, interface for Redis
- **PubSub Adapters**: Interface for real-time event broadcasting
- **Command Translation**: Converts domain commands to Portal API operations

**Integration**: Designed for NestJS via dependency injection (see ARCHITECTURE.md examples).

### Frontend Package (`@corpus-relica/sdk-frontend`)

Provides rich semantic entity model with domain methods:

- **RelicaFrontendSDK**: Main class implementing `EntityConsumer`
- **SemanticEntity**: Proxy-based entity wrapper with dynamic method resolution
- **BehaviorRegistry**: Maps quintessential types to domain methods
- **React Hooks**: `useEntity`, `useEntities` for component integration
- **Optimistic Updates**: Immediate UI feedback with rollback on failure

**Key Feature**: Entities have methods like `event.addParticipant(uid)` resolved via Proxy based on entity taxonomy.

## Semantic Concepts

### Gellish Methodology

The SDK is built on **Gellish**, a formal ontology methodology with quintessential types:

1. **PHYSICAL_OBJECT** (730044): Tangible entities that can be located
2. **ASPECT** (790229): Properties, qualities, and characteristics
3. **ROLE** (160170): Participation types in relationships
4. **RELATION** (2850): Connections between entities
5. **STATE** (790123): States of being
6. **OCCURRENCE** (193671): Events, processes, and activities

**Note**: ANYTHING (730000) serves as the universal parent category that all entities inherit from.

### Entity Taxonomy

Entities have a `_taxonomy` array containing UIDs of all kinds they're classified as. This enables:
- Dynamic method resolution (entities inherit behaviors from their kinds)
- Type-safe classification checking
- Polymorphic entity handling

### Pull Specification

Entities are fetched using **Pull Specs** that define:
- Fields to retrieve (`_field` notation)
- Relations to traverse (`_via` notation with relation type UID)
- Nested structures with arrays (`_array: true`)

Example:
```typescript
{
  name: { _field: 'name' },
  participants: { _via: 5644, _array: true }
}
```

## TypeScript Configuration

Root `tsconfig.json` is shared across packages:
- **Target**: ES2020
- **Module**: CommonJS (for Node.js compatibility)
- **Strict mode**: Enabled
- **Declaration files**: Generated for type safety

Each package extends this configuration.

## Testing and Validation

**Current State**: SDK is in active development, testing infrastructure not yet implemented.

When adding tests:
- Use Jest for unit/integration tests
- Test command translation logic in backend
- Test optimistic updates in frontend
- Test WebSocket reconnection scenarios

## Common Workflows

### Adding a New Command

1. Define command type in `packages/protocol/src/commands.ts`
2. Add command translator in `packages/backend/src/core/backend-sdk.ts`
3. Add behavior method in `packages/frontend/src/core/behavior-registry.ts`
4. Rebuild all: `yarn build:all`

### Creating a New Entity Spec

Entity specs define what data to fetch from Portal. Create them in `packages/backend/src/specs/`:

1. Create new spec file (e.g., `person-spec.ts`):
   ```typescript
   import { EntitySpec } from '@corpus-relica/sdk-protocol';

   export const PERSON_SPEC: EntitySpec = {
     name: { _field: 'name' },
     email: { _via: 1234, _field: 'value' }, // relation UID for email
     employer: { _via: 5678 }, // nested entity reference
     skills: { _via: 9012, _array: true } // array of related entities
   };
   ```

2. Export from `packages/backend/src/specs/index.ts`
3. Rebuild backend: `yarn build:backend`
4. Use in queries:
   ```typescript
   const person = await sdk.get(uid, PERSON_SPEC);
   const people = await sdk.getByKind(PERSON_KIND_UID, PERSON_SPEC);
   ```

**Spec Design Tips**:
- Use `_field` for intrinsic properties (name, description)
- Use `_via` for relations (lookup relation UID in Portal)
- Add `_array: true` for one-to-many relations
- Nest specs for complex object graphs
- Keep specs focused (create multiple specs for different use cases)

### Using Quintessential Type Methods

The SDK provides **three tiers** of entity fetching methods to balance explicitness with convenience:

#### Tier 1: Generic `get()` - Explicit and Minimal
```typescript
// Basic fetch - minimal data (uid, name)
const entity = await backendSdk.get(uid);

// Explicit spec - full control over data shape
const entity = await backendSdk.get(uid, PHYSICAL_OBJECT_SPEC);
```

#### Tier 2: Type-Specific Methods - Ergonomic Defaults
Convenience methods that automatically apply appropriate specs:

**Backend SDK:**
```typescript
// Physical objects (position, dimensions, connections)
const table = await backendSdk.getPhysicalObject(uid);
const tableCustom = await backendSdk.getPhysicalObject(uid, CUSTOM_SPEC);

// Occurrences/events (period, participants, information)
const meeting = await backendSdk.getOccurrence(uid);

// Aspects (value, unit of measure)
const width = await backendSdk.getAspect(uid);

// Roles (participation types)
const authorRole = await backendSdk.getRole(uid);

// Relations (connection types)
const partOfRelation = await backendSdk.getRelation(uid);

// States (aspects, succession/transitions)
const activeState = await backendSdk.getState(uid);
```

**Frontend SDK:**
```typescript
// Same methods, return SemanticEntity with domain behaviors
const table = await frontendSdk.getPhysicalObject(uid);
const meeting = await frontendSdk.getOccurrence(uid);
const width = await frontendSdk.getAspect(uid);
```

**Available Specs:**
- `PHYSICAL_OBJECT_SPEC` - position, dimensions, connections
- `OCCURRENCE_SPEC` - period, temporal context (general for all occurrences)
- `EVENT_SPEC` - period, participants, information (specific event subtype)
- `QUANTIFIED_ASPECT_SPEC` - value, unit of measure
- `QUALIFIED_ASPECT_SPEC` - qualification, classification
- `ROLE_SPEC` - name, description
- `RELATION_SPEC` - name, description
- `STATE_SPEC` - aspects, succession

**Note:** OCCURRENCE is a quintessential type; EVENT is a specific subtype of OCCURRENCE. Use `OCCURRENCE_SPEC` for general occurrence entities, or `EVENT_SPEC` for event-specific entities (meetings, etc.) that need richer structure.

#### Tier 3: Inferred Spec Resolution - Dynamic Contexts
For scenarios where entity type is unknown at compile time:

**Backend SDK:**
```typescript
// Two-phase fetch:
// 1. Fetch minimal entity with taxonomy
// 2. Infer spec from quintessential type
// 3. Refetch with appropriate spec
const entity = await backendSdk.getWithInferredSpec(uid);
```

**Frontend SDK:**
```typescript
// Delegates to backend via ?infer=true
const entity = await frontendSdk.getWithInferredSpec(uid);
```

**Inference Priority:**
Checks taxonomy for quintessential types in order:
1. PHYSICAL_OBJECT (730044) → PHYSICAL_OBJECT_SPEC
2. OCCURRENCE (193671) → OCCURRENCE_SPEC
3. ASPECT (790229) → QUANTIFIED_ASPECT_SPEC
4. ROLE (160170) → ROLE_SPEC
5. RELATION (2850) → RELATION_SPEC
6. STATE (790123) → STATE_SPEC

**Consuming App Integration:**
Frontend's `getWithInferredSpec()` requires consuming app to route `?infer=true` to backend SDK's method:

```typescript
// NestJS example
@Get('entities/:uid')
async getEntity(
  @Param('uid') uid: number,
  @Query('infer') infer?: boolean,
  @Query('spec') spec?: string
) {
  if (infer) {
    return this.backendSdk.getWithInferredSpec(uid);
  }
  return this.backendSdk.get(uid, spec);
}
```

### Bidirectional Relation Traversal

The SDK supports **bidirectional relation traversal** for querying relationships in multiple directions. This pattern is implemented for physical object connections and can be applied to other relation types.

**Direction Parameter:**
- `'outbound'` (default): Follow relations FROM the entity (standard direction)
- `'inbound'`: Follow relations TO the entity (reverse direction)
- `'both'`: Combine outbound and inbound (merged and deduplicated)

**Backend SDK Example:**
```typescript
import { RELATION_DIRECTIONS } from '@corpus-relica/sdk-protocol';

// Get outbound connections (default - backward compatible)
const outbound = await backendSdk.physicalObjects.getConnections(tableUid);

// Get inbound connections (entities connecting TO this table)
const inbound = await backendSdk.physicalObjects.getConnections(tableUid, {
  direction: 'inbound'
});

// Get all connections in both directions
const allConnections = await backendSdk.physicalObjects.getConnections(tableUid, {
  direction: RELATION_DIRECTIONS.BOTH
});

// Combine with other options (depth, kindUid filtering)
const deepInbound = await backendSdk.physicalObjects.getConnections(tableUid, {
  direction: 'inbound',
  depth: 2,
  kindUid: PUMP_KIND_UID
});
```

**Frontend SDK Example:**
```typescript
// Frontend entities use the same direction parameter
const table = await frontendSdk.getPhysicalObject(tableUid);

// Get outbound connections (default)
const connections = table.getConnections();

// Get inbound connections
const inbound = table.getConnections('inbound');

// Get all connections
const allConnections = table.getConnections('both');
```

**How It Works:**

**Backend:**
- `'outbound'` uses the `connections` field from PHYSICAL_OBJECT_SPEC
- `'inbound'` uses the `connected` field (with `_reverse: true` in spec)
- `'both'` fetches both fields, merges arrays, and deduplicates by UID

**Frontend:**
- Accesses local entity data fields populated by backend SDK
- No additional API calls required for direction changes
- Same deduplication logic for `'both'` direction

**Backward Compatibility:**
- Direction parameter is optional and defaults to `'outbound'`
- Existing code continues to work without modification
- New consumers can opt into bidirectional traversal as needed

**Applying to Other Relation Types:**

This pattern can be extended to other relations by:
1. Adding inbound field to spec with `_reverse: true`
2. Adding direction parameter to relation methods
3. Implementing the same field-access logic

Example for composition (part-whole):
```typescript
// getParts() could support:
// - 'outbound': parts of this whole
// - 'inbound': wholes containing this part
// - 'both': all composition relationships
```

### Retrieving Units of Measure

The SDK provides a method to retrieve all units of measure (UOMs) from the database. UOMs are qualifications of Scale in Gellish methodology - they characterize measurement scales (distinct from specialization/subtyping).

**Backend SDK Example:**
```typescript
import { RelicaBackendSDK, UnitOfMeasure } from '@corpus-relica/sdk-backend';

// Get all UOMs (first call fetches from Portal)
const uoms: UnitOfMeasure[] = await sdk.getUOMs();
// Returns ~1400 UOMs like:
// [{ uid: 920245, name: 'cm', description: 'centimeter' }, ...]

// Subsequent calls return cached data (no Portal call)
const uomsCached = await sdk.getUOMs();

// Force refresh to get latest data from Portal
const uomsFresh = await sdk.getUOMs({ refresh: true });

// Also accessible via domain operations (no caching)
const uomsDirect = await sdk.scales.getUOMs();
```

**UnitOfMeasure Interface:**
```typescript
interface UnitOfMeasure {
  uid: number;       // Unique identifier
  name: string;      // Display name (e.g., "meter", "kilogram")
  description?: string; // Optional description/definition
}
```

**Use Case:** Present UOM selection interfaces (dropdowns, autocomplete) when creating quantified aspects.

**Caching Strategy:**
- SDK-level cache (separate from entity cache)
- No automatic TTL expiration - UOMs are relatively static
- Manual refresh via `{ refresh: true }` option

### Updating Versions

**IMPORTANT**: All three packages must always be kept at the same version number to avoid dependency mismatches.

```bash
# Bump all packages to the same version (from root)
npm version 1.x.x --workspaces --no-git-tag-version

# Update internal dependencies in backend and frontend
# Edit packages/backend/package.json:
#   "@corpus-relica/sdk-protocol": "^1.x.x"
# Edit packages/frontend/package.json:
#   "@corpus-relica/sdk-protocol": "^1.x.x"

# Update lockfile and rebuild
yarn install
yarn build:all

# Publish all packages
cd packages/protocol && npm publish && cd ../..
cd packages/backend && npm publish && cd ../..
cd packages/frontend && npm publish && cd ../..
```

**Why keep versions in sync?**
- Prevents nested node_modules with mismatched versions
- Simpler to track what's published together
- Avoids type incompatibilities between packages
- Follows monorepo best practices

**Example of what goes wrong:**
If backend@1.1.1 depends on protocol@^1.0.0 instead of @^1.1.1, yarn may install an older protocol version nested in backend's node_modules, causing type errors in consuming projects.

## Versioning Strategy

This project follows **Semantic Versioning** with incremental releases.

### Version Number Meaning

- **MAJOR** (x.0.0): Breaking API changes
- **MINOR** (0.x.0): New features, backward compatible
- **PATCH** (0.0.x): Bug fixes, backward compatible

### Guiding Principles

1. **Release features incrementally** - Each completed feature gets a MINOR bump. Don't batch features waiting for "domain completion."

2. **Bug fixes use PATCH** - Fix in v1.4.0? Release as v1.4.1.

3. **Milestones are editorial, not encoded in versions** - When a domain is "complete," announce it in release notes and documentation, not in the version number itself.

4. **Don't hold features hostage** - A working feature should be published. Consumers benefit from incremental access.

**Example pattern:**
```
v1.4.0 - Feature A
v1.4.1 - Bug fix
v1.5.0 - Feature B
v1.6.0 - Feature C ← "Domain X complete" announced in release notes
v1.7.0 - Start next domain
```

### Pre-release Versions

For local development iteration with Verdaccio:
- Use `-dev.x` suffix: `1.5.0-dev.1`, `1.5.0-dev.2`
- Remove suffix when publishing to GitHub Packages

### Epic Planning

For multi-issue epics, create a dedicated planning document (e.g., `docs/EPIC_NAME.md`) that tracks:
- Phases and their issues
- Version targets per phase
- Current progress

This keeps CLAUDE.md stable while epic-specific details live in their own documents.

### Local Development Against Consuming Project

Use Verdaccio for iterative local development:

```bash
# Make changes to SDK, then bump dev version and republish
npm version 1.3.0-dev.2 --workspaces --no-git-tag-version
yarn install && yarn build:all
cd packages/protocol && npm publish --registry http://localhost:4873 && cd ../..
cd packages/backend && npm publish --registry http://localhost:4873 && cd ../..
cd packages/frontend && npm publish --registry http://localhost:4873 && cd ../..

# In consuming project, update to new dev version
npm install @corpus-relica/sdk-backend@1.3.0-dev.2 --registry http://localhost:4873
npm install @corpus-relica/sdk-frontend@1.3.0-dev.2 --registry http://localhost:4873
```

## Documentation Files

- **README.md**: Overview and installation instructions
- **QUICKSTART.md**: GitHub Packages authentication setup
- **COMMANDS.md**: Publishing and development command reference
- **PUBLISHING.md**: Detailed GitHub Packages publishing guide
- **docs/ARCHITECTURE.md**: Comprehensive dual-SDK architecture specification
- **docs/MIGRATION_GUIDE.md**: Migration from single to dual SDK
- **docs/STATUS.md**: Implementation status and known issues

## Key Architectural Decisions

1. **Dual SDK Split**: Backend handles data/auth, frontend handles UX/domain logic
2. **Shared Protocol**: Type-safe contract ensures compatibility
3. **Command/Event Pattern**: Clean separation of writes (commands) and reads (queries/events)
4. **Proxy-Based Methods**: Frontend entities dynamically resolve methods from taxonomy
5. **Optimistic Updates**: Immediate UI feedback with automatic rollback on failure
6. **Real-time Sync**: WebSocket pub/sub for collaborative editing

## Integration Points

### Backend Integration (NestJS)
- Inject `RelicaBackendSDK` as provider
- Wire up Portal API client adapter
- Configure cache adapter (Redis recommended for production)
- Set up WebSocket gateway for pub/sub
- **Auth: Use `withToken()` for request-scoped isolation** (see below)

#### Request-Scoped Auth with `withToken()`

In multi-user server contexts, use `withToken()` to create a request-scoped SDK
wrapper. This prevents cross-user token leakage between concurrent requests.

```typescript
// NestJS controller pattern
@Get('entities/:uid')
async getEntity(@Param('uid') uid: number, @Req() req: AuthenticatedRequest) {
  const scoped = this.sdk.withToken(req.user.portalToken);
  return scoped.get(uid);
}

// Domain operations also work through the scoped instance
@Get('entities/:uid/connections')
async getConnections(@Param('uid') uid: number, @Req() req: AuthenticatedRequest) {
  const scoped = this.sdk.withToken(req.user.portalToken);
  return scoped.physicalObjectOps.getConnections(uid);
}
```

**Important:** `setUserToken()` has been removed. `withToken()` is now the only
supported auth pattern for backend request scoping. See #103.

### Frontend Integration (React)
- Wrap app in `RelicaSDKProvider`
- Use `useEntity(uid)` and `useEntities(kindUid)` hooks
- Entity methods automatically execute commands
- Real-time updates handled transparently

## Portal API Context

The backend SDK integrates with **Portal**, Relica's central API gateway:
- **Pull API V2**: Fetch entities with specifications
- **Classified Query**: Get all entities of a kind
- **Scaffold**: Create complex entity structures
- **Submit Facts**: Persist relationships

Commands are translated to Portal API operations by the backend SDK.
