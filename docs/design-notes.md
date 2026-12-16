# Design notes

Rules for changing the SDK that the code doesn't make obvious. Each one is
here because breaking it fails quietly: no type error, and often no failing
unit test. Where a test enforces a rule, the rule names it.

CLAUDE.md imports this file, and CONTRIBUTING.md links to it. A new rule of
this kind goes here, or into a test.

## Backend first

- **New runtime read and write methods go on the backend SDK only.** The
  frontend `SemanticEntity` readers stay synchronous and read only what a
  pull cached; each says so in its JSDoc and names the backend method that
  reads fresh data (for example the state behaviors' `getAspects()` in
  `packages/frontend/src/core/semantic-entity.ts` points at
  `sdk.states.getAspects()`). Apps make their fine-grained writes on the
  server, through `sdk.physicalObjectOps.*` and the other backend
  operations, and no browser calls them. The only frontend HTTP wrapper is
  `FrontendAspectOperations.getQualificationsForKind`. Don't add
  browser-callable routes or `Frontend*Operations` wrappers ahead of need;
  add one when a real client-side view needs it. The same holds for `pull`,
  which the frontend SDK doesn't expose.
- **Before wrapping a Portal read route in a new SDK method, check whether a
  GEL query already answers it.** `sdk.portal.queryExecute(token, query,
  { page, pageSize })` pages, returns `data.totalCount`, and `? > REL > ?`
  includes the relation's subtypes. If the query answers it, document the
  query (as CLAUDE.md's "Facts by Relation Kind" does) instead of adding a
  method.

## UIDs

- **A UID is text everywhere, from 7.0.0.** Every UID field and parameter is
  `Uid` (`type Uid = string`, `packages/protocol/src/uid.ts`): digits
  (`"730044"`) or a number's `#` UID (`"#34E-1"`). "No UID" is `null` or
  `undefined`, never `0`.
  - Compare UIDs with `===` and order them with `compareUids`. Never
    `Number()` a UID, compare one with `>`/`<`, or key a `Map`, `Set` or
    `Record` by number.
  - Put a UID in a URL only through `pathUid`, which encodes it: a bare `#`
    starts the URL's fragment and cuts the UID off. `path-uids.test.ts`, in
    the backend and in the frontend, fails on any other interpolation.
  - A number's UID and kind come from its written text (`numberUidOf`,
    `numberKindOf`, `numberTextFor` in `packages/protocol/src/numbers.ts`,
    copies of the platform's `@relica/types` functions: change them when
    the platform does). A number is never looked up by name.
  - Test fixtures use text UIDs too: a fixture with number UIDs passes
    checks that the live platform fails. The platform refuses a UID sent as
    a JSON number.

## How the platform answers

- **Methods are side-specific.** A kind is offered and sent only the methods
  wired to it as a kind (relation 1727), and an individual only its kind's
  methods for individuals (2069); a call on the wrong side is refused ("No
  method X for a kind …"). Methods also move between kinds: `connect` and
  `getConnected` live on connection assembly 340022, and `getEffects`,
  `getPeriod` and the involvement methods on occurrence 193671. Before
  wrapping or re-pointing a method, look it up in a running Portal's
  `GET /method/all` (`kindUid`, `wiringType`, `params`).
- **A method that creates something** may answer its UID as `entityUid` or
  only as `entities[0].model._uid` (states come back with
  `quintType: "relation"`). Read `entityUid ?? entities[0]?.model?._uid ??
  entities[0]?.uid`, as the occurrence operations do.
- **A remove's answer is `returnMap.removed`** (the facts it matched; `[]`
  when nothing matched), not `deletedFacts`, which lists more: for
  `removeAspect` also the aspect's 1225 and 5025 facts and its number's
  facts. `invokeRemove` and `removedFactsOf`
  (`packages/backend/src/domains/base/domain-operations.ts`) read `removed`.
- **`transitionState` writes 4671 (cause of the new state's begin) and 4672
  (cause of the old state's end) as well as 1922.** So after
  `states.unrelateCause(effect, cause)` the event still shows in
  `getCauses`; that is not a failed remove. Clear the other two with
  `occurrences.removeCauseBeginOf` and `removeCauseEndOf`.
- **`getInvolvements` matches exactly the relation it is given**, not its
  subtypes: asking for 4767 (is involved in) returns none of the facts
  stored under 5644 (participant), 4785 (input) or 4760 (concerned). Ask per
  subtype, or for every involvement run one GEL query through
  `queryExecute`: `? > 4767 > ?`, or `{occurrence} > 4767 > ?` for one
  occurrence (`=4767` would be exact again). Look a relation's UID up before
  using it: a UID that turns out to be a role makes Submit refuse the fact.
- **A GEL query of several statements answers only its last positive
  statement**; the earlier ones bind and filter its variables (Archivist's
  `processMultiStatementQuery`, `packages/archivist/src/query/GellishToSQLConverter.ts`
  in systema-relica). Put the statement whose facts you want last, as
  `getAbout` does: `?1.info > 1726 > ?2`, then `subject > 1273 > ?1.info`.
- **Some 2xx answers are `{ success: false, … }` and still not errors:**
  `/model/submit`'s `refused` and `uncertain`, and `/fact/unrelate`'s
  `matches` when several facts share the triple. `makeRequest`
  (`unwrapPortalBody`) marks every `success: false` as a failure and keeps
  the whole body in `data`, so a call with outcomes reads
  `response.data.outcome` before treating `!success` as an error (see
  `submitModel`).
- **`/method/invoke` ignores a `dryRun` flag and writes.** No single invoke
  is a dry run. To check a write without making it, send it as a one-step
  script to `/method/dry-run-script` (`sdk.methods.dryRunScript`).
- **A script dry run that Submit refuses still answers `ok: true`.** The
  refusal is `validation.valid: false` with one entry per refused fact in
  `validationErrors`, and there is no `failedStep`: `failedStep` is only a
  step that threw. Check both, as `runScript` does (it throws
  `ScriptRefusedError` with reason `invalid` for a refusal).

## Frontend

- **A failed command's rollback refetches nothing for a cached entity that
  isn't stale.** `executeCommand`'s catch calls `entity.refresh()`, which
  calls `sdk.get(uid)`, which answers from the cache; it only clears the
  `_optimistic` mark. A behavior that changes an entity optimistically
  restores that change itself on failure, as `removePart` restores its
  parts.

## Tests

- **The backend's Jest config has `bail: 1`:** a full run stops at the first
  failing suite. The integration suites (`src/__tests__/integration/`) log
  in to a running Portal and depend on its data, so one red integration
  suite hides every later result. For the unit picture run
  `npx jest --testPathIgnorePatterns='/integration/'`, then run integration
  suites one at a time.
- **`execute()` publishes every event twice**, on `entity:<uid>` and on
  `entity:all`, so a `TestPubSubAdapter`'s `publishedEvents` holds two
  copies per command. Assert through a `pubsub.subscribe('entity:<uid>', …)`
  handler instead.

## Releasing

- **The repo is Yarn-only.** `npm version <v> --workspaces` writes a
  `package-lock.json` at the root; `.gitignore` ignores it, and the
  public-files test fails if one is ever tracked. Refresh `yarn.lock` with
  `yarn install`, never `npm install`.
- **Build from clean for a release** (`yarn clean && yarn build:all`; the
  publish script does it). `tsc` doesn't delete the output of a deleted
  source file, and each package publishes its whole `dist`, so a stale file
  would ship.
- **Publish only through `scripts/publish.sh`** (`yarn publish:npm`, or
  `yarn publish:local` for a local Verdaccio). A scope mapping in an
  `.npmrc` (`@corpus-relica:registry=<url>`) outranks both
  `npm publish --registry <url>` and `publishConfig.registry`, so a plain
  publish can go to the wrong registry (a 409 over an existing version is
  the sign). The script points each package's `publishConfig.registry` at
  the target, passes `--@corpus-relica:registry=<url>` too, and puts the
  package.json files back afterwards, also on failure. Installing from
  Verdaccio needs the same scope flag. The whole release is in
  `docs/RELEASING.md`.

## Change these together

- **A new parameter on `PortalAPIClient`** (`core/backend-sdk.ts`) also goes
  into the refresh-wrapping client built in the constructor from
  `baseClient` (each entry calls `executePortalWithRefresh` and forwards
  every argument) and into the mock adapter's recording
  (`adapters/__mocks__/portal-adapter.mock.ts`). The base client's
  `toHaveBeenCalledWith` assertions (`auth-context.test.ts`,
  `primitives.test.ts`) then need one more trailing `undefined`.
- **The entity cache key** (`getCacheKey` in `core/backend-sdk.ts`) and the
  pattern of `InMemoryCacheAdapter.invalidate` (`adapters/cache-adapter.ts`)
  and of the integration suites' `TestCacheAdapter`
  (`__tests__/integration/test-setup.ts`) change together. Scoped keys end
  in `entity:{uid}`; an `invalidate` that misses them leaves every read after
  a write stale. `__tests__/cache-adapter.test.ts` pins a real scoped key;
  keep it doing so, since the unit tests' cache doubles match with
  `includes()` and wouldn't notice.
- **A backend method and `docs/SEMANTIC_API.md`.** Adding, removing or
  renaming a public method of a domain area (or of `IBackendSDK`), or
  changing the first sentence of its doc comment, changes the doc's method
  tables: run `yarn docs:api` (`scripts/api-doc.cjs`), which
  `__tests__/api-doc.test.ts` checks. That first sentence is the method's
  line in the table, so it says what the method does. A new area on
  `IBackendSDK` also needs its own section in the doc, with an
  `<!-- api:name --><!-- /api:name -->` pair where its table goes; the
  test names an area that has none.
