# Project Lore

Non-obvious context for future sessions. Each entry: one-line rule, *why*.
Inclusion test: would a future session waste time, repeat a mistake, or
make a wrong choice without this?

## Invariants

## Gotchas

- Archivist `invokeMethod` responses return newly-created entities as `response.data.entities[0].model._uid` (with `quintType: "relation"` for states), NOT `response.data.entityUid` — *why: discovered during #160 enterState integration; SDK now falls back through `entityUid ?? entities[0]?.model?._uid ?? entities[0]?.uid`. Any new SDK method that creates entities via the archivist runtime must handle both shapes.*

## Glossary

## Coupling

## Do-not-touch
