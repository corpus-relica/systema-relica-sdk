# Semantic API Implementation Epic

**Epic Issue:** [#17 - Semantic API Implementation](https://github.com/corpus-relica/systema-relica-sdk/issues/17)

This document tracks the phased implementation of domain-specific operations across all Gellish quintessential types.

> **Reconciled 2026-06-09 (v3.8.0).** This document was originally written for the
> v1.x pull-spec architecture and went stale after the SDK was rewired onto the
> archivist **graph-borne method runtime**. The phase tables below have been
> updated to reflect what actually shipped — much of Phases 2–4 was delivered
> under different issue numbers than originally planned. See
> [Architecture Pivot](#architecture-pivot-method-runtime) for the story.

## Versioning Approach

Following the project's [Versioning Strategy](../CLAUDE.md#versioning-strategy):
- Each completed feature issue → MINOR version bump
- Bug fixes → PATCH version bump
- Phase completion → Announced in release notes (not encoded in version)

**Note:** The pre-assigned v1.x version targets in the original plan were
abandoned after the architecture pivot. Statuses below reference the issues
that actually delivered the functionality.

---

## Architecture Pivot: Method Runtime

Between v2.x and v3.0.0 the SDK's integration strategy changed fundamentally.
The original epic assumed client-side canonical Pull specs per quintessential
type. That approach was replaced by the archivist's **graph-borne method
runtime**: the SDK now calls `portal.invokeMethod(token, uid, methodName,
params)` for both reads and writes, and entity shape is determined server-side
by the resolution layer.

Key milestones:

| Issue / PR | What changed |
|------------|--------------|
| #137 / PR #138 | Rewired writes (entity creation, relation writes, aspect lifecycle, removals, `createEvent`) to `invokeMethod()` |
| #154 / PR #156 | Replaced hardcoded Pull specs with method-runtime resolution layer for reads |
| #163 (v3.0.0, **breaking**) | Removed hardcoded Pull specs entirely; resolution layer is the only read path |
| #170 (v3.6.0) | Re-introduced spec-driven reads as an explicit escape hatch: `sdk.pull(uid, spec)` |

The typed contract for the runtime lives in `packages/protocol/src/methods.ts`
(`method:invoke`, `method:list`, `method:resolve`).

Consequence for this epic: most remaining Phase 2–4 functionality was built
directly on the runtime under the #128–#174 issue stream rather than under the
originally-filed issues, which remain open on GitHub but are largely
**superseded**.

---

## Phases

### Phase 0: Foundation ✅

| Issue | Title | Status |
|-------|-------|--------|
| #18 | [F-1] Add missing relation UIDs to protocol | ✅ Done (v1.4.0) |
| #19 | [F-2] Create domain namespace structure in backend | ✅ Done (v1.4.0) |
| #20 | [F-3] Establish test infrastructure | ✅ Done (v1.4.0) |

---

### Phase 1: Physical Object ✅

| Issue | Title | Status |
|-------|-------|--------|
| #21 | [PO-1] Kind Definition Operations | ✅ Done (v1.4.0) |
| #22 | [PO-2] Instance Creation Operations | ✅ Done (v1.4.0) |
| #23 | [PO-3] Connection Operations | ✅ Done (v1.4.0) |
| #24 | [PO-4] Composition Operations | ✅ Done (v1.5.0) |
| #25 | [PO-5] Containment Operations | ✅ Done (v1.6.0) |
| #26 | [PO-6] Location Operations | ✅ Done (v1.7.0) |
| #27 | [PO-7] Frontend Behaviors | ✅ Done (v1.8.0) |

Post-phase enhancements: bidirectional relation traversal (#61, v1.9.0), kind
search via GEL query (#90), aspect lifecycle on physical objects (#84),
runtime `getStates()` accessor.

---

### Phase 2: Aspect — ✅ functionally complete (delivered via superseding issues)

| Issue | Original scope | Status |
|-------|----------------|--------|
| #28 | Kind Definition Operations | ✅ Done — `aspects.createKind`, `getKind(s)`, `searchKinds` |
| #29 | Qualitative values | ⤳ Superseded — qualification support via #93 (`getQualificationsForKind`, `isQualifiedAspect`), #130 (`findKindByQualification`), #129 (scalarKind defaults), #128 (ScalarKind constants) |
| #30 | Scales / UoM | ⤳ Superseded — `sdk.getUOMs()` with caching (#86), `scales.searchUOMs` via GEL query (#88) |
| #31 | Instance operations | ⤳ Superseded — `addAspect`/`removeAspect`/`getAspects` lifecycle (#84, rewired in #137), `getAspectsStructured` (#131) |
| #32 | Frontend behaviors | ⏸ Deferred by design — new runtime methods go on the backend SDK only; only `FrontendAspectOperations.getQualificationsForKind` exists |

---

### Phase 3: State — ✅ functionally complete (delivered via superseding issues)

| Issue | Original scope | Status |
|-------|----------------|--------|
| #33 | Kind Definition Operations | ⤳ Superseded — `states.getKinds`/`searchKinds` (#172, v3.7.0), `states.createKind` (#174, v3.8.0) |
| #34 | Instance operations | ⤳ Superseded — `enterState`/`transitionState`/`exitState` + `transitionStateAt` (#160, v3.3.0), aspect lifecycle on states (#159, v3.2.0) |
| #35 | Query operations | ⤳ Superseded — `getCauses`/`getEffects`/`relateCause`/`unrelateCause`, `getStateOccupant`, `getTransitionSuccessors`/`Predecessors` (#160/#161, v3.3.0–v3.4.0) |
| #36 | Frontend behaviors | ⏸ Deferred by design — `SemanticEntity` sync readers stay cache-only and name the backend method that reads fresh data |

---

### Phase 4: Occurrence — 🟡 mostly complete (delivered via superseding issues)

| Issue | Original scope | Status |
|-------|----------------|--------|
| #37 | [O-1] Kind Definition Operations | ⤳ Superseded — `occurrences.getKinds`/`searchKinds` (#172), `getKind`/`createKind`/`getByKind` |
| #38 | [O-2] Instance Creation Operations | ⤳ Superseded — `createOccurrence`, `createEvent` (rewired #145), `setOccurrencePeriod`/`Point`/`Begin`/`End` |
| #39 | [O-3] Participant Management | ⤳ Superseded — `add`/`remove`/`getParticipants`, `add`/`remove`/`getInvolvements` (#162, v3.5.0, **breaking**) |
| #40 | [O-4] Causality Relations | 🟡 Partial — causal reads/writes landed on the **states** domain (#161); occurrence-level causality not separately exposed |
| #41 | [O-5] Sequence and Ordering | 🟡 Partial — `getSuccessorOccurrences`/`getPredecessorOccurrences` temporocausal reads (#161); no dedicated sequencing writes beyond begin/end |
| #42 | [O-6] Frontend Behaviors | ⏸ Deferred by design — new runtime methods go on the backend SDK only, until an occurrence-centric client view needs one |

Known gotcha: archivist `getInvolvements` matches the exact relation UID, not
its subtype cone. For "all involvements" run one GEL query through
`queryExecute` (`? > 4767 > ?`, which includes the subtypes), or ask per
subtype; see `docs/design-notes.md`.

---

### Phase 5: Fact & Time — 🔴 not started (genuinely pending)

| Issue | Original scope | Status |
|-------|----------------|--------|
| #43 | [FA-1] Query Operations | 🔲 Pending — `FactOperations` is an empty stub (`domains/facts/fact-operations.ts`) |
| #44 | [FA-2] Lifecycle Operations | 🔲 Pending |
| #45 | [T-1] Temporal Query Support | 🔲 Pending — occurrence period/point accessors exist, but no general temporal query layer |

---

### Unplanned additions (beyond original epic scope)

| Issue | Feature | Version |
|-------|---------|---------|
| #158 | Temporocausal relation UIDs in protocol | v3.1.0 |
| #170 | Public spec-driven `sdk.pull(uid, spec)` escape hatch | v3.6.0 |
| #172 | Kind discovery across all six quintessential types; `sdk.roles` + `sdk.relations` namespaces scaffolded | v3.7.0 (**breaking**) |
| #174 | `createKind` on states, roles, relations | v3.8.0 |

The v2.x line was dominated by auth/multitenancy work outside this epic's
scope (#96–#119: scoped context, `withToken()`, token refresh, collection
internalization → v2.0.0).

---

## Progress Summary

| Phase | Domain | Status |
|-------|--------|--------|
| 0 | Foundation | ✅ Complete |
| 1 | Physical Object | ✅ Complete |
| 2 | Aspect | ✅ Functionally complete (frontend behaviors deferred by design) |
| 3 | State | ✅ Functionally complete (frontend behaviors deferred by design) |
| 4 | Occurrence | 🟡 Mostly complete (causality/sequencing partial; frontend deferred) |
| 5 | Fact & Time | 🔴 Not started |

**Remaining work for epic closure:** Phase 5 (#43–#45), plus a decision on
whether occurrence-level causality/sequencing (the open remainder of #40/#41)
is needed beyond what the states domain provides.

**Issue hygiene:** #29–#31, #33–#35, #37–#39 are still open on GitHub but
superseded — they should be closed with a pointer to the issues that delivered
the functionality. #32, #36, #42 should be closed-or-relabeled as
"deferred pending frontend UX evidence": new runtime methods go on the
backend SDK only until a client-side view needs one.
#27 shipped in v1.8.0 but was never closed on GitHub — close it.

---

## Version History

| Version | Date | Milestone |
|---------|------|-----------|
| v1.4.0 | 2026-01-07 | Foundation complete, Physical Object partial |
| v1.5.0 | 2026-01-18 | Physical Object composition |
| v1.6.0 | 2026-01-19 | Physical Object containment |
| v1.7.0 | 2026-01-19 | Physical Object location |
| v1.8.0 | 2026-01-20 | Physical Object frontend behaviors — Phase 1 complete |
| v1.9.0 | 2026-01-22 | Bidirectional relation traversal |
| v2.0.0 | 2026-02/03 | Auth/multitenancy epic (collection context internalized) — outside this epic |
| v2.x | 2026-03 | Method-runtime rewire (#137, #139, #142–#146, #154) |
| v3.0.0 | 2026-04-17 | **Breaking:** Pull specs removed; resolution layer is the only read path (#163) |
| v3.1.0–v3.4.0 | 2026-04-17 | Temporocausal protocol, state lifecycle, causal links (#158–#161) |
| v3.5.0 | 2026-04-17 | **Breaking:** atomic occurrence writes + involvement API (#162) |
| v3.6.0 | 2026-04-17 | Spec-driven `sdk.pull` escape hatch (#170) |
| v3.7.0 | 2026-04-18 | **Breaking:** kind discovery + roles/relations namespaces (#172) |
| v3.8.0 | 2026-04-18 | `createKind` on states/roles/relations (#174) |

Full details per release in [CHANGELOG.md](../CHANGELOG.md) (v3.0.0+) and
issue archives in `docs/dev/cc-archive/`.

---

## Notes

- Update this document as issues are completed or superseded
- See individual issue archives in `docs/dev/cc-archive/` for implementation details
- The original v1.x per-issue version targets are obsolete; do not resurrect them
