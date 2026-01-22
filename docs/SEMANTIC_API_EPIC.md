# Semantic API Implementation Epic

**Epic Issue:** [#17 - Semantic API Implementation](https://github.com/corpus-relica/systema-relica-sdk/issues/17)

This document tracks the phased implementation of domain-specific operations across all Gellish quintessential types.

## Versioning Approach

Following the project's [Versioning Strategy](../CLAUDE.md#versioning-strategy):
- Each completed feature issue → MINOR version bump
- Bug fixes → PATCH version bump (e.g., v1.5.1, v1.5.2)
- Phase completion → Announced in release notes (not encoded in version)

**Note:** Version numbers below are pre-assigned targets. Patch releases for bug fixes may occur between any versions.

## Phases

### Phase 0: Foundation
Establish infrastructure for domain operations.

| Issue | Title | Status | Version |
|-------|-------|--------|---------|
| #18 | [F-1] Add missing relation UIDs to protocol | ✅ Done | v1.4.0 |
| #19 | [F-2] Create domain namespace structure in backend | ✅ Done | v1.4.0 |
| #20 | [F-3] Establish test infrastructure | ✅ Done | v1.4.0 |

**Phase 0 Complete:** v1.4.0

---

### Phase 1: Physical Object
Spatial, structural, and compositional operations for physical entities.

| Issue | Title | Status | Version |
|-------|-------|--------|---------|
| #21 | [PO-1] Kind Definition Operations | ✅ Done | v1.4.0 |
| #22 | [PO-2] Instance Creation Operations | ✅ Done | v1.4.0 |
| #23 | [PO-3] Connection Operations | ✅ Done | v1.4.0 |
| #24 | [PO-4] Composition Operations | ✅ Done | v1.5.0 |
| #25 | [PO-5] Containment Operations | ✅ Done | v1.6.0 |
| #26 | [PO-6] Location Operations | ✅ Done | v1.7.0 |
| #27 | [PO-7] Frontend Behaviors | ✅ Done | v1.8.0 |

**Phase 1 Complete:** v1.8.0

---

### Phase 2: Aspect
Properties, qualities, measurements, and units of measure.

| Issue | Title | Status | Version |
|-------|-------|--------|---------|
| #28 | [A-1] Kind Definition Operations | 🔲 Pending | v1.9.0 |
| #29 | [A-2] Instance Creation Operations | 🔲 Pending | v1.10.0 |
| #30 | [A-3] Value Operations (Scales/UoM) | 🔲 Pending | v1.11.0 |
| #31 | [A-4] Unit of Measure Support | 🔲 Pending | v1.12.0 |
| #32 | [A-5] Frontend Behaviors | 🔲 Pending | v1.13.0 |

**Phase 2 Complete:** v1.13.0

---

### Phase 3: State
State definitions, instances, and transitions.

| Issue | Title | Status | Version |
|-------|-------|--------|---------|
| #33 | [S-1] Kind Definition Operations | 🔲 Pending | v1.14.0 |
| #34 | [S-2] Instance Creation Operations | 🔲 Pending | v1.15.0 |
| #35 | [S-3] Transition Operations | 🔲 Pending | v1.16.0 |
| #36 | [S-4] Frontend Behaviors | 🔲 Pending | v1.17.0 |

**Phase 3 Complete:** v1.17.0

---

### Phase 4: Occurrence
Events, processes, participants, and temporal sequencing.

| Issue | Title | Status | Version |
|-------|-------|--------|---------|
| #37 | [O-1] Kind Definition Operations | 🔲 Pending | v1.18.0 |
| #38 | [O-2] Instance Creation Operations | 🔲 Pending | v1.19.0 |
| #39 | [O-3] Participant Management | 🔲 Pending | v1.20.0 |
| #40 | [O-4] Causality Relations | 🔲 Pending | v1.21.0 |
| #41 | [O-5] Sequence and Ordering | 🔲 Pending | v1.22.0 |
| #42 | [O-6] Frontend Behaviors | 🔲 Pending | v1.23.0 |

**Phase 4 Complete:** v1.23.0

---

### Phase 5: Fact & Time
Core fact operations and temporal query support.

| Issue | Title | Status | Version |
|-------|-------|--------|---------|
| #43 | [FA-1] Query Operations | 🔲 Pending | v1.24.0 |
| #44 | [FA-2] Lifecycle Operations | 🔲 Pending | v1.25.0 |
| #45 | [T-1] Temporal Query Support | 🔲 Pending | v1.26.0 |

**Phase 5 Complete:** v1.26.0

---

## Progress Summary

| Phase | Domain | Issues | Completed | Target Version |
|-------|--------|--------|-----------|----------------|
| 0 | Foundation | 3 | 3 | v1.4.0 ✅ |
| 1 | Physical Object | 7 | 7 | v1.4.0 → v1.8.0 ✅ |
| 2 | Aspect | 5 | 0 | v1.9.0 → v1.13.0 |
| 3 | State | 4 | 0 | v1.14.0 → v1.17.0 |
| 4 | Occurrence | 6 | 0 | v1.18.0 → v1.23.0 |
| 5 | Fact & Time | 3 | 0 | v1.24.0 → v1.26.0 |

**Total:** 28 issues | **Epic Complete:** v1.26.0

---

## Version History

| Version | Date | Milestone |
|---------|------|-----------|
| v1.4.0 | 2026-01-07 | Foundation complete, Physical Object partial (kinds, instances, connections) |
| v1.5.0 | 2026-01-18 | Physical Object composition operations |
| v1.6.0 | 2026-01-19 | Physical Object containment operations |
| v1.7.0 | 2026-01-19 | Physical Object location operations |
| v1.8.0 | 2026-01-20 | Physical Object frontend behaviors - Phase 1 complete |
| v1.9.0 | 2026-01-22 | Bidirectional relation traversal enhancement (Physical Object) |

---

## Notes

- Update this document as issues are completed
- Patch versions (v1.x.1, v1.x.2) will occur as needed for bug fixes
- See individual issue archives in `docs/dev/cc-archive/` for implementation details
- If issues are added/removed, re-sequence version numbers accordingly
