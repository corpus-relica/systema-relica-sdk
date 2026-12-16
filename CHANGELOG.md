# Changelog

All notable changes to the Systema Relica SDK packages.

## Unreleased

### Documentation

- `docs/SEMANTIC_API.md` describes the backend SDK as it is: each area
  (physical objects, aspects, states, occurrences, information, goals …),
  what it means in Relica's model, and a table of every method, generated
  from the code. The earlier version described a planned API, much of which
  doesn't exist; the methods it promised are collected in
  systema-relica-public#69.
- The README explains how the three packages fit together. The 2025 design
  and migration documents are gone.
- `sdk.auth`'s four methods have doc comments, and the examples in
  `physicalObjectOps`' doc comments call `sdk.physicalObjectOps`, not
  `sdk.physicalObjects`, which doesn't exist.

## 7.1.0 — 2026-12-16

### Install from npmjs

The packages are now on npmjs, public, and install with a plain
`npm install @corpus-relica/sdk-backend` (or `sdk-frontend`), with no
access token or registry setting. If you installed an earlier version from
GitHub Packages, remove the `@corpus-relica:registry=…` line from your
`.npmrc`; `npm config get @corpus-relica:registry` should then answer
`undefined`.

The published packages hold the built code only, with a README each. The
frontend package no longer lists `react` as an optional peer dependency; it
never used it.

### PortalClient uses the token it was created with

`new PortalClient({ baseUrl, apiToken })` now sends `apiToken` with any
call that isn't given a token of its own, so a script can do:

```typescript
const client = new PortalClient({ baseUrl, apiToken: 'srt_…' });
const { hits } = await client.search(undefined, 'pump');
```

A token passed to a call still takes precedence. A client created without
`apiToken` behaves as before: a call without a token throws
`AuthenticationError` and sends nothing. In a server acting for several
people, don't give a shared client the server's own token: create it
without one, or create one client per person. `RelicaBackendSDK` is
unchanged and still refuses any call without a person's token;
`validateToken` checks only the token passed to it.

### Documentation

- A new README: setting up Relica, installing, a first search, a server
  for signed-in people, and the browser package.
- `examples/hello-world`: search and read a model with `PortalClient`.
- `docs/APP_BACKEND.md`: what your backend provides for
  `@corpus-relica/sdk-frontend`.

## 7.0.0 — 2026-12-11

### Changed: UIDs are text (systema-relica-public#36)

The platform holds every UID as text since systema-relica-public#26–#35,
and Portal refuses a JSON number where a UID is wanted (#32). All three
packages follow it, so this release works only against a text-UID platform
(the Gellish 2020 install), and 6.x works only against the older one.

A UID is digits as text (`"730044"`) or, for a number, `#` and its written
value (`"#34E-1"` is 3.4, `"#340E-2"` is 3.40, a different number; MDR-003).

**Protocol**

- `Uid` (`type Uid = string`) is the type of every UID field and parameter.
  `isUid`, `isDigitUid`, `isNumberUid`, `isTempUid` ("1"–"99"),
  `compareUids`, `requireUid` and `pathUid` (for a UID in a URL path or
  query) come with it, checked against the platform's own edge cases.
- Every relation and kind constant is text: `IS_CLASSIFIED_AS` is
  `'1225'`, `QuintessentialTypes.PHYSICAL_OBJECT` is `'730044'`.
- `numberUidOf(text)`, `numberKindOf(text)` and `numberTextFor(value, kind)`
  give a number's UID and kind from how it is written, as the platform
  does.
- `CAN_PLAY_A_ROLE_AS_A` (5343) is Gellish 2020's role grant.
  `CAN_HAVE_A_ROLE_AS_A` (4714) is deprecated: on the 2020 library it is
  only 5343's ancestor and nothing writes it.
- `FactUidResult.factUid` and `CreatedAspectResult.factUid` are `Uid | null`:
  null when a method answered no fact (it was 0).
- `RelationTypes.IS_A_SYNONYM_OF` is 1981 "is a synonym of"; it was 1983,
  which is "is a code for".

**Backend**

- Every UID in a request URL is encoded, so a `#` UID isn't cut off at the
  fragment.
- Session scope: the token's `defaultCollectionId` and `visibleCollections`
  must be UID text; a number claim (from an older Portal) is refused.
- `createAspect` gives a number its `#` UID and kind from its text, never
  looks it up by name, and classifies it only when nobody has classified it
  yet. Text written another way (`"+3"`, `".5"`, `"1,000"`, `"1e6"`) is
  refused with how to write it. A JS number with a `scalarKind` is written
  with that kind's decimals (10 as 928234 is `"10.00"`), and refused when
  that would lose digits or the kind doesn't fit (`scalarKind` must be the
  number's kind). A value that is no number, such as a displacement
  `"30,0,20"`, is still written as a value named by its text.
- `roles.getPossiblePlayers(…, { includeSupertypeRoles })` reads 5343
  grants both ways round (Relica writes them player first, the library role
  first) and tells the player by the fact's phrase (`playerOfGrant`).
- `information.record` refuses a `kindUid` that isn't a UID.
- Pull specs, push `_uid` and temp UIDs are sent as text.

**Frontend**

- Collection claims and login answers are read as UID text;
  `setDefaultCollectionId` takes a UID.
- An optimistic update's placeholder is negative text (`"-1"`), which no
  UID can be; it never leaves the client.

### Fixed

- `deleteEntities` posts to Portal's `/entities/delete`. It posted to
  `/concept/entities/delete`, which Portal doesn't have, so every delete
  answered 404.
- `closePeriod`'s docs: a period that already ends is refused (the call
  throws, "… already ends at <time>. reanchorEnd moves an end."), as the
  platform has done since #1349; they said it was left as it was.

### Migrating

A consumer such as Sightcone moves in one step with the platform:

- Type every UID as `Uid` from `@corpus-relica/sdk-protocol` (`uid: number`
  becomes `uid: Uid`), and pass UIDs as text: `sdk.get('730044')`.
- Never `Number()` a UID, compare UIDs with `<` or `-`, or sort them as
  numbers: use `===`, `compareUids` and `pathUid`. A `Map` or `Set` keyed
  by number misses text keys with no error.
- "No UID" is `null` or `undefined`, never `0`.
- A number's UID is its written value: pass the number as text written the
  way you mean it (`"3.40"`, not `3.4`), or a JS number with the
  `scalarKind` whose decimals you mean.
- Tokens from a 6.x-era Portal (number collection claims) are refused: sign
  in again against the text-UID Portal.

## 6.3.0 — 2026-10-16

### Added (#204)

**`sdk.goals`**: a goal is a wanted state. It's a state that nothing is in,
with an intention aspect (790700) whose value is its status, and optionally
the things it is about (`subject > intended being in state > goal`).

- **`set({ name, description?, stateKindUid | newStateKind, subjectUid? })`**
  answers `{ goalUid, stateKindUid, intentionUid, subjectLinked }`. It is one
  script, all or nothing: `createKind` on state (with `newStateKind`, under
  its `supertypeUid` or state 790123), `createState` (systema-relica#1363),
  `addQualifiedAspect` (intention, active) and `setIntendedSubject`. It
  throws `ScriptRefusedError` or `ScriptUncertainError` like
  `information.record`. A subject Submit refuses (e.g. one that can't be
  "adopter of state") doesn't refuse the goal: the goal is made without it,
  with `subjectLinked: false` and `subjectError`.
- **`fulfill`, `abandon` and `reactivate`** requalify the goal's intention
  from any status and answer `{ goalUid, status, changed }`. A goal that
  already has the status is left as it is (`changed: false`). They throw
  when `requalify` wrote nothing, which it otherwise does without a word.
- **`getGoal(uid)`** answers name, description, state kind, intention,
  status and subjects. **`getGoalsAbout(subjectUid, { status? })`** answers
  the goals about a thing with their statuses.

The intention's values (active, fulfilled, abandoned) and the relation
"intended being in state" are dev allocations, not dictionary UIDs. The SDK
finds them by name, once per SDK instance, and throws if they're missing.

**Protocol:** `INTENTION` (790700), `GoalStatus`, `SetGoalInput`,
`SetGoalResult`, `Goal`, `GoalRef`, `GoalSummary`, `GetGoalsAboutOptions`
and `GoalStatusChange`.

## 6.2.0 — 2026-10-16

### Added (#202)

**`sdk.roles.getPossiblePlayers(roleUid, { includeSupertypeRoles? })`**
answers the kinds that can play a role (`kind > 4714 > role`), each once, as
`{ uid, name, category, roleUid }`.
- By default: the platform's players of the role and its subtype roles.
- `includeSupertypeRoles` then adds the players declared on each role above
  it, nearest first, up to role 160170, but not the other subtypes of those
  roles. Place answers geographical area, then material through reference
  location. Kinds above every category (individual object, anything) are
  left out, as the platform method leaves them out.

**`createKind({ name, supertypeUid?, description? })`** on all six category
operations (`physicalObjectOps`, `aspects`, `occurrences`, `states`, `roles`,
`relations`) puts the new kind under `supertypeUid`. Without it the kind goes
directly under the category's top kind, as before. A supertype that isn't a
kind of the category is refused before anything is written; the platform
method doesn't check yet (systema-relica#1362).

**`physicalObjectOps.createWithNewKind({ name, description?, kind })`** makes
a new kind and an individual of it as one script, all or nothing, and
answers `{ kindUid, uid }`. It throws `ScriptRefusedError` or
`ScriptUncertainError` like `information.record`.

**Protocol:** `CreateKindInput`, `CreateWithNewKindInput`,
`CreateWithNewKindResult`, `RolePlayer`, `GetPossiblePlayersOptions` and
`CAN_HAVE_A_ROLE_AS_A` (4714).

## 6.1.0 — 2026-10-16

### Added (#200)

**`sdk.information` records and reads pieces of information.** A piece of
information (a note, a report) is a value of an information kind, `info >
1726 > kind` with its text as the definition, not an individual
(systema-relica#1121). The old way, `create` on note then `describes`, is
refused since systema-relica#1338.
- `record({ name, kindUid, text?, about?, carriers? })` answers
  `{ informationUid }`. It writes the piece, `subject > 5046 > info` per
  subject (or the subject's own relation from the 1273 cone) and `carrier >
  4996 > info` per carrier, all or nothing: one script, dry run then commit.
  It always makes a new one.
- `describe(infoUid, subjectUid, { relationUid? })` and
  `presentOn(infoUid, carrierUid)` add to an existing piece. Each answers
  `{ factUids }`, `[]` when the fact existed.
- `getPiece(uid)` answers `{ uid, name, text, kinds, subjects, carriers }`,
  flattened from `get(uid)` (systema-relica#1360).
- `getAbout(subjectUid, { page?, pageSize? })` answers the pieces of
  information about a thing, each with its relation. Files "depicted in"
  aren't included.

**`ScriptRefusedError` and `ScriptUncertainError`** (protocol): what an
operation that writes through a script throws when nothing was written
(`reason`, `failedStep`, `validation`), or when it may have been. Never
retry an uncertain write blindly.

**Relation constants** `IS_QUALIFICATION_OF` (1726), `INFORMATION_ABOUT`
(1273), `IS_DESCRIBED_IN` (5046) and `IS_PRESENTER_OF` (4996).

**The mock Portal adapter** takes `dryRunScriptResult`, `commitScriptResult`
(an `Error` is thrown) and `queryExecuteResults` (by the exact query).

## 6.0.0 — 2026-10-15

### Breaking (#195)

**`PortalAPIClient.invokeMethod` answers the method's result, and a refusal
is only ever thrown.** It was typed `{ success: boolean; data?; error? }`,
but the SDK's own `PortalClient` never answered `success: false`: it threw
`MethodInvokeError` (with `statusCode`) or `MethodRuntimeUnavailableError`.
The type now says so: `invokeMethod(...): Promise<MethodInvokeResult>`.
- Code calling `invokeMethod` reads the result directly:
  `response.data?.createdFacts` becomes `result.createdFacts`. Drop any
  `!response.success` check after an invoke; it never ran. Catch
  `MethodInvokeError` instead.
- A custom adapter implementing `PortalAPIClient` returns the bare
  `MethodInvokeResult`, and throws `MethodInvokeError` with Portal's status
  for a refusal instead of resolving `success: false`.
- `returnedUidOf` takes a `MethodInvokeResult`, no longer `undefined`.

**The mock Portal adapter refuses by throwing.** `invokeMethodResult` and
`invokeMethodResults` take a `MethodInvokeResult` (no wrapper), or an
`Error`, which the mock throws. They no longer accept `{ success, data }`.
The test token-refresh cases use a thrown 401, plus a resolved 401 from
`queryExecute`, which really answers its failures.

## 5.0.0 — 2026-10-15

### Breaking (#193)

**Commands are typed at both ends.** Protocol has a `CommandArgs` map
(what each command takes) and a `CommandResultData` map (what it answers),
one entry per `EntityCommandType`.
- `EntityCommand<T>` carries `args: CommandArgs[T]`. A bare `EntityCommand`
  is the union of every command, so an object literal with a wrong or
  unknown arg no longer compiles.
- `CommandResult<T>` has `data?: CommandResultData[T]`. A bare
  `CommandResult`'s `data` is the union of every answer, **not `any`**:
  narrow it, or type the command, before reading a field.
- `EntityProducer.execute<T>` answers `CommandResult<T>`, and the
  frontend's `executeCommand<T>` answers `CommandResultData[T]`.

**Every command answers by one rule:** a create answers its UID, named; a
relate the facts it wrote; a remove `{ removed }`; anything else no data.
Changed answers:

| Command | Was | Now |
|---|---|---|
| CREATE_OCCURRENCE | a bare UID | `{ occurrenceUid }` |
| ADD_PARTICIPANT | a bare fact UID, `0` for none | `{ factUids }` |
| CONNECT, ADD_ASPECT_TO_ENTITY, SUCCEED_STATE | `{ success: true }` | `{ factUid }` |
| UNLOCATE, REMOVE_FROM_LOCATION, REMOVE_PARTICIPANT, REMOVE_INVOLVEMENT | `{ success: true }` | `{ removed }` |

**The aliases `SET_PERIOD` and `SET_POINT_IN_TIME` are gone**, with their
arg names `startMs` and `timeMs`. Send `SET_OCCURRENCE_PERIOD`
`{ beginMs, endMs }` and `SET_OCCURRENCE_POINT` `{ atMs }`. The frontend's
`setPeriod` and `setPointInTime` send those.

**Domain operations answer what they did:**
- `occurrences.addParticipant` answers `{ factUids }` (was a fact UID, `0`
  for none).
- `occurrences.removeInvolvement`, `occurrences.removeParticipant`,
  `physicalObjectOps.removeFromLocation` and `physicalObjectOps.unlocate`
  answer `{ removed }` (were `void`), from the platform's `removed`
  (systema-relica#1343). `removeFromLocation` now invalidates both ends'
  caches.
- `physicalObjectOps.connect` answers `{ factUid }` (was `void`).

**The frontend's `addParticipant(participantUid)`** no longer takes a
`roleUid`: the backend never read it.

### Changed

- The backend dispatches commands through one handler per command
  (`commandHandlers`), replacing the untyped two-stage
  `translateCommand` / `executePortalOperation`.

## 4.0.1 — 2026-10-15

### Fixed (#190)

**A refused command now fails in the browser.** The host's
`POST /entities/commands` answers the backend's `CommandResult`, so a
refusal (403 not allowed, 422 rejected) arrives as a 2xx
`{ success: false, error }`. The frontend `executeCommand` took that for
success, so behaviors such as `removePart`, `takeOut`, `disconnect` and
`removeAspect` resolved and kept their optimistic state. It now throws
`error`, rolls back and rethrows, as for a non-2xx. A non-2xx's thrown
message is also the body's `error` when there is one.

A remove that matched nothing is still a success (`removed: []`).

**`executeCommand` answers `data`.** On success it returned the whole
`{ success, data, correlationId }`, so `createState` and `enterState` read
`stateUid` from the wrong level and answered `undefined`. It now returns
`data`, as its JSDoc said. A body that isn't a `CommandResult` is returned
as is.

## 4.0.0 — 2026-10-14

### Breaking (#184)

The SDK caught up with systema-relica's method sides (#1304), remounts
(#1271, #1302), remove methods that take the other thing (#1305, #1315)
and remove answers (#1319). Thirteen operations had broken against
current systema-relica.

**Removes take the other thing and answer `{ removed: ResolvedFact[] }`.**
`removed` is `[]` when nothing matched.

| 3.x | 4.0.0 |
|---|---|
| `physicalObjectOps.disconnect(factUid)` | `disconnect(aUid, bUid)`, from either end |
| `physicalObjectOps.removePart(factUid)` | `removePart(wholeUid, partUid)` |
| `physicalObjectOps.takeOut(factUid)` | `takeOut(containerUid, itemUid)` |
| `physicalObjectOps.removeAspect(factUid, aspectUid)` | `removeAspect(objectUid, aspectUid)` |
| `states.removeAspect(factUid, aspectUid)` | `states.removeAspect(stateUid, aspectUid)` |
| `states.unrelateCause(factUid)` | `states.unrelateCause(effectUid, causeUid)` |

**Connections go through connection assemblies (340022).**
- `connect(assemblyUid, targetUid)`: the platform refuses `connect` on a
  non-assembly.
- `getConnections(uid)` answers the assemblies on a thing. Its
  `direction` and `depth` options are gone.
- New `getConnected(assemblyUid)` answers what an assembly joins.
- `areConnected` and `getMutualConnections` are removed.

**Moved:**
- `states.getEffects` → `occurrences.getEffects`.
- `physicalObjectOps.addInvolvement` / `removeInvolvement` are removed;
  use `occurrences.addInvolvement` / `removeInvolvement`.

**Dropped params the methods never took:**
- `timeUnit` on `enterStateAt`, `setOccurrencePeriod`/`Point`/`Begin`/`End`,
  and the frontend `setBegin`/`setEnd`/`enterState`.
- `scalarKind` and `name` on `addAspect`.

**Fact-UID plumbing retired (#151):**
- method-runtime reads no longer carry a stitched `_factUid`;
- `ResolvedEntity._queryFactUid` is gone;
- `isLocatedIn` answers `{ located }` only.

**Commands and frontend:**
- `DISCONNECT` takes `{ targetUid }`.
- `REMOVE_PART` takes `{ partUid }` and is sent to the whole.
- `TAKE_OUT` takes `{ itemUid, containerUid }`.
- `REMOVE_ASPECT` / `STATE_REMOVE_ASPECT` take `{ aspectUid }`.
- Frontend `disconnect(targetUid)`, `removePart(partUid)`,
  `takeOut(itemUid)`, `removeFrom(containerUid)` and
  `removeAspect(aspectUid)` take UIDs, not fact UIDs.

### Breaking (#185)

The SDK caught up with what systema-relica gained in stage D (#956).

**Portal's envelope is read in `makeRequest`.**
- An enveloped payload is at `res.data`, not `res.data.data`. This holds for
  every `PortalClient` call and for `proxyRequest`.
- A 2xx `{ success: false, … }` is now `success: false`. Before, it was a
  success, and a failed read looked like an empty one. The whole failure
  body rides in `data`.
- `submitBatch` throws on such a refusal, e.g. a duplicate fact.

**Errors.**
- A failure's reason comes from `message`, joined when it's a list, not
  from `error`. On a 403 or 400, `error` is only "Forbidden" or "Bad Request".
- `MethodInvokeError` gains `statusCode`. On a 422 it also gains:
  - `refusals`: Submit's per-fact reasons;
  - `duplicates`: facts that already exist, with their UIDs;
  - `refusalsNotShown`.
- New `PortalRequestError` (`statusCode`, `body`). `submitBatch` throws it,
  and so do the new calls below.
- The token refresh-and-retry now keys on status 401. A 403, or a 422 whose
  reason mentions "token", no longer triggers a refresh.

**`unrelateEntities`.** When several facts share the triple, Portal deletes
none of them (systema-relica#810). `unrelateEntities` then throws a
`PortalRequestError` whose `body.matches` lists them. Delete the one you mean
with `deleteFact(factUid)`. Unrelating a triple that no fact has is still a
no-op.

**`PortalAPIClient` gains 13 methods.**
- The methods: `deleteFact`, `listMethods`, `dryRun`, `dryRunScript`,
  `commitScript`, `search`, `listCollections`, `createCollection`,
  `collectionReferences`, `emptyCollection`, `dropCollection`,
  `previewModel` and `submitModel`.
- A custom adapter that implements the interface (e.g. Sightcone's
  `PortalAdapter`) must add them, each delegating to the `PortalClient`
  method of the same name.

**`PortalClient.previewModel(userToken, model)`.** The token now comes first,
and the call sends `{ model }`. It answered 400 on every call before.

**Commands removed: no translator handled them.**
- `CLASSIFY`, `GET_CLASSIFICATIONS`, `GET_LOCATION`, `GET_PARTS`,
  `SET_MATERIAL`, `GET_PARTICIPANTS`, `GET_TEMPORAL`, `QUALIFY`,
  `GET_QUALIFICATIONS`, `RELATE`, `UNRELATE`, `QUERY_RELATED`.
- The frontend `entity.classify(kindUid)` is removed too. The platform has
  no method that adds a classification; use
  `sdk.definitions.reclassify(uid, fromKindUid, newKindUid)`.

### Added (#185)

**Method runtime (`sdk.methods`):**
- `listMethods(uid, { forIndividuals? })`.
- `dryRun(entityUid, method, params, { collectionUid? })`.
- `dryRunScript(steps, { collectionUid? })` and `commitScript(steps, key)`:
  several method calls run as one all-or-nothing write. A failing step and
  every commit outcome (`committed`, `refused`, `uncertain`) come back as
  data. The script calls get a 150 s timeout. A commit whose answer never
  arrives answers `uncertain`.

**Search:** `sdk.search(query, { filter, valuesOf, collectionUid, limit,
vectors })`, Portal's hybrid search by name and meaning.

**Collections (`sdk.collections`):** `list()` (marked `isOwned`, `isDefault`,
`isPublic`, `writable`), `listWritableByMethods()`, `create`, `references`,
`empty` and `drop` (each with `{ confirmReferences? }`).

**Definitions (`sdk.definitions`):**
- `rename`, `addAlias`, `reclassify`, `changeSupertype`, `getSubtypes`.
- The `setName` command now renames through the method runtime.

**Facts:** `sdk.facts.relateTo(uid, relationUid, targetUid)` and
`sdk.deleteFact(factUid)`.

**Occurrences:**
- `occursBefore` / `occursAfter`;
- `causeBeginOf` / `causeEndOf`;
- `isTriggeringOf` / `isTriggeredBy` (on creation or termination, 1341);
- `setDate`, `findOrCreateDate`, `openPeriod`, `closePeriod`.

**States and physical objects:**
- `states.reanchorBegin` / `reanchorEnd` / `reanchorPoint` answer
  `pointUid`, which is undefined when the platform skipped the reanchor.
- `states.getDeadline`.
- `physicalObjectOps.getCurrentStates`.

**Modelling (`sdk.modelling`):** `preview(model)` and
`submit(model, previewKey?)`, which answers `written`, `refused` or
`uncertain`.

**Protocol:** types for dry runs, scripts, the method list, search,
collections and modelling payloads.

### Fixed (#185)

- **Cache invalidation never evicted a scoped SDK's entries.** Since scoped
  cache keys arrived, a read after a write on a `withToken` SDK came back
  stale. Keys end in the UID, and the invalidate pattern required a trailing
  colon.
- **`getSuccessorOccurrences` / `getPredecessorOccurrences` JSDoc** now
  matches the platform's fixed reading (systema-relica#1333).

### Not wrapped

`getSupertypes` answers the kind itself once per subtype
(systema-relica#1334), so it isn't wrapped yet.

### Added (#184)

- `occurrences.removeCauseBeginOf` / `removeCauseEndOf(occurrenceUid,
  stateUid)`.
- `physicalObjectOps.create` passes `description` through.
- `RemoveResult` (protocol, re-exported by sdk-backend).

### Changed (#184)

- `getKind` / `getPhysicalObject` / `getOccurrence` check the category
  from the `getEntity` envelope's `quintType`, not the model's
  `_taxonomy` (#157).
- Domain removes invalidate both ends' caches instead of clearing the
  whole cache.

### Known platform issues (not SDK)

- `physical-object-location`: Submit refuses `locate`. Relation 5138's
  base name puts the located thing first while its inherited role 1 is
  "reference location" (systema-relica#1325).
- `state-lifecycle`: `exitState` with `atMs` only writes nothing on a state
  that has no begin time. `setOccurrenceEnd` skips when there is no period to
  close (systema-relica#1323).


## 3.10.0 — 2026-07-08

### Added (#179)

`information` (970002) as a first-class search domain, completing the
corpus-relica/systema-relica#866 promotion on the search side (SDK-scoped
recreation of systema-relica#887). Until now information entities
(documents, notes, datasets) were only findable through the **aspects**
bucket (970002 ⊂ 790229), so search consumers stamped them `aspect` at
the source.

Protocol:

- `QuintessentialTypes.INFORMATION = 970002` — the previously missing
  root constant (all six other roots were already present).

Backend SDK — new `sdk.information` domain namespace:

- `sdk.information.getKinds()` — all subtypes of INFORMATION
  (`portal.subtypes`).
- `sdk.information.searchKinds(term, options?)` — cone-scoped kind
  search via the standard GEL specialization query, same shape as
  roles/states/aspects.
- `sdk.information.searchIndividuals(term)` — **new capability with no
  precedent on other domains**: wraps
  `portal.classified(970002, recursive)` with a case-insensitive
  substring filter on `lh_object_name` client-side (the classified
  endpoint has no server-side text filter). Mirrors the pattern
  sightcone's entity-resolution inlines today, so adoption
  (corpus-relica/sightcone#433) is a drop-in that deletes code.
- `sdk.information.createKind({ name, description? })` — parity with
  the other quintessential domains.

### Notes (#179)

- No backend (systema-relica) changes required: both underlying
  endpoints are already root-generic (the GEL descendant CTE
  cone-expands any concrete UID; `getClassified` unions
  `[uid, ...allDescendantsOf(uid)]`).
- The information cone overlaps the aspect cone by construction —
  aspect searches legitimately return the same UIDs. Consumers dedupe
  by UID most-specific-first with `information` ordered before
  `aspect` (occurrence ⊂ state ⊂ relation precedent).
- All three packages bumped to 3.10.0 in lockstep per the versioning
  invariant; backend and frontend re-pinned to protocol ^3.10.0.
  `frontend` carries no code change.
- Downstream: sightcone#433 adopts the domain and deletes both halves
  of the interim `get_entity_category` double-check workaround
  (sightcone#427 individuals, sightcone#432 kinds).
  systema-relica#887 closes when this lands.

## 3.9.0 — 2026-06-13

### Added (#177)

SDK-side mirror of the opt-in `_cone` pull-spec flag added to the Archivist
resolver in corpus-relica/systema-relica#823 (Linear RLC-498).

Protocol:

- `SpecRelation._cone?: boolean` — when `true`, a `_via` clause matches the
  relation's full **subtype cone** (parent + transitive descendants, resolved
  from Archivist's Redis cone cache, the same source as
  `getRelatedSubtypesCone`) instead of the exact relation UID. Omitted/`false`
  preserves the default exact-match behavior. Matched output retains the leaf
  `rel_type_uid` / `rel_type_name`, so consumers can still distinguish subtypes
  (e.g. cook vs. server).

The flag is **additive and opt-in** — the existing `[key: string]: any` index
signature on `SpecRelation` already tolerated it at runtime; this release makes
it an explicit, documented field with type help for consumers (sightcone,
knowledge-integrator, relica-mcp, future apps). No backend logic change: the
backend `pull(uid, spec)` already passes specs through to the resolver
opaquely, and the resolver (#823) does the matching.

### Notes (#177)

- All three packages bumped to 3.9.0 in lockstep per the versioning invariant,
  though only `protocol` carries a code change.
- Depends on corpus-relica/systema-relica#823 (merged) for runtime effect.

## 3.8.0 — 2026-04-18

### Added (#174)

Kind-creation parity across the three remaining quintessential domains.
#172 restored `getKinds` / `searchKinds` parity; #174 closes the
corresponding asymmetry for `createKind`. Aspects, physical-objects, and
occurrences already carried a `createKind` surface; this release ports
the existing verbatim template to states, roles, and relations.

Backend SDK:

- `sdk.states.createKind({ name, description? })` — creates a new STATE
  (790123) subtype via the archivist method runtime, invalidates the
  STATE cache, and returns the readback entity.
- `sdk.roles.createKind({ name, description? })` — same, scoped to ROLE
  (160170).
- `sdk.relations.createKind({ name, description? })` — same, scoped to
  RELATION (2850).

All three methods share the existing template shape
(`physical-object-operations.ts:206-243`): empty-name validation,
`supertypeUid` + optional `collectionUid` / `description` in the params,
cache invalidation on the supertype, `getEntity` readback through
`mapResolvedToEntityData`. Auth scoping via `withToken()` works for
free through the `DomainOperations` base class.

### Deferred (#174)

- **Frontend SDK parity.** New runtime write methods go on the backend
  SDK only, so no `RelicaFrontendSDK` surface is added. Frontend wrappers wait for concrete client-side UX evidence
  (same stance as #172).
- **Other role / relation write methods** (role bindings, relation
  taxonomy edits beyond subtyping) — file separately if needed.

## 3.7.0 — 2026-04-18

### ⚠ BREAKING CHANGE (#172)

- **`sdk.occurrences.getKinds()`** — return shape changed. Previously
  routed through the method runtime (`invokeMethod('getSubtypes')`) and
  returned fully-resolved `EntityData[]`. Now uses `portal.subtypes` and
  returns raw subtype facts (`{ lh_object_uid, lh_object_name }[]`),
  aligning with `sdk.aspects.getKinds()` and
  `sdk.physicalObjectOps.getKinds()`.

  Pre-release MINOR bump rationale: the existing method was the odd one
  out among four kind-discovery sites. Consistency across the umbrella
  matters more than preserving a shape only this one method produced.
  Consumers needing resolved `EntityData` can follow up with
  `sdk.occurrences.getKind(uid)`.

### Added (#172)

Kind-discovery parity across all quintessential domains. `sdk.aspects`
and `sdk.physicalObjectOps` already carried `getKinds` / `searchKinds`;
#172 extends the pair to the four remaining domains so picker UIs and
typeahead surfaces work uniformly.

Backend SDK:

- `sdk.states.getKinds()` / `searchKinds(term, options?)` — STATE (790123)
  subtypes
- `sdk.occurrences.searchKinds(term, options?)` — OCCURRENCE (193671)
  text-filtered subtype search (`getKinds` pre-existed but shape changed
  — see BREAKING above)
- `sdk.roles` — **new domain surface**. Scaffolded `RoleOperations`
  class wired as a lazy getter on `RelicaBackendSDK`. Ships with
  `getKinds()` + `searchKinds(term, options?)` only; other role
  operations will land when a consumer needs them, on the backend first.
- `sdk.relations` — **new domain surface**. Same stub pattern as
  `sdk.roles`, scoped to RELATION (2850).

All `searchKinds` methods accept an optional `{ mode: 'contains' |
'prefix' | 'fuzzy' }` option and run a GEL specialization query
(`?1 > IS_SPECIALIZATION_OF > {quintessential_uid}`) with a
`lh_object_name` text filter server-side.

### Changed (#172)

- `SearchKindsOptions` + `SearchMode` types lifted from per-domain
  duplicates in `aspect-operations.ts` and `physical-object-operations.ts`
  into a single shared module:
  `packages/backend/src/domains/shared/search-kinds-options.ts`. All six
  domains now import from the shared location. Barrel re-exports on
  `domains/aspects/index.ts` and `domains/physical-objects/index.ts`
  preserve consumer-facing import paths.

### Deferred (#172)

- **Frontend SDK parity.** `RelicaFrontendSDK.states.getKinds()` etc.
  intentionally not added across any of the four new domains: new
  runtime methods go on the backend SDK only. Kind-discovery today runs server-side through
  sightcone's session-director; no browser call site exists. Add
  wrappers when real UX evidence surfaces.
- **Other role/relation domain methods** (createKind, getKind, role-
  mounted involvement writes, relation traversal helpers). Stub
  classes ship with kind-discovery only. Expand per-consumer-need.

## 3.6.0 — 2026-04-17

### Added (#170)

Re-exposed caller-provided spec-driven reads as a first-class public method.
The machinery (`EntitySpec`, `portal.modelPull`) always survived #163/#164;
this promotes it to an explicit consumer surface sibling to `sdk.get(uid)`.

Backend SDK:

- `sdk.pull(uid: number, spec: EntitySpec): Promise<EntityData>` — resolves
  the entity shape from a caller-provided `EntitySpec`. Routed to
  `portal.modelPull`; result unwraps `response.data.result` to match
  `sdk.get`'s return shape. Throws if the entity is not found.

| Method | Shape source | Use when |
|---|---|---|
| `sdk.get(uid)` | Server-side resolution layer (canonical) | You want the normal shape for this entity |
| `sdk.pull(uid, spec)` | Caller-provided `EntitySpec` | You need a bespoke multi-hop shape the canonical one doesn't cover |

Not a revert of #164 — #164 correctly rejected overloading `sdk.get` with
an optional `spec?` param (ambiguous contract). `sdk.pull` is a separately
named method with a distinct mental model.

Caveats:
- Not cached. Spec-driven shapes are caller-specific and would collide
  with the resolution-layer cache keyed on UID alone. Memoize at the
  caller if you need it.
- Bypasses the canonical spec — shape can drift as server fields change
  under you. Prefer `sdk.get` unless you have a concrete bespoke need.

### Changed (#170)

- `sdk.physicalObjectOps.getAspectsStructured` now dogfoods `sdk.pull`
  instead of reaching into `ctx.portal.modelPull` with a manual token
  fetch. Behavior-preserving — all unit + integration coverage green.

### Deferred (#170)

- **Frontend SDK parity.** `RelicaFrontendSDK.pull` intentionally not
  added. Spec-driven reads live on the backend only until real
  client-side UX evidence justifies a browser wrapper. JSDoc on `RelicaFrontendSDK.get` documents the defer.
- **`sdk.pullByKind(kindUid, spec)` companion.** YAGNI — file a follow-up
  if a real consumer surfaces.

## 3.5.0 — 2026-04-17

### ⚠ BREAKING CHANGE (#162)

- **`sdk.occurrences.removeParticipant`** — signature changed from
  `(factUid: number)` to `(occurrenceUid: number, participantUid: number)`.
  Aligns with archivist corpus-relica/systema-relica#702 query-based
  removal. Callers must now pass the participant entity UID, not the
  participation fact UID.

  Pre-release MINOR bump rationale: the old signature was broken against
  current archivist (`factUid` call returned 500); there was no functioning
  consumer to "break." MAJOR is reserved for real post-stabilization
  incompatibilities.

  Frontend `SemanticEntity.removeParticipant(participantUid)` updated in
  lockstep.

### Added (#162)

Atomic occurrence writes + dual-perspective involvement, surfacing the
archivist primitives landed in corpus-relica/systema-relica#701 (atomic
occurrence writes) and #702 (dual-perspective involvement).

Backend `sdk.occurrences` (atomic write primitives):

- `createOccurrence(name, kindUid?)` — create a new occurrence classified
  under a kind (defaults to generic OCCURRENCE). Produces 1 fact. Returns
  the new UID via the dual-shape extraction pattern
  (`entityUid ?? entities[0]?.model?._uid ?? entities[0]?.uid`).
- `setOccurrencePeriod(occurrenceUid, beginMs, endMs, timeUnit?)` — anchor
  to a time period (4872 OCCURRENCE_DURING_PERIOD with 1384/1281 anchors
  and scale-value endpoints).
- `setOccurrencePoint(occurrenceUid, atMs, timeUnit?)` — anchor to a
  single point in time (4800 LOCATION_IN_TIME with scale-value endpoint).
  Archivist #701 rewrote this from a 7-fact degenerate-period model to the
  correct 4-fact direct-point shape; `setOccurrencePeriod` and
  `setOccurrencePoint` are now disjoint.

Backend `sdk.occurrences` (dual-perspective involvement writes):

- `addInvolvement(occurrenceUid, objectUid, involvementRelUid)` — generic
  involvement write; accepts any involvement subtype (e.g. 5644 performer,
  5478 subject, 5479 input, 4767 generic IS_INVOLVED_IN).
- `removeInvolvement(occurrenceUid, objectUid, involvementRelUid)` —
  query-based removal by the full triple (not by fact UID), per archivist
  #702.

Backend `sdk.physicalObjectOps` (PO-perspective involvement mount,
dual-perspective symmetry):

- `addInvolvement(poUid, occurrenceUid, involvementRelUid)` — mirror
  dispatched on the PO entity. Produces the same underlying fact as the
  occurrence-perspective method; reachable from both sides.
- `removeInvolvement(poUid, occurrenceUid, involvementRelUid)` — mirror
  query-based removal from the PO perspective.

Protocol:

- New `EntityCommandType` members: `CREATE_OCCURRENCE`,
  `SET_OCCURRENCE_PERIOD`, `SET_OCCURRENCE_POINT`, `ADD_INVOLVEMENT`,
  `REMOVE_INVOLVEMENT`. Backend `translateCommand` wires these to the new
  domain methods.

### Rewired (#162)

- `sdk.occurrences.createEvent` — now a thin wrapper over
  `createOccurrence → setOccurrencePeriod → addInvolvement` per
  participant. **Fixes the active regression** where `createEvent` hit an
  archivist-deleted method (archivist #695 deletion); all 5 tests in
  `event-creation.integration.test.ts` now pass. Marked `@deprecated` —
  prefer the atomic primitives directly. The wrapper is NOT atomic: a
  mid-sequence failure leaves orphan facts.
- `sdk.occurrences.addParticipant(occurrenceUid, participantUid)` —
  one-liner wrapping `addInvolvement` with `INVOLVEMENT_AS_PARTICIPANT`
  (5644). External signature unchanged.
- Frontend `SemanticEntity.setPeriod` / `setPointInTime` — marked
  `@deprecated` with JSDoc pointers to the new `SET_OCCURRENCE_PERIOD` /
  `SET_OCCURRENCE_POINT` command types. The deprecated commands remain
  functional: `translateCommand` routes `SET_PERIOD` / `SET_POINT_IN_TIME`
  to the new backend methods via op-type aliasing.

### Deprecated (#162)

- `EntityCommandType.SET_PERIOD` — alias for `SET_OCCURRENCE_PERIOD`.
  Prefer the new command; the alias is preserved for command-level
  back-compat and will be removed in a future MAJOR.
- `EntityCommandType.SET_POINT_IN_TIME` — alias for
  `SET_OCCURRENCE_POINT`.
- `sdk.occurrences.createEvent` — see Rewired note above.
- `SemanticEntity.setPeriod` / `setPointInTime` frontend behaviors.

### Removed (internal) (#162)

- `backend-sdk.ts` private methods `updatePeriod`, `updatePointInTime`,
  and `legacyPeriodSpec` — the deprecated `pullUpdatePersist` path for
  temporal writes. `setPeriod` / `setPointInTime` cases in
  `executePortalOperation` deleted (commands route directly to the new
  atomic primitives now). `pullUpdatePersist` itself, `updateEntityField`
  (setName path), and `updateInformationAspect` (UPDATE_INFORMATION path)
  retained — out of scope for #162.
- `INVOLVEMENT_AS_PARTICIPANT`, `HAS_AS_START_POINT`, `HAS_AS_END_POINT`
  imports in `backend-sdk.ts` — no longer referenced after legacy
  deletion.

### Regressions fixed (#162)

- `sdk.occurrences.createEvent` — was returning 500 against archivist
  (method deleted in systema-relica#695); now composes atomic primitives
  and succeeds.
- `sdk.occurrences.removeParticipant` — was passing `factUid` to archivist
  #702 which expects `participantUid`; signature fixed + delegated to
  `removeInvolvement`.

## 3.4.0 — 2026-04-17

### Added (#161)

Causal links + temporocausal read surface, surfacing the archivist methods
landed in corpus-relica/systema-relica#705 (causal writes) and #706 (twelve
read methods + interpreter fan-out).

Backend, `sdk.states` (single-mounted on State at archivist; Occurrence
reaches via supertype walk):

- `relateCause(effectUid, causeUid)` / `unrelateCause(factUid)` — generic
  `has as cause` (1922) link between two states/occurrences.
- `getCauses(uid)` / `getEffects(uid)` — forward and reverse causal reads.
  Same SDK call site whether `uid` is a State or an Occurrence.
- `getStateOccupant(stateUid)` — single physical object occupying the state
  (reverse 5448 `is in state`).
- `getTransitionSuccessors(stateUid)` / `getTransitionPredecessors(stateUid)` —
  state-transition graph navigation (1199 `is changed into`).

Backend, `sdk.physicalObjectOps`:

- `getStates(poUid)` — runtime variant of the cached pull-data reader on the
  frontend SemanticEntity. Use this when a fresh archivist round-trip is
  needed; the sync `entity.getStates()` continues to slice cached pull data.

Backend, `sdk.occurrences`:

- `getPeriod(uid)` — multi-hop fetch of period entity + endpoints + scale
  values (4872 → 1384/1281 → 5025). Returns `[]` for unanchored or
  point-only occurrences.
- `getPoint(uid)` — multi-hop fetch of direct point-in-time entity + scale
  value (4800 → 5025). Returns `[]` for unanchored or period-anchored
  occurrences. The two methods are disjoint by archivist design (#706
  rewrote `setOccurrencePoint` from a 7-fact degenerate-period to a 4-fact
  direct-point model).
- `getSuccessorOccurrences(uid)` / `getPredecessorOccurrences(uid)` —
  occurrence sequence navigation (1388 `occurs after`).
- `getInvolvements(occurrenceUid, involvementRelUid)` — forward; entities
  involved in this occurrence under the given relation subtype.
- `getOccurrencesFor(objectUid, involvementRelUid)` — reverse pair-method;
  occurrences that involve this object. Archivist registers this on
  PHYSICAL_OBJECT (dispatched on `objectUid`); SDK exposes it on
  `sdk.occurrences` for namespace coherence with `getInvolvements`.

Both involvement methods require an explicit `involvementRelUid` —
omission throws a descriptive error. Pass `IS_INVOLVED_IN` (4767) for the
generic involvement view, or a specific subtype (e.g. 5644 performer,
5478 subject).

Frontend `SemanticEntity` (JSDoc-only):

- `physicalObject.getStates()` — JSDoc clarifies sync pull-data semantics
  and points at `sdk.physicalObjectOps.getStates(uid)` for fresh runtime
  reads.
- `occurrence.getLocationInTime()` — JSDoc clarifies sync pull-data
  semantics and points at `sdk.occurrences.getPeriod(uid)` /
  `getPoint(uid)` for fresh runtime reads with shape discrimination.

No new frontend HTTP wrappers or async refresh patterns — the established
"sync cached pull readers + runtime backend SDK" split (set in #159
when `state.getAspects()` landed) carries forward unchanged. Sightcone's
chat-driven writes already prove the server-side dispatch pattern works
without thicker frontend SDK plumbing; client-side temporocausal views
are not yet a UX requirement.

### AC scope notes

- AC #5 ("parameter-rel-UID caching works") deferred. Current SDK cache
  keys on entity UID only; per-method/per-param caching for involvement
  reads is a follow-up if/when consumer pain materializes.
- AC #6 ("OCCURRENCE_SPEC returns both period and point branches")
  scoped to archivist post-#163. The SDK no longer carries hardcoded
  specs (#163 removed all 9 spec files); canonical specs live in
  archivist's `canonical-specs.ts`. Discrimination between 4872 and
  4800 shapes is verified at the response level via the SDK's
  `getPeriod` / `getPoint` integration tests.

### Notes

- Integration coverage in
  `packages/backend/src/__tests__/integration/temporocausal-reads.integration.test.ts`
  (live portal-2204) — covers AC #1 (`getCauses` via supertype walk on
  Occurrence UID), AC #2 (`getPoint` discrimination), AC #3 (`getPeriod`
  empty case), AC #4 (`getInvolvements` / `getOccurrencesFor` error guard).
- No breaking changes.

## 3.3.0 — 2026-04-17

### Updated (#160 follow-up — corp/systema-relica#710)

`sdk.states.transitionState` and the frontend `state.transitionTo` behavior
take **`toStateUid`** (an existing State entity UID), not `toStateKindUid`.
This corrects the SDK to match archivist's canonical two-step pattern:

1. Create the target state via `enterState` / `enterStateAt`.
2. Wire the transition via `transitionState(fromUid, toUid, viaOccurrenceUid, atMs?)`.

`transitionState` itself does **not** create the target state — it produces
~3 structural facts (or ~12 with `atMs`). The previous one-shot signature
implied otherwise; the public API only landed in this release, so no
consumer migration path is needed.

Convenience method `sdk.states.transitionStateAt(fromStateUid, poUid,
toStateKindUid, viaOccurrenceUid, atMs?)` composes the two steps in a
single call when you have a kind in hand and want to create-and-transition
in one go. Not atomic; if the second step fails the new state remains.
Returns the new state UID and the union of fact UIDs from both calls.

Also surfaces: `PortalClient` now propagates `error.response.data.message`
in addition to `error.response.data.error`, so the upgraded portal error
body (`{ statusCode, message, entityUid, methodName }` post-archivist#710)
reaches `MethodInvokeError.message` instead of being masked as
"Unprocessable Entity".

### Added (#160)

State lifecycle methods wired up to archivist's method runtime
(corpus-relica/systema-relica#704). Consumers can now express the full
temporocausal arc — enter → transition → exit — without composing raw
primitives.

Backend, `sdk.physicalObjectOps`:

- `enterState(poUid, stateKindUid)` — creates a state classified by the
  given kind and relates the physical object to it via `IS_IN_STATE` (5448).
- `enterStateAt(poUid, stateKindUid, beginAtMs, timeUnit?)` — same as
  `enterState` plus anchors the begin point via
  `OCCURRENCE_DURING_PERIOD` / `HAS_AS_START_POINT`.

Backend, `sdk.states`:

- `transitionState(fromStateUid, toStateKindUid, viaOccurrenceUid, atMs?)` —
  creates the successor state, relates via `IS_CHANGED_INTO` (1199), and
  optionally anchors the transition time.
- `exitState(stateUid, options?: { atMs?, viaOccurrenceUid? })` — end
  marker. All four parameter combinations are independent (archivist
  `if:` blocks).

Backend, `sdk.occurrences` (dual-mounted on State and Occurrence at the
archivist layer — `uid` can reference either kind):

- `setOccurrenceBegin(uid, atMs, timeUnit?)` — `HAS_AS_START_POINT` anchor.
- `setOccurrenceEnd(uid, atMs, timeUnit?)` — `HAS_AS_END_POINT` anchor.

Frontend `SemanticEntity` behaviors:

- `physicalObject.enterState(stateKindUid, options?: { beginAtMs?, timeUnit? })` —
  optimistically adds the new state to `data.states` (visible via
  `getStates()`) before backend confirm. Wraps `ENTER_STATE` command.
- `state.transitionTo(toStateKindUid, viaOccurrenceUid, options?: { atMs? })` —
  optimistic successor link via existing `_optimisticallySetSuccessor`
  helper. Wraps `TRANSITION_STATE` command.
- `state.exit(options?: { atMs?, viaOccurrenceUid? })` — wraps `EXIT_STATE`
  command.
- `occurrence.setBegin(atMs, timeUnit?)` / `occurrence.setEnd(atMs, timeUnit?)` —
  wrap `SET_OCCURRENCE_BEGIN` / `SET_OCCURRENCE_END` commands. Frontend
  surface lives on `OCCURRENCE` only (backend call can still target a State
  UID if needed).

New protocol command types: `ENTER_STATE`, `TRANSITION_STATE`, `EXIT_STATE`,
`SET_OCCURRENCE_BEGIN`, `SET_OCCURRENCE_END`.

### Notes

- Integration tests for the lifecycle surface land in
  `packages/backend/src/__tests__/integration/state-lifecycle.integration.test.ts`
  (10 passing against live portal-2204: `enterState` / `enterStateAt`,
  `transitionState` two-step pattern, `transitionStateAt` composed,
  `exitState` × 4 param combinations, `setOccurrenceBegin` /
  `setOccurrenceEnd` including the dual-mount on State UIDs).
- Response-shape fix inside `enterState` / `enterStateAt`: archivist
  returns the new state as `entities[0].model._uid`, not `entityUid`. The
  SDK now accepts both shapes. Unit tests are unaffected (they assert the
  invoked method name and params, not the response parser).
- No breaking changes.

## 3.2.0 — 2026-04-17

### Added (#159)

Aspect lifecycle methods on the State domain, mirroring the physical-object
side. Archivist dual-registered `addQualifiedAspect`, `addQuantitativeAspect`,
`removeAspect`, and `getAspects` on State (790123) in
corpus-relica/systema-relica#698; this release surfaces them through the SDK:

- `sdk.states.addAspect(stateUid, aspectKindUid, data)` — qualified or
  quantified aspect, dispatched via the archivist method runtime.
- `sdk.states.removeAspect(factUid, aspectUid)` — cascade delete matching PO
  behavior; dispatches on `QuintessentialTypes.STATE`.
- `sdk.states.getAspects(stateUid, options?)` — kind-filtered reads.

Frontend `SemanticEntity` behaviors for `QuintessentialTypes.STATE`:

- `state.addAspectKind(aspectKindUid, data)` — new create-and-relate path,
  wrapping `STATE_ADD_ASPECT_KIND` command.
- `state.removeAspect(factUid, aspectUid)` — optimistic remove-from-array,
  wrapping `STATE_REMOVE_ASPECT` command.
- `state.getAspects()` — local read from pull data.

The pre-existing legacy `state.addAspect(aspectUid)` behavior (which relates
an existing aspect via `ADD_ASPECT_TO_ENTITY`) is preserved unchanged to avoid
a breaking rename.

New protocol command types: `STATE_ADD_ASPECT_KIND`, `STATE_REMOVE_ASPECT`.

### Changed

The `addAspect` backend helper was lifted from
`packages/backend/src/domains/physical-objects/aspects.ts` to
`packages/backend/src/domains/shared/aspects.ts`. Physical-object operations
re-export from the shared location; no public-API change.

### Notes

- Integration test for the full temporocausal path (create state → add
  temporal aspect → query → remove) is deferred to #160 when `enterState` /
  `transitionState` land. Unit-test coverage mirrors the PO aspect test
  suite.
- No breaking changes.

## 3.1.0 — 2026-04-17

### Added (#158)

Relation constants for the state-based temporocausal layer (archivist
corpus-relica/systema-relica#696–#706) are now exported from
`@corpus-relica/sdk-protocol`:

- `HAS_AS_START_POINT` (1384), `HAS_AS_END_POINT` (1281) — delimit the bounds
  of a period referenced via `OCCURRENCE_DURING_PERIOD`.
- `LOCATION_IN_TIME` (4800) — umbrella for temporal anchoring; parent of
  `OCCURRENCE_DURING_PERIOD` and the point-in-time relation (1785).
- `IS_INVOLVED_IN` (4767) — umbrella for the involvement family; parent of
  `INVOLVEMENT_AS_PARTICIPANT`.
- `HAS_AS_CAUSE` (1922) — generic causal link between occurrences/states.
- `HAS_AS_CAUSE_OF_BEGIN` (4671), `HAS_AS_CAUSE_OF_END` (4672) —
  transition-specific causal links, paired with `IS_CHANGED_INTO` in the
  state-based temporocausal model.

Migrated three surviving inline literals in `packages/backend/src/core/backend-sdk.ts`
to the new constants: `succeedState` (was `1199`) and the `legacyPeriodSpec`
start/end point fields (were `1384`/`1281`).

`IS_CHANGED_INTO` JSDoc augmented to call out state-succession usage.

No behavior change; no breaking changes.

## 3.0.0 — 2026-04-17

### Breaking changes (#163)

Removed the hardcoded Pull-spec surface. All consumer-facing read methods now
route through the archivist method runtime's resolution layer, which infers
the returned shape from the entity's taxonomy. Passing specs to reads is no
longer supported.

#### Removed

- `packages/backend/src/specs/` directory — all 9 spec files deleted
  (`physical-object-spec.ts`, `event-spec.ts`, `occurrence-spec.ts`,
  `state-spec.ts`, `aspect-spec.ts`, `role-spec.ts`, `relation-spec.ts`,
  `table-spec.ts`, `block-spec.ts`). These are no longer re-exported from
  `@corpus-relica/sdk-backend`.
- `sdk.getWithInferredSpec(uid)` on both backend and frontend —
  `sdk.get(uid)` is now equivalent (resolution layer always infers shape
  from taxonomy).
- `sdk.physicalObjectOps.getTable(uid)` — callers should use
  `sdk.physicalObjectOps.getPhysicalObject(uid)` and pull dimensional
  aspects via `getAspects(uid)` or the archivist canonical spec.
- `*_DEFAULT_SPEC` exports from each domain (`PHYSICAL_OBJECT_DEFAULT_SPEC`,
  `OCCURRENCE_DEFAULT_SPEC`, `ASPECT_DEFAULT_SPEC`, `STATE_DEFAULT_SPEC`).

#### Signature changes

All read methods lose their optional `spec?` parameter:

- `sdk.get(uid, spec?)` → `sdk.get(uid)`
- `sdk.getByKind({ kindUid, spec, ... })` → `sdk.getByKind({ kindUid, ... })`
- `sdk.getPhysicalObject(uid, spec?)` → `sdk.getPhysicalObject(uid)`
- `sdk.getOccurrence(uid, spec?)` → `sdk.getOccurrence(uid)`
- `sdk.getAspect(uid, spec?)` → `sdk.getAspect(uid)`
- `sdk.getRole(uid, spec?)` → `sdk.getRole(uid)`
- `sdk.getRelation(uid, spec?)` → `sdk.getRelation(uid)`
- `sdk.getState(uid, spec?)` → `sdk.getState(uid)`
- `sdk.create(kindUid, data, spec?)` → `sdk.create(kindUid, data)`
- `physicalObjectOps.getPhysicalObject(uid, spec?)` → `(uid)`
- `occurrences.getOccurrence(uid, spec?)` → `(uid)`
- `EntityQuery` loses its `spec?` field.

Frontend equivalents see the same changes; the frontend also drops the
`?spec=` / `?infer=true` query-parameter plumbing.

### Rationale

Previously the SDK had three read tiers (explicit spec / type-specific with
default spec / taxonomy-inferred spec) and two code paths for each read
(resolution-layer via `invokeMethod('getEntity')`, or `portal.modelPull`
with a spec). The latter bypassed the archivist canonical specs, inviting
drift: a consumer supplying a spec could receive a shape the archivist
didn't know about.

With this release, canonical specs live authoritatively in archivist
(`canonical-specs.ts`) and the SDK has one read path. To surface additional
fields on a quintessential type, extend the archivist-side spec.

### Internal implementation notes

- `PortalAPIClient.modelPull` remains in the adapter interface and is still
  exposed — portal itself hasn't changed. One internal domain helper
  (`physicalObjectOps.getAspectsStructured`) continues to call `modelPull`
  directly for a multi-hop pull the resolution layer doesn't cover. This is
  documented as an implementation detail, not a consumer escape hatch.
- `backend-sdk.ts` inlines two small sub-specs previously sourced from
  `EVENT_SPEC.period` / `EVENT_SPEC.information` for the legacy
  `pullUpdatePersist` path (`updatePeriod`, `updatePointInTime`,
  `updateInformationAspect`). That path is slated for deletion in #162
  (atomic occurrence writes); the inlined sub-specs are a stopgap.
- `EntitySpec`, `SpecField`, `SpecRelation` types remain exported from
  `@corpus-relica/sdk-protocol` for adapter-layer consumers. No public read
  method accepts values of these types.

### Related

- Closes systema-relica-sdk#163
- Follow-up from the Phase 5 checklist in systema-relica-sdk#141
- Preceded by systema-relica-sdk#154 (resolution-layer rewiring)
- Archivist side of canonical specs: corpus-relica/systema-relica#706 and
  earlier work
