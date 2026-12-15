# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Context

The rules for changing the SDK that the code doesn't make obvious:

@docs/design-notes.md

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

# In SDK repo - bump to dev version, then build and publish locally
./scripts/bump-version.sh 1.3.0-dev.1
yarn publish:local    # ./scripts/publish-local.sh [registry-url]

# In consuming project - install from local registry
npm install @corpus-relica/sdk-backend@1.3.0-dev.1 --@corpus-relica:registry=http://localhost:4873
npm install @corpus-relica/sdk-frontend@1.3.0-dev.1 --@corpus-relica:registry=http://localhost:4873
```

Don't hand-run `npm publish --registry http://localhost:4873`: the
`~/.npmrc` scope mapping sends it to GitHub. `publish-local.sh` works around
that (it points each package's `publishConfig.registry` at Verdaccio and passes
the scope flag) and restores the package.json files afterwards.
Installing needs the scope flag for the same reason.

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
   - `EntityCommandType`: SET_NAME, ADD_PARTICIPANT, REMOVE_PART, etc.
   - The backend's `execute()` runs each command's handler, a domain
     operation (see "Commands and Their Answers")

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

1. In `packages/protocol/src/commands.ts`, add the `EntityCommandType`
   member, its `CommandArgs` entry and its `CommandResultData` entry.
2. Add its handler to `commandHandlers` in
   `packages/backend/src/core/backend-sdk.ts`. Until it has one, the backend
   doesn't compile.
3. Add the behavior method in `packages/frontend/src/core/semantic-entity.ts`,
   building an `EntityCommand<EntityCommandType.X>`.
4. Add its row to the `CASES` table in `command-translation.test.ts`, which
   also doesn't compile without it.
5. Rebuild all: `yarn build:all`

### Commands and Their Answers

A command is the browser's write: a `SemanticEntity` behavior builds an
`EntityCommand`, the frontend POSTs it to the host's `/entities/commands`,
and the host calls the backend's `sdk.execute(command)`. Server code calls
the domain operations (`sdk.physicalObjectOps.*`) directly instead.

Protocol types both ends of every command (#193):
- `CommandArgs[T]`: what it takes. `EntityCommand<T>` carries it, and a bare
  `EntityCommand` is the union, so `switch (command.type)` narrows `args`.
- `CommandResultData[T]`: what it answers as `CommandResult<T>.data`.

The backend's `commandHandlers` is a mapped type over both maps, so a
missing handler, or one answering the wrong shape, doesn't compile. The
frontend's `executeCommand<T>` answers `CommandResultData[T]`, and the
behavior suites' `MockBackendConnection` (`__tests__/utils/mock-backend.ts`)
only accepts mocked answers of that type.

Every command answers by one rule:

| The command… | answers | e.g. |
|---|---|---|
| creates a thing | its UID, named | CREATE_OCCURRENCE `{ occurrenceUid }`, CREATE_STATE `{ stateUid }` |
| relates | the facts it wrote | ADD_PART, CONNECT, PUT_IN `{ factUid }`; ADD_INVOLVEMENT `{ factUids }` |
| removes | `{ removed: ResolvedFact[] }` | REMOVE_PART, UNLOCATE, REMOVE_PARTICIPANT |
| does anything else | no `data` | SET_NAME, UPDATE_INFORMATION |

A command arriving untyped over HTTP with an unknown `type` answers
`{ success: false, error: "Command type 'x' not implemented" }`.

### Entity Fetching

All reads go through a single entry point. Shape is determined server-side
by the archivist's resolution layer based on the entity's taxonomy — consumers
don't pass specs.

**Backend SDK:**
```typescript
const entity = await backendSdk.get(uid);
const entities = await backendSdk.getByKind({ kindUid: PUMP_KIND_UID });
```

**Frontend SDK:**
```typescript
const entity = await frontendSdk.get(uid);     // SemanticEntity with domain behaviors
const entities = await frontendSdk.getByKind(PUMP_KIND_UID);
```

Typed wrappers (`getPhysicalObject`, `getOccurrence`, `getAspect`, `getRole`,
`getRelation`, `getState`) exist as thin aliases for `get(uid)`; they don't
change the returned shape. They survive as convenience for code that wants
a typed call site.

**Extending the returned shape:** the canonical specs per quintessential type
live in archivist (see `canonical-specs.ts`). Prefer extending the
archivist-side spec over one-off client reads — that way every consumer sees
the same shape and caching is coherent.

**Spec-driven pull (escape hatch, #170):** When the resolution layer's
canonical shape doesn't cover a bespoke multi-hop need, the backend SDK
exposes `sdk.pull(uid, spec)` as an explicit sibling to `sdk.get(uid)`:

| Method | Shape source | Use when |
|---|---|---|
| `sdk.get(uid)` | Server-side resolution layer (canonical) | You want "the normal shape" for this entity |
| `sdk.pull(uid, spec)` | Caller-provided `EntitySpec` | You need a specific multi-hop shape the canonical one doesn't cover |

```typescript
import { EntitySpec } from '@corpus-relica/sdk-protocol';

const spec: EntitySpec = {
  aspects: {
    _via: HAS_AS_ASPECT,
    _array: true,
    name: { _field: 'rh_object_name' },
    kind: { _via: IS_CLASSIFIED_AS, name: { _field: 'rh_object_name' } },
  },
};
const entity = await backendSdk.pull(tableUid, spec);
```

Caveats: `sdk.pull` is not cached (spec-driven shapes are caller-specific
and would collide with the resolution-layer cache keyed on UID alone), and
bypasses the canonical spec — shape can drift if server-side fields change
under you. Prefer `sdk.get` unless you have a concrete bespoke need.

Frontend SDK does **not** currently expose `pull`. Spec-driven reads live on
the backend only until real client-side UX evidence justifies a browser
wrapper: new runtime methods go on the backend SDK only.

### Connections Go Through Connection Assemblies

Role 1 of relation 1487 ("connecting assembly") is played only by
**connection assemblies** (340022). Physical objects are never connected
directly: a flange connects to the pump and to the pipe
(systema-relica#1302). The backend SDK mirrors that:

| Method | Invoked on | Answers |
|---|---|---|
| `connect(assemblyUid, targetUid)` | the assembly | writes `assembly > 1487 > target`; refused on a non-assembly |
| `getConnected(assemblyUid)` | the assembly | what it joins (`assembly > 1487 > *`) |
| `getConnections(uid)` | any physical object | the assemblies on it (`* > 1487 > self`) |
| `disconnect(aUid, bUid)` | either end | removes 1487 in either direction |

```typescript
await sdk.physicalObjectOps.connect(flangeUid, pumpUid);
await sdk.physicalObjectOps.connect(flangeUid, pipeUid);

const assemblies = await sdk.physicalObjectOps.getConnections(pumpUid); // [flange]
const joined = await sdk.physicalObjectOps.getConnected(flangeUid);     // [pump, pipe]
```

`getConnections` has no `direction` option any more, and `areConnected` /
`getMutualConnections` are gone (4.0.0, #184). The frontend's cache-only
`entity.getConnections(direction)` still reads the pulled `connections` /
`connected` fields: outbound is non-empty only for an assembly.

### Removes Take the Other Thing, and Answer What They Removed

Every remove method finds its fact from the two things and the exact
relation, never from a fact UID (systema-relica#1305, #1315). Each answers
`{ removed: ResolvedFact[] }`, built from the method's `removed` return
(systema-relica#1319). It's `[]` when nothing matched, because a remove never
fails for want of something to remove.

| SDK method | Invoked on | Removes |
|---|---|---|
| `physicalObjectOps.disconnect(aUid, bUid)` | `aUid` | `a > =1487 > b` or `b > =1487 > a` |
| `physicalObjectOps.removePart(wholeUid, partUid)` | the part | `part > =1190 > whole` |
| `physicalObjectOps.takeOut(containerUid, itemUid)` | the item | `item > =4692 > container` |
| `physicalObjectOps.removeAspect(objectUid, aspectUid)` | the owner | the aspect, with its value |
| `states.removeAspect(stateUid, aspectUid)` | the state | the aspect, with its value |
| `states.unrelateCause(effectUid, causeUid)` | the effect | `cause > =1922 > effect` |
| `occurrences.removeCauseBeginOf(occUid, stateUid)` | the occurrence | `occ > =4671 > state` |
| `occurrences.removeCauseEndOf(occUid, stateUid)` | the occurrence | `occ > =4672 > state` |
| `occurrences.removeInvolvement(occUid, objectUid, relUid)` | the occurrence | `occ > =relUid > object` |
| `occurrences.removeParticipant(occUid, participantUid)` | the occurrence | `occ > =5644 > participant` |
| `physicalObjectOps.removeFromLocation(objectUid, locationUid)` | the object | `object > =5138 > location` |
| `physicalObjectOps.unlocate(objectUid)` | the object | `object > =5138 > *`, every location |

The last four answer `removed` since systema-relica#1343 (#193).

Domain removes invalidate both ends' caches. The commands carry the other
thing too:
- `DISCONNECT` takes `{ targetUid }`.
- `REMOVE_PART` takes `{ partUid }` and is sent to the whole.
- `TAKE_OUT` takes `{ itemUid, containerUid }`.
- `REMOVE_ASPECT` and `STATE_REMOVE_ASPECT` take `{ aspectUid }` and are sent to the owner.

### Portal Answers and Errors

`PortalClient.makeRequest` reads Portal's envelope (`unwrapPortalBody`, #185):

| Portal answers | `PortalResponse` |
|---|---|
| `{ success: true, data }` | `{ success: true, data: <inner data> }` |
| a 2xx `{ success: false, … }` (most REST refusals) | `{ success: false, error, statusCode, data: <whole body> }` |
| anything else (invoke result, pull, bare arrays, search) | `{ success: true, data: <body> }` |
| a 4xx/5xx | `{ success: false, error, statusCode, data: <whole body> }` |

`error` is the body's `message` (a ValidationPipe list is joined), then
`error`. Nest puts only "Forbidden" or "Bad Request" in `error`.

Two errors are thrown:
- **`MethodInvokeError`** (invoke, dry run) carries `statusCode`: 403 is
  "not allowed", 422 is "refused". A 422 also carries:
  - `refusals`: Submit's per-fact `lh / rel / rh: reason` lines;
  - `duplicates`: `{ description, factUid }` from "Not written: … already
    exists (fact N)".
- **`PortalRequestError`** (`statusCode`, `body`) comes from every other
  data-answering call.

`PortalAPIClient.invokeMethod` answers the bare `MethodInvokeResult`
(`createdFacts`, `entities`, `returnMap`, …). It never answers a refusal,
only throws one (#195): `MethodInvokeError`, or
`MethodRuntimeUnavailableError` when Portal has no method runtime (404). A
custom adapter must throw the same way. In tests, refuse an invoke by
configuring the mock with an `Error`, which it throws:

```typescript
const portal = createTestPortalClient({
  invokeMethodResults: { connect: new MethodInvokeError('Refused', 'connect', flangeUid, 422) },
});
```

The token refresh-and-retry keys on status 401 only. It refreshes on a
thrown 401, and on a resolved `{ success: false, statusCode: 401 }` from the
calls that answer their failures (`queryExecute`, `relate`, …).

### Scripts: Several Method Calls, All or Nothing

When one user action needs several invokes, dry-run them as a script, then
commit it with the dry run's `key`:

```typescript
const steps = [
  { let: 'task', target: TASK_KIND, method: 'create', args: { name: 'Fix pump', kindUid: TASK_KIND } },
  { target: '$task', method: 'relateTo', args: { relationUid: '4767', targetUid: pumpUid } },
];
const run = await sdk.methods.dryRunScript(steps);       // nothing written
if (run.ok && run.key) {
  const commit = await sdk.methods.commitScript(steps, run.key);
  // commit.outcome: 'committed' | 'refused' (with reason) | 'uncertain'
}
```

`$name` is an earlier step's first return value, and `$name.key` a named
one. A failing step is data (`ok: false`, `failedStep`), not an error.
**Never retry an `uncertain` commit blindly**: it may have been written, and
a retry makes every new thing twice. The same goes for
`sdk.modelling.submit`.

### Recording a Piece of Information

A piece of information (a note, a report, a requirement) is a **value** of
an information kind, not an individual: `info > 1726 > kind`, with its text
as that fact's definition (systema-relica#1121). What it is about is written
subject first, `subject > 5046 > info` by default (any relation in the 1273
cone), and what presents it carrier first, `carrier > 4996 > info`. The old
way, `create` on note 490217 then `describes`, is refused since
systema-relica#1338.

```typescript
const { informationUid } = await sdk.information.record({
  name: 'Kitchen leak note',
  kindUid: NOTE,                       // any kind of information
  text: 'Dripping under the sink since Tuesday.',
  about: [faucetUid],                  // or { subjectUid, relationUid }
  carriers: [whiteboardUid],
});

await sdk.information.describe(informationUid, sinkUid);       // { factUids }
const piece = await sdk.information.getPiece(informationUid);  // name, text, kinds, subjects, carriers
const notes = await sdk.information.getAbout(faucetUid);       // [{ uid, name, relationUid, relation }]
```

- `record` is one script (dry run, then commit with its key), so the piece,
  its subjects and its carriers are written all or nothing. Domain ops
  that write through a script use `DomainOperations.runScript`, as
  `physicalObjectOps.createWithNewKind` does too.
  - Nothing written throws `ScriptRefusedError`: `reason` is `dry-run` (see
    `failedStep.message`), or a commit refusal such as `changed`.
  - A maybe-written commit throws `ScriptUncertainError`. `record` always
    makes a new piece of information, so **never retry it blindly**.
- `describe` (the piece's `describes`) and `presentOn` write nothing when
  the fact exists and answer `factUids: []`. `describe` with another
  `relationUid` uses `relateTo` on the subject, which refuses an existing
  fact.
- One kind per piece: `relateTo` refuses 1726, so a second kind can't be
  added.
- `getPiece` reads `get(uid)`, which answers this model for a piece of
  information (systema-relica#1360).
- `getAbout` is one GEL query whose last statement is its result:
  `?1.info > 1726 > ?2` then `subject > 1273 > ?1.info`. The 1726 statement
  drops "is depicted in" files, which sit under 5046 but are individuals.

### Kinds Under a Supertype, and the Kinds That Can Play a Role

Every category's `createKind` takes an optional `supertypeUid` (#202). The
new kind goes under it, or directly under the category's top kind without
it. `createKind` is always invoked on the top kind; a supertype that isn't a
kind of the category is refused by the SDK before anything is written,
because the platform method writes it anyway (systema-relica#1362).

```typescript
const office = await sdk.physicalObjectOps.createKind({ name: 'office', supertypeUid: AREA });

// A new kind and an individual of it, all or nothing (one script)
const { kindUid, uid } = await sdk.physicalObjectOps.createWithNewKind({
  name: 'my office',
  kind: { name: 'office', supertypeUid: AREA },
});
```

`createWithNewKind` throws `ScriptRefusedError` / `ScriptUncertainError`
like `information.record`; never retry an uncertain one blindly.

When someone names a role as a thing's kind ("a place called my office"),
`create` refuses it. Offer the kinds that can play the role instead:

```typescript
const players = await sdk.roles.getPossiblePlayers(PLACE, { includeSupertypeRoles: true });
// [{ uid: '700073', name: 'geographical area', category: 'physicalObject', roleUid: '551215' },
//  { uid: '160177', name: 'material', category: 'physicalObject', roleUid: '5137' }]
```

- Without options it answers the platform's `getPossiblePlayers` on the
  role, deduplicated: the players of the role and of its subtype roles.
- `includeSupertypeRoles` adds the players granted **exactly** to each
  role above it, nearest first, up to role 160170: Gellish 2020's grant is
  5343 "can by definition possibly play a role as a" (2012's 4714 is only
  its ancestor), which Relica writes player first and the library role
  first ("is by definition a role of a"), so both `? > 5343 > =ancestor`
  and `=ancestor > 5343 > ?` are read, and `playerOfGrant` tells the player
  by the fact's phrase.
  Calling the platform method on an ancestor would answer the whole subtree
  (87 players for individual relator).
- Kinds above every category are left out: `getEntity` can't type
  individual object (no entity) or anything (422), and the platform method
  leaves them out too.
- In GEL, `? > 5343 > R` cones on the right-hand object as well as the
  relation; `=R` makes the object exact, `=5343` only the relation.

### Goals: a Wanted State and Its Intention

A goal is a state that nothing is in (no 5448), made by `createState` on
state 790123 (systema-relica#1363, experimental). Its intention aspect
(790700) is qualified active, fulfilled or abandoned, and the things it is
about are written `subject > intended being in state > goal`
(systema-relica#1016). `sdk.goals` wraps it (#204):

```typescript
const { goalUid, subjectLinked, subjectError } = await sdk.goals.set({
  name: 'Be debt-free',
  newStateKind: { name: 'debt-free' },    // or stateKindUid
  subjectUid: personUid,
});

await sdk.goals.fulfill(goalUid);          // { goalUid, status: 'fulfilled', changed: true }
await sdk.goals.fulfill(goalUid);          // changed: false, nothing written
const goal = await sdk.goals.getGoal(goalUid);              // status, subjects, intentionUid
const goals = await sdk.goals.getGoalsAbout(personUid, { status: 'active' });
```

- `set` is one script; never retry an uncertain one blindly. A subject
  Submit refuses drops only the subject: the script runs again without it
  (`subjectLinked: false`, `subjectError`). Anything else refused throws.
- `fulfill` / `abandon` / `reactivate` invoke `requalify` on the intention,
  which skips an invalid value without a word, so they throw when it wrote
  nothing.
- `get(goalUid)` answers neither the status nor the subjects; use `getGoal`.
- **The intention's values and the relation are dev allocations** (active
  1000006809, intended being in state 1000006900 on the local database), not
  dictionary UIDs. The SDK finds them by name, once per SDK instance, as the
  platform's own content checks do. Don't hardcode them. The platform's
  stored methods use the relation's UID from their own database.

### Search and Collections

- `sdk.search(query, opts)` → `GET /generalSearch/hybrid`.
  - The text parameter is `query`.
  - Restrict with `filter: { type: 'constraint' | 'individuals-of', uid }`.
    There's no `kindUID` parameter, and Portal ignores unknown ones silently.
- `sdk.collections.list()` marks each collection `isOwned`, `isDefault`,
  `isPublic` and `writable`.
  - A method's `collectionUid` must be the default or an owned collection.
  - `create`, `empty` and `drop` manage the caller's own collections.
  - `empty` and `drop` answer 409 while other collections use what's
    defined there, unless `confirmReferences`.

### Facts by Relation Kind

To ask which facts use a relation kind, and how many there are, run an
open-ended GEL query: both ends are `?` (#189). There is no SDK method for
this; the query is the method.

```typescript
const res = await sdk.portal.queryExecute(userToken, '? > 4767 > ?', { page: 1, pageSize: 25 });
if (!res.success) throw new Error(res.error); // a refused query, not an empty list
res.data?.facts;      // this page's facts
res.data?.totalCount; // 287: every page
```

- `? > REL > ?` includes facts on REL's subtypes. 4767's facts all sit on
  subtypes such as 5644.
- `? > =REL > ?` matches REL exactly. `=4767` answers 0.
- Always pass `pageSize`, because `queryExecute` defaults it to 5000. `page`
  starts at 1.
- The results come from the caller's visible collections only.

Portal's `GET /fact/relation-instances` (systema-relica#948) answers the
same thing, and the SDK doesn't wrap it.

### Retrieving Units of Measure

The SDK provides a method to retrieve all units of measure (UOMs) from the database. UOMs are qualifications of Scale in Gellish methodology - they characterize measurement scales (distinct from specialization/subtyping).

**Backend SDK Example:**
```typescript
import { RelicaBackendSDK, UnitOfMeasure } from '@corpus-relica/sdk-backend';

// Get all UOMs (first call fetches from Portal)
const uoms: UnitOfMeasure[] = await sdk.getUOMs();
// Returns ~1400 UOMs like:
// [{ uid: '920245', name: 'cm', description: 'centimeter' }, ...]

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
  uid: Uid;       // Unique identifier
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
./scripts/bump-version.sh 1.3.0-dev.2
yarn publish:local

# In consuming project, update to new dev version
npm install @corpus-relica/sdk-backend@1.3.0-dev.2 --@corpus-relica:registry=http://localhost:4873
npm install @corpus-relica/sdk-frontend@1.3.0-dev.2 --@corpus-relica:registry=http://localhost:4873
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
async getEntity(@Param('uid') uid: Uid, @Req() req: AuthenticatedRequest) {
  const scoped = this.sdk.withToken(req.user.portalToken);
  return scoped.get(uid);
}

// Domain operations also work through the scoped instance
@Get('entities/:uid/connections')
async getConnections(@Param('uid') uid: Uid, @Req() req: AuthenticatedRequest) {
  const scoped = this.sdk.withToken(req.user.portalToken);
  return scoped.physicalObjectOps.getConnections(uid);
}
```

**Important:** `setUserToken()` has been removed. `withToken()` is now the only
supported auth pattern for backend request scoping. See #103.

#### Target Collection for Method Writes

`PortalAPIClient.invokeMethod` takes a trailing `MethodInvokeOptions`. Its
`collectionUid` goes in the `/method/invoke` request **body**. Portal ignores a
`collectionUid` inside `params`. The created facts land there, including those
written by nested method calls. Omit it and Portal falls back to the caller's
default collection.

```typescript
await portal.invokeMethod(token, cityUid, 'recordWeather', params, undefined, {
  collectionUid: weatherCollectionUid,
});
```

The target must be the caller's default collection or one they **own**.
Visible or public isn't enough, and anything else is a 403 (#183). Domain
operations pass the JWT default collection this way automatically.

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
