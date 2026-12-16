# The backend SDK's operations

What `RelicaBackendSDK` can do, area by area: what each area means in
Relica's model, and every method it has. Relica stores knowledge as facts
in [Gellish](https://www.gellish.net) English (*thing* > *relation* >
*thing*), and each area writes and reads a few kinds of fact for you.

The method tables are generated from the SDK's own code and doc comments
(`yarn docs:api`), and a test fails when they fall out of date, so every
method listed exists. Its arguments, options and return types are in the
TypeScript types and doc comments your editor shows. The prose around the
tables is written by hand.

Methods the SDK doesn't have yet are collected in
[systema-relica-public#69](https://github.com/corpus-relica/systema-relica-public/issues/69).

## How the operations work

Every call acts as one person. Make a scoped SDK per request from their
login JWT, and call the areas on it:

```typescript
const scoped = sdk.withToken(personJwt);
const pump = await scoped.physicalObjectOps.create({ kindUid: '130206', name: 'P-101' });
await scoped.physicalObjectOps.addAspect(pump._uid, '550464', { value: '120', unitName: 'mm' });
```

- **Reads** answer only what that person's collections let them see.
- **Writes** go into their default collection, through the platform's own
  methods on the thing (`addPart`, `enterState` …). Each call writes all or
  nothing, and the platform checks it the way it checks anything else
  written: wrong kinds of things, missing supertypes and duplicates are
  refused.
- **A refusal throws `MethodInvokeError`.** `statusCode` 422 means the
  platform refused what the call would write (`refusals` has its reasons,
  `duplicates` the facts that already exist), 403 that the person may not
  do it.
- **UIDs are text** (`'130206'`), and a number is its written text
  (`'120'`, `'3.40'`): see the README.
- **To look before writing,** dry-run a script of calls with
  `methods.dryRunScript`, then commit what you reviewed with
  `methods.commitScript`.

## Things in general (`sdk`, `scoped`)

Reading any thing by UID, by kind, by a pull spec, or by name; the
session's scope; and the older generic writes (`create`, `relateEntities`,
`submitFactBatch` …), which the areas below have mostly replaced. `get`
and `getByKind` keep an entity cache that `invalidateCache` and
`clearCache` empty. `create`, `delete` and `execute` publish an event
through the SDK's pub/sub adapter, which `subscribe` and `subscribeToKind`
deliver: the bridge to browsers described in
[APP_BACKEND.md](APP_BACKEND.md). The area methods below publish nothing.

<!-- api:core -->
| Method | What it does |
|---|---|
| `addAspectToEntity(entityUid, aspectUid)` | Link aspect to entity via 1727 relation |
| `clearCache()` | Empty the SDK's entity cache. |
| `create(kindUid, data)` | Create an individual of a kind from plain data (an occurrence kind goes through `occurrences.createEvent`). |
| `createAspect(aspectKindUid, data)` | Create aspect entity using scaffold/persist pattern (OSM) |
| `createEvent(data)` | Deprecated: Use sdk.occurrences.createEvent() instead. |
| `createState(name)` | Create empty state entity (kind 790123) |
| `delete(uid)` | Delete entity |
| `deleteFact(factUid)` | Delete one fact by its fact UID |
| `execute(command, context?)` | Execute domain command |
| `executeBatch(commands, context?)` | Execute batch of commands |
| `get(uid)` | Get entity data (with caching) |
| `getAspect(uid)` | Same as `get`, for an aspect. |
| `getByKind(query)` | Query entities by kind |
| `getDefaultCollectionId()` | Returns the current session's default collection ID. |
| `getEnvironmentId()` | Returns the current session's environment ID when present. |
| `getOccurrence(uid)` | Same as `get`, for an occurrence. |
| `getPhysicalObject(uid)` | Same as `get`, for a physical object. |
| `getRelation(uid)` | Same as `get`, for a relation. |
| `getRole(uid)` | Same as `get`, for a role. |
| `getSessionContext()` | Returns the current SDK session context. |
| `getState(uid)` | Same as `get`, for a state. |
| `getUOMs(options?)` | Get all units of measure from the database |
| `getVisibleCollections()` | Returns the current session's visible collection IDs. |
| `instantiateKind(kindUid, name, description?)` | Instantiate an entity as a classification of a kind |
| `invalidateCache(entityUid)` | Invalidate cache for a specific entity |
| `pull(uid, spec)` | Pull entity data by caller-provided spec. |
| `relateEntities(lhUid, relTypeUid, rhUid, metadata?)` | Create relation between two entities with optional temporal metadata |
| `search(query, options?)` | Search things by any of their names, typos included, and by meaning (systema-relica#959, #965). |
| `specializeKind(parentKindUid, name, description?)` | Create a new kind as a specialization of a parent kind |
| `submitFactBatch(facts)` | Submit batch of facts atomically |
| `subscribe(entityUid, callback)` | Subscribe to entity updates |
| `subscribeToKind(kindUid, callback)` | Subscribe to all entities of a kind |
| `succeedState(oldStateUid, newStateUid)` | Create state succession via 1199 relation |
| `unrelateEntities(lhUid, relTypeUid, rhUid)` | Remove a relationship between two entities |
| `withToken(token, options?)` | Create a request-scoped SDK wrapper with its own token |
<!-- /api:core -->

## Signing in (`auth`)

A person's login, the refresh of their token, and moving them to another
environment. Each answers a token for `withToken`.

<!-- api:auth -->
| Method | What it does |
|---|---|
| `login(input)` | Sign a person in with their Relica username and password; answers their access and refresh tokens. |
| `logout(input)` | End the session of the access token given. |
| `refresh(input)` | Trade a refresh token for a new access token. |
| `switchEnvironment(input)` | Move the person to another of their environments; answers a token scoped to it. |
<!-- /api:auth -->

## Physical objects (`physicalObjectOps`)

Things that occupy space: pumps, rooms, people, documents on paper. The
area covers four ways physical objects relate, each a different fact:

- **Parts** (`makePartOf`, `addPart`, `getParts` …): *part* > is a part of
  > *whole* (1190), an assembly relation.
- **Containment** (`putIn`, `takeOut`, `getContents` …): *item* > is
  contained by > *container* (4692): inside it, not part of it.
- **Location** (`locate`, `getLocation`, `getLocatedIn` …): *thing* > is
  located in > *place* (5138). In Gellish 2020 only a material can be the
  place (a building is one); the platform refuses a plain physical object
  as a place.
- **Connections** (`connect`, `getConnections` …): two things are joined
  through a **connection assembly** (a joint, a doorway, a flange pair):
  *assembly* > connects > *thing* (1487), one fact per thing it joins.
  `getConnected` answers what an assembly joins, `getConnections` the
  assemblies on a thing.

Aspects (`addAspect`, `getAspects` …) and states (`enterState`,
`getCurrentStates` …) on physical objects work as described in the next
two sections.

<!-- api:physicalObjectOps -->
| Method | What it does |
|---|---|
| `addAspect(objectUid, aspectKindUid, data)` | Add an aspect to a physical object |
| `addPart(wholeUid, partUid)` | Add a part to a whole (convenience wrapper for makePartOf) |
| `connect(assemblyUid, targetUid)` | Connect a connection assembly to a physical object |
| `contains(containerUid, itemUid)` | Check if a container contains a specific item |
| `create(data)` | Create a new Physical Object instance |
| `createKind(data)` | Create a new physical object kind: `new > 1146 > supertype`, through `createKind` on PHYSICAL_OBJECT (730044). |
| `createWithNewKind(input)` | Create an individual physical object of a new kind, all or nothing. |
| `disconnect(aUid, bUid)` | Disconnect two physical objects |
| `enterState(poUid, stateKindUid)` | Enter a new state of a given kind |
| `enterStateAt(poUid, stateKindUid, beginAtMs)` | Enter a new state of a given kind, anchored to a begin time |
| `get(uid)` | Get a single Physical Object instance by UID (alias for getPhysicalObject) |
| `getAspects(objectUid, options?)` | Get all aspects of a physical object |
| `getAspectsStructured(objectUid)` | Get aspects of a physical object in a structured format |
| `getByKind(kindUid, options?)` | Get all Physical Object instances classified by a specific kind |
| `getConnected(assemblyUid, options?)` | Get what a connection assembly connects (`assembly > 1487 > *`) |
| `getConnections(uid, options?)` | Get the connection assemblies connected to a physical object (`* > 1487 > self`) |
| `getContainers(itemUid, options?)` | Get all containers that contain an item |
| `getContents(containerUid, options?)` | Get all contents of a container entity |
| `getCurrentStates(poUid)` | The states this physical object is in now: its 5448 states that no occurrence has ended (no 4672 cause of end). |
| `getKind(kindUid)` | Get a single Physical Object kind by UID |
| `getKinds()` | Get all Physical Object kinds (subtypes of PHYSICAL_OBJECT) |
| `getLocatedIn(locatorUid, options?)` | Get entities located in a locator |
| `getLocation(objectUid)` | Get the first location for an object |
| `getParts(wholeUid, options?)` | Get all parts of a whole entity |
| `getPhysicalObject(uid)` | Get a physical object instance |
| `getStates(poUid)` | Get states this object is or has been in (forward 5448 `is in state`). |
| `getWholes(partUid, options?)` | Get all wholes (containers) that contain a part |
| `hasAspect(objectUid, aspectUid)` | Check if a physical object has a specific aspect |
| `isLocatedIn(objectUid, locatorUid)` | Check if an object is located in a specific locator |
| `isPartOf(partUid, wholeUid)` | Check if one entity is a part of another |
| `locate(objectUid, locatorUid)` | Relate an object to a locator (object → locator) |
| `makePartOf(partUid, wholeUid)` | Make one entity a part of another (part → whole) |
| `putIn(containerUid, itemUid)` | Put an item into a container (item → container) |
| `putInto(itemUid, containerUid)` | Put an item into a container (convenience wrapper) |
| `removeAspect(objectUid, aspectUid)` | Remove an aspect from a physical object |
| `removeFromLocation(objectUid, locationUid)` | Remove a specific location relation from a physical object |
| `removePart(wholeUid, partUid)` | Remove a part from a whole |
| `searchKinds(term, options?)` | Search physical object kinds by name |
| `takeOut(containerUid, itemUid)` | Take an item out of a container |
| `unlocate(objectUid)` | Remove all location relations for an object |
<!-- /api:physicalObjectOps -->

## Aspects (`aspects`)

An aspect is a property of one thing: *thing* > has as aspect > *aspect*
(1727), the aspect classified as its kind (width, colour …). Its value is
either a **quality**, *aspect* > is qualified as > *value* (5020, teal for a
colour), or a **quantity**, *aspect* > has on scale as value > *number*
(5025) with a unit. `addAspect` on physical objects and states takes
either: `qualification` for a quality, `value` (the number as text) and a
unit for a quantity. In Gellish 2020 only a characteristic (width, mass,
temperature …) takes a number; an aspect kind directly under "aspect"
takes a quality.

This area reads and makes the aspect **kinds**: a kind's qualities
(`getQualificationsForKind`), and whether it is qualified or quantified.

<!-- api:aspects -->
| Method | What it does |
|---|---|
| `createKind(data)` | Create a new aspect kind: `new > 1146 > supertype`, through `createKind` on ASPECT (790229). |
| `findKindByQualification(qualificationName, options?)` | Find aspect kinds that have a matching qualification (reverse lookup) |
| `getKind(kindUid)` | Get a single aspect kind by UID |
| `getKinds()` | Get all subtypes (kinds) of ASPECT |
| `getQualificationsForKind(aspectKindUid)` | Get all valid qualifications for an aspect kind |
| `isQualifiedAspect(aspectKindUid)` | Check if an aspect kind uses qualifications vs quantification |
| `searchKinds(term, options?)` | Search aspect kinds by name |
<!-- /api:aspects -->

## States (`states`)

A state is a situation a physical object is in for a while: *object* > is
in state > *state* (5448), the state classified as its kind (running, out
of order …). A state's place in time is its period (4872); a change from
one state into the next is *state* > is changed into > *next state* (1199),
with the occurrence that caused it. Enter states on the object
(`physicalObjectOps.enterState`, `enterStateAt`); move, end and re-time
them here. The current states are those no occurrence has ended.

<!-- api:states -->
| Method | What it does |
|---|---|
| `addAspect(stateUid, aspectKindUid, data)` | Add an aspect to a state |
| `createKind(data)` | Create a new state kind: `new > 1146 > supertype`, through `createKind` on STATE (790123). |
| `exitState(stateUid, options?)` | Exit this state |
| `getAspects(stateUid, options?)` | Get all aspects of a state |
| `getCauses(uid)` | Get causes of this state or occurrence (forward 1922). |
| `getDeadline(stateUid)` | A state's (or occurrence's) intended deadline: its 4871 period (never the 4872 actual extent), the period's 1281 due point, and that point's |
| `getKinds()` | Get all subtypes (kinds) of STATE. |
| `getStateOccupant(stateUid)` | Get the physical object occupying this state (reverse 5448). |
| `getTransitionPredecessors(stateUid)` | Get states that transitioned into this one (reverse 1199). |
| `getTransitionSuccessors(stateUid)` | Get states this one transitioned into (forward 1199 `is changed into`). |
| `reanchorBegin(stateUid, atMs)` | Move a state's (or occurrence's) begin to `atMs`: its period's beginning point is replaced. |
| `reanchorEnd(stateUid, atMs)` | Move a state's (or occurrence's) end to `atMs`: its period's end point is replaced. |
| `reanchorPoint(stateUid, atMs)` | Move a point-anchored state or occurrence (4800) to `atMs`. |
| `relateCause(effectUid, causeUid)` | Link a state or occurrence to its cause via the generic `has as cause` (1922) relation. |
| `removeAspect(stateUid, aspectUid)` | Remove an aspect from a state |
| `searchKinds(term, options?)` | Search state kinds by name. |
| `transitionState(fromStateUid, toStateUid, viaOccurrenceUid, atMs?)` | Transition from one state to another (existing) state |
| `transitionStateAt(fromStateUid, poUid, toStateKindUid, viaOccurrenceUid, atMs?)` | Transition from this state to a new state of a given kind (composed) |
| `unrelateCause(effectUid, causeUid)` | Remove that a state or occurrence was caused by `causeUid` |
<!-- /api:states -->

## Occurrences (`occurrences`)

Something that happens: a meeting, a repair, a delivery. An occurrence has
**involvements**, *occurrence* > has as participant (5644) or another
involvement relation > *thing*; a place in **time**, as a period (4872,
with a begin and an end point), a single point (4800), or a calendar date
(5198, where the date's UID is the date itself, `'20261013'`); an
**order**, `occursBefore` / `occursAfter`; and **causes**: an occurrence
can begin or end a state (`causeBeginOf`, `causeEndOf`) or trigger another
occurrence.

<!-- api:occurrences -->
| Method | What it does |
|---|---|
| `addInvolvement(occurrenceUid, objectUid, involvementRelUid)` | Add a generic involvement relation between an occurrence and an object. |
| `addParticipant(occurrenceUid, participantUid)` | Add a participant to an occurrence — thin wrapper over `addInvolvement` using `INVOLVEMENT_AS_PARTICIPANT` (5644). |
| `causeBeginOf(occurrenceUid, stateUid)` | Record that this occurrence caused the beginning of a state. |
| `causeEndOf(occurrenceUid, stateUid)` | Record that this occurrence caused the end of a state. |
| `closePeriod(periodUid, endMs)` | End an open period at `endMs`. |
| `createEvent(data)` | Deprecated: Prefer the atomic primitives: `createOccurrence` → `setOccurrencePeriod` (or `setOccurrencePoint`) → `addInvolvement` per participant. This wrapper is NOT … |
| `createKind(data)` | Create a new occurrence kind: `new > 1146 > supertype`, through `createKind` on OCCURRENCE (193671). |
| `createOccurrence(name, kindUid?)` | Create a new occurrence classified under a kind (atomic). |
| `findOrCreateDate(year, month, day)` | The UID of a calendar date, classifying it as a date (550571) the first time. |
| `getByKind(kindUid, options?)` | Get all Occurrence instances classified by a specific kind |
| `getEffects(occurrenceUid)` | Get what this occurrence caused (`self > 1922 > *`) |
| `getEvent(uid)` | Get an event — thin alias for getOccurrence's resolution-layer fetch. |
| `getInvolvements(occurrenceUid, involvementRelUid)` | Get physical objects involved in this occurrence via a parameterized involvement relation (forward). |
| `getKind(kindUid)` | Get a single Occurrence kind by UID |
| `getKinds()` | Get all subtypes (kinds) of OCCURRENCE. |
| `getOccurrence(uid)` | Get an occurrence instance |
| `getOccurrencesFor(objectUid, involvementRelUid)` | Get occurrences this object is involved in via a parameterized involvement relation (reverse — pair-method to `getInvolvements`). |
| `getParticipants(occurrenceUid)` | Get all participants of an occurrence. |
| `getPeriod(uid)` | Get the period entity and its endpoints + scale values for this occurrence (multi-hop via 4872 → 1384/1281 → 5025). |
| `getPoint(uid)` | Get the point-in-time entity and its scale value for this occurrence (multi-hop via 4800 → 5025). |
| `getPredecessorOccurrences(uid)` | Get the occurrences that come before this one: `* > =1388 > self`. |
| `getSuccessorOccurrences(uid)` | Get the occurrences that come after this one: `self > =1388 > *`. |
| `isTriggeredBy(occurrenceUid, triggerUid)` | Record that a creation or termination is triggered by another. |
| `isTriggeringOf(triggerUid, targetUid)` | Record that a creation or termination triggers another occurrence. |
| `occursAfter(occurrenceUid, predecessorUid)` | Record that this occurrence comes after another. |
| `occursBefore(occurrenceUid, successorUid)` | Record that this occurrence comes before another. |
| `openPeriod(beginMs)` | Create a period in time (2064) that begins at `beginMs` and has no end yet. |
| `removeCauseBeginOf(occurrenceUid, stateUid)` | Remove that this occurrence caused the beginning of a state |
| `removeCauseEndOf(occurrenceUid, stateUid)` | Remove that this occurrence caused the end of a state |
| `removeInvolvement(occurrenceUid, objectUid, involvementRelUid)` | Remove an involvement relation between an occurrence and an object. |
| `removeParticipant(occurrenceUid, participantUid)` | Remove a participant from an occurrence. |
| `searchKinds(term, options?)` | Search occurrence kinds by name. |
| `setDate(occurrenceUid, year, month, day)` | Date an occurrence to a calendar day: `occurrence > 5198 > date`, the date found or created first (`findOrCreateDate`). |
| `setOccurrenceBegin(uid, atMs)` | Set the begin time of an occurrence (or state) |
| `setOccurrenceEnd(uid, atMs)` | Set the end time of an occurrence (or state) |
| `setOccurrencePeriod(occurrenceUid, beginMs, endMs)` | Anchor an occurrence to a time period (archivist #701). |
| `setOccurrencePoint(occurrenceUid, atMs)` | Anchor an occurrence to a point in time (archivist #701, direct 4800 shape). |
<!-- /api:occurrences -->

## Information (`information`)

A piece of information (a note, a report, a specification) is a value of
an information kind, with its text as its definition. It is **about**
things (*subject* > is described in > *information*, 5046) and
**presented on** carriers, physical objects such as a file or a printed
copy (*carrier* > is a presenter of > *information*, 4996). `record`
writes all three at once.

<!-- api:information -->
| Method | What it does |
|---|---|
| `createKind(data)` | Create a new Information kind (subtype of INFORMATION). |
| `describe(informationUid, subjectUid, options?)` | Say that a piece of information is about a subject: `subject > 5046 > info` through the piece's `describes`, which writes nothing when the fact exists. |
| `getAbout(subjectUid, options?)` | The pieces of information about a thing: everything that is `subject > 1273-cone > info` where info is a piece of information, each with the relation as stored. |
| `getKinds()` | Get all subtypes (kinds) of INFORMATION. |
| `getPiece(uid)` | Read a piece of information: its name, text, kinds, subjects (each with its relation) and carriers. |
| `presentOn(informationUid, carrierUid)` | Present a piece of information on a carrier, an individual physical object: `carrier > 4996 > info`. |
| `record(input)` | Record a piece of information about some things: a value of `kindUid` with `text` as its definition, what it is about, and what presents it, all or nothing. |
| `searchIndividuals(term)` | Search individual information entities by name. |
| `searchKinds(term, options?)` | Search information kinds by name. |
<!-- /api:information -->

## Goals (`goals`)

A goal is a wanted state: a state of some kind that nothing is in yet,
the thing it is about, and its intention qualified active, fulfilled or
abandoned.

<!-- api:goals -->
| Method | What it does |
|---|---|
| `abandon(goalUid)` | Mark a goal abandoned. |
| `fulfill(goalUid)` | Mark a goal fulfilled. |
| `getGoal(uid)` | Read a goal: its name, description, state kind, intention, status and the things it is about. |
| `getGoalsAbout(subjectUid, options?)` | The goals about a thing (`subject > =intended being in state > goal`), each with its status. |
| `reactivate(goalUid)` | Mark a goal active again. |
| `set(input)` | Set a goal: a new state of a state kind that nothing is in, its intention qualified active, and optionally a new state kind and the thing it is about, all or nothing. |
<!-- /api:goals -->

## Roles (`roles`)

A role is what a thing plays in a relation (driver, owner, part). This
area makes and finds role kinds, and answers which kinds may play a role.

<!-- api:roles -->
| Method | What it does |
|---|---|
| `createKind(data)` | Create a new role kind: `new > 1146 > supertype`, through `createKind` on ROLE (160170). |
| `getKinds()` | Get all subtypes (kinds) of ROLE. |
| `getPossiblePlayers(roleUid, options?)` | The kinds that can play a role (a 5343 grant, read by its phrase), each once, as `{ uid, name, category, roleUid }`. |
| `searchKinds(term, options?)` | Search role kinds by name. |
<!-- /api:roles -->

## Relations (`relations`)

The relation kinds themselves (is part of, is located in …): find them and
make new ones.

<!-- api:relations -->
| Method | What it does |
|---|---|
| `createKind(data)` | Create a new relation kind: `new > 1146 > supertype`, through `createKind` on RELATION (2850). |
| `getKinds()` | Get all subtypes (kinds) of RELATION. |
| `searchKinds(term, options?)` | Search relation kinds by name. |
<!-- /api:relations -->

## Names and definitions (`definitions`)

Changing what a thing is called or what it is: rename it, give it another
name (a synonym, an abbreviation, a code, in a language), move a kind
under another supertype, or classify an individual as another kind. A
move or a reclassification adds the new fact before it removes the old
one, and is refused if it would cut anything off from "anything", the
root. The Gellish library itself can't be changed this way.

<!-- api:definitions -->
| Method | What it does |
|---|---|
| `addAlias(uid, phrase, relationUid, languageUid?)` | Add another name: a synonym, abbreviation, code … by its relation. |
| `changeSupertype(kindUid, fromUid, toUid, definition?)` | Make `toUid` a supertype of a kind in place of `fromUid`. |
| `getSubtypes(kindUid)` | A kind's direct subtypes (`* > 1146 > kind`). |
| `reclassify(individualUid, fromKindUid, newKindUid)` | Classify an individual as `newKindUid` instead of `fromKindUid`. |
| `rename(uid, name)` | Give a kind or an individual a new name. |
<!-- /api:definitions -->

## Any relation (`facts`)

Relating two things by any relation the platform accepts, when no area
has a method for it. Specialization, classification, qualification and
naming have their own methods and are refused here.

<!-- api:facts -->
| Method | What it does |
|---|---|
| `relateTo(uid, relationUid, targetUid)` | Relate a thing to another by any relation: `uid > relationUid > targetUid`. |
<!-- /api:facts -->

## Units (`scales`)

The units of measure, for quantities.

<!-- api:scales -->
| Method | What it does |
|---|---|
| `getUOMs()` | Get all units of measure from the database |
| `searchUOMs(term, options?)` | Search units of measure by name |
<!-- /api:scales -->

## Collections (`collections`)

Where facts live. A person writes to their default collection and to the
collections they own; `list` marks which those are. `empty` and `drop`
refuse when something elsewhere still uses what the collection defines.

<!-- api:collections -->
| Method | What it does |
|---|---|
| `create(name, description?)` | Create a collection the caller owns. |
| `drop(collectionUid, options?)` | Delete a collection the caller owns, and its facts. |
| `empty(collectionUid, options?)` | Delete every fact in a collection the caller owns, keeping the collection. |
| `list()` | The collections the caller can see, each marked `isOwned`, `isDefault`, `isPublic` and `writable`. |
| `listWritableByMethods()` | The collections a method may write into: the default and the owned ones. |
| `references(collectionUid)` | Facts in other collections (among those the caller can see) that use things defined only in this one: what an empty or a drop would leave dangling. |
<!-- /api:collections -->

## Method runtime (`methods`)

The platform's methods directly: what a thing offers, a dry run of one
call or of a script of calls (later calls see what earlier ones made, and
nothing is written), and the commit of a reviewed script, all or nothing.
A commit is refused if anything changed since its dry run.

<!-- api:methods -->
| Method | What it does |
|---|---|
| `commitScript(steps, key, options?)` | Commit a script, all or nothing: the same steps that were dry-run, with the `key` that dry run answered. |
| `dryRun(entityUid, methodName, params?, options?)` | What a method would create and delete, its return values, and Submit's verdict (`validation`, report only), without writing anything. |
| `dryRunScript(steps, options?)` | Dry-run a script: its steps run in order as one run and nothing is written. |
| `listMethods(entityUid, options?)` | The methods an entity offers, inherited ones included, with their params and declared returns. |
<!-- /api:methods -->

## Modelling payloads (`modelling`)

The payloads of Relica's modelling forms (a new kind with its definition,
its aspects and values): preview the facts one would write, then submit
it with the preview's key.

<!-- api:modelling -->
| Method | What it does |
|---|---|
| `preview(model)` | The facts a payload would write, nothing written: `facts`, the payload's own `validation`, Submit's `factCheck`, and the `key` to submit it with. |
| `submit(model, previewKey?)` | Preview, check and write a payload in one batch, where its `meta.collection.uid` says. |
<!-- /api:modelling -->
