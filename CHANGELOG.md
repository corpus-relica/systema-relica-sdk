# Changelog

All notable changes to the Systema Relica SDK packages.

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
