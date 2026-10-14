# Project Lore

Non-obvious context for future sessions. Each entry: one-line rule, *why*.
Inclusion test: would a future session waste time, repeat a mistake, or
make a wrong choice without this?

## Invariants

- New SDK runtime read/write methods land on **backend only**; frontend `SemanticEntity` sync readers stay cache-only with a JSDoc note pointing at the backend method (precedent: `state.getAspects()` JSDoc at `packages/frontend/src/core/semantic-entity.ts:848-857`) — *why: discovered #161 — sightcone (`/home/marc/Relica/dev/sightcone`) drives all chat writes server-side via `session-director.ts:407-423` calling `sdk.physicalObjectOps.*` directly; browser never calls fine-grained methods. The only frontend HTTP wrapper today is `FrontendAspectOperations.getQualificationsForKind`. Don't preemptively add browser-callable HTTP routes / `Frontend*Operations` wrappers — wait for real client-side UX evidence (e.g. occurrence-centric views) before extending the frontend pattern.*

## Gotchas

- Archivist `invokeMethod` responses return newly-created entities as `response.data.entities[0].model._uid` (with `quintType: "relation"` for states), NOT `response.data.entityUid` — *why: discovered during #160 enterState integration; SDK now falls back through `entityUid ?? entities[0]?.model?._uid ?? entities[0]?.uid`. Any new SDK method that creates entities via the archivist runtime must handle both shapes.*
- Archivist `getInvolvements` parameterized query matches the **exact** `involvementRelUid` passed, NOT its subtype cone — querying `IS_INVOLVED_IN` (4767) will NOT return performer/subject/input subtype-mounted facts (5644 / 5478 / 5479). *Why: discovered in #162 while writing AC #5 "3-way coexistence" — expected the generic supertype view to return all three, got an empty result. Per-subtype queries work. Consumers needing "all involvements on an occurrence" must union queries across the subtype UIDs until archivist adds supertype-walk on parameterized reads.*
- `npm version <v> --workspaces` regenerates a stray `package-lock.json` at repo root — this repo is **Yarn-only** (lockfile deliberately dropped in f71fd0c) and it is NOT in `.gitignore`. *Why: discovered #177 — every release version bump must `rm -f package-lock.json` afterward or it gets accidentally committed, reintroducing the npm/yarn lockfile conflict CLAUDE.md warns about. Use `yarn install` to refresh `yarn.lock`, never `npm install`.*
- Backend `jest.config.js` has **`bail: 1`** — a full-suite run STOPS at the first failing suite, so one red LIVE integration suite (they log in against local Portal :2204 and are state-dependent) silently hides the rest of the results; run `--testPathIgnorePatterns='/integration/'` for the true unit picture, then integration suites individually. *Why: discovered #179 — the full run showed 6 of 51 suites and looked like a broad regression; the only failures were two pre-existing live-state suites, verified identical on clean main via stash.*
- Publishing to local Verdaccio: the `~/.npmrc` scope mapping `@corpus-relica:registry=https://npm.pkg.github.com` overrides BOTH `npm publish --registry <url>` and `package.json` `publishConfig.registry` — a "Verdaccio" publish silently goes to GitHub (surfacing as a 409 over the existing version). The working recipe is to temporarily swap each package's `publishConfig.registry` to `http://localhost:4873` AND pass the CLI scope flag `--@corpus-relica:registry=http://localhost:4873`, then restore the package.jsons. *Why: discovered #179 (3.10.0 release) — two publish attempts no-op'd against GitHub before the precedence chain was diagnosed.*
- Platform methods are **side-specific** (systema-relica#1304): a kind receives only methods wired to it by 1727, and an individual only its kind's 2069 individual methods; a wrong-side call is refused ("No method X for a kind…"). Mounts also move (#1302: `connect`/`getConnected` live on connection assembly 340022, `getEffects`/`getPeriod`/involvement on occurrence 193671). Before wrapping or re-pointing a method, check `GET /method/all` on local Portal (`kindUid` + `wiringType` + `params`) — *why: discovered #184 — 13 SDK ops broke by name-preserving remounts; the old SDK invoked removes on the 730044 kind with a fact UID, which the side check now refuses.*
- `execute()` publishes every event **twice** — once on `entity:<uid>`, once on `entity:all` (`publishEvent`) — so a `TestPubSubAdapter`'s `publishedEvents` holds two copies per command; assert on a `pubsub.subscribe('entity:<uid>', …)` handler instead — *why: discovered #184 writing #82's event assertions; `toHaveLength(1)` on publishedEvents failed with two identical UPDATED events.*

## Glossary

## Coupling

- Adding a parameter to `PortalAPIClient` (`core/backend-sdk.ts`) → also update the refresh-wrapping client (~L688), which forwards it, and the mock adapter's `args[N]` recording (`adapters/__mocks__/portal-adapter.mock.ts`). Then append a trailing `undefined` to the base-client `toHaveBeenCalledWith` assertions (`auth-context.test.ts`, `primitives.test.ts`). *Why: discovered #183. The wrapper always forwards every positional arg, so adding `options` to `invokeMethod` broke 5 unrelated assertions that only appeared after the domain-op migration.*

## Do-not-touch
