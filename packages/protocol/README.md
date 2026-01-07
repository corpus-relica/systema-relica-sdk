# @corpus-relica/sdk-protocol

Shared types, interfaces, and constants for the Relica SDK dual-architecture.

## Overview

This package provides the foundational protocol layer that enables communication between the backend SDK (data producer) and frontend SDK (data consumer). It defines:

- **Core Types**: `EntityData`, `EntitySpec`, `FactValue`
- **Commands**: `EntityCommand`, `EntityCommandType`
- **Events**: `EntityEvent`, `EntityEventType`
- **Interfaces**: `EntityProducer`, `EntityConsumer`
- **Quintessential Types**: Gellish category constants
- **Relation Constants**: Semantic relationship type UIDs

## Installation

```bash
npm install @corpus-relica/sdk-protocol
```

## Relation Constants

The protocol package exports typed relation constants that eliminate magic numbers and provide semantic clarity when working with the Relica knowledge graph.

### Importing Relations

```typescript
import {
  // Foundation
  IS_CLASSIFIED_AS,
  IS_SPECIALIZATION_OF,
  IS_CHANGED_INTO,

  // Physical Objects
  IS_PART_OF,
  IS_LOCATED_IN,
  IS_CONTAINED_IN,
  CONNECTED_TO,
  HAS_AS_ASPECT,

  // Aspects
  HAS_ON_SCALE_AS_VALUE,
  IS_QUALIFIED_AS,

  // Occurrences
  INVOLVEMENT_AS_PARTICIPANT,
  OCCURRENCE_DURING_PERIOD,

  // State
  IS_IN_STATE,

  // Intrinsic Properties
  HAS_AS_NAME,
  HAS_AS_DESCRIPTION,
} from '@corpus-relica/sdk-protocol';
```

### Foundation Relations

Used for ontology structure and entity lifecycle:

**IS_CLASSIFIED_AS (1225)**
```typescript
// Associates an individual with its kind/class
const tableEntity = await sdk.create({
  name: "Conference Table",
  _type: [IS_CLASSIFIED_AS, TABLE_KIND_UID]
});
```

**IS_SPECIALIZATION_OF (1146)**
```typescript
// Defines subtype relationships in taxonomy
// "Office Furniture" IS_SPECIALIZATION_OF "Furniture"
await sdk.relateEntities(officeFurnitureKind, IS_SPECIALIZATION_OF, furnitureKind);
```

**IS_CHANGED_INTO (1199)**
```typescript
// Tracks transformations and state succession
await sdk.relateEntities(draftDocUid, IS_CHANGED_INTO, finalDocUid);
```

### Physical Object Relations

**Semantic Distinctions:**

- **IS_PART_OF**: Structural component (wheel is part of car)
- **IS_CONTAINED_IN**: Spatial containment (book in box)
- **IS_LOCATED_IN**: Location reference (desk in office)
- **CONNECTED_TO**: Physical connection (pipe to pipe)

**IS_PART_OF (1190)**
```typescript
// Composition/assembly relationships
await sdk.relateEntities(wheelUid, IS_PART_OF, carUid);
```

**IS_LOCATED_IN (5138)**
```typescript
// Spatial location
await sdk.relateEntities(deskUid, IS_LOCATED_IN, officeUid);
```

**IS_CONTAINED_IN (4692)**
```typescript
// Physical containment
await sdk.relateEntities(documentUid, IS_CONTAINED_IN, cabinetUid);
```

**CONNECTED_TO (1487)**
```typescript
// Physical connections
await sdk.relateEntities(pipeAUid, CONNECTED_TO, pipeBUid);
```

**HAS_AS_ASPECT (1727)**
```typescript
// Associate entity with properties/characteristics
await sdk.relateEntities(tableUid, HAS_AS_ASPECT, widthAspectUid);
```

### Aspect Relations

**HAS_ON_SCALE_AS_VALUE (5025)**
```typescript
// Quantitative values with units
const spec = {
  width: {
    _via: HAS_AS_ASPECT,
    value: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: 'rh_object_name',
      _type: [1726, METER_UID]
    }
  }
};
```

**IS_QUALIFIED_AS (5020)**
```typescript
// Qualitative/categorical values
const colorSpec = {
  color: {
    _via: HAS_AS_ASPECT,
    qualification: {
      _via: IS_QUALIFIED_AS,
      _field: 'rh_object_name'
    }
  }
};
```

### Occurrence Relations

**INVOLVEMENT_AS_PARTICIPANT (5644)**
```typescript
// Link participants to events/processes
await sdk.relateEntities(meetingUid, INVOLVEMENT_AS_PARTICIPANT, userUid);
```

**OCCURRENCE_DURING_PERIOD (4872)**
```typescript
// Temporal bounds of occurrences
const eventSpec = {
  period: {
    _via: OCCURRENCE_DURING_PERIOD,
    start_point: { /* ... */ },
    end_point: { /* ... */ }
  }
};
```

### State Relations

**IS_IN_STATE (5448)**
```typescript
// Current state of entities
await sdk.relateEntities(taskUid, IS_IN_STATE, inProgressStateUid);
```

### Intrinsic Property Relations

**HAS_AS_NAME (5526)** and **HAS_AS_DESCRIPTION (5191)**

These are technically relations in Gellish but behave as intrinsic properties in the SDK. They're used internally by the backend SDK for entity naming operations.

```typescript
// Backend SDK uses these internally for setName/setDescription commands
// Frontend users typically work with the name/description fields directly
```

## Entity Specs

Relation constants are used in entity specs to define data shapes:

```typescript
import {
  EntitySpec,
  IS_CLASSIFIED_AS,
  HAS_AS_ASPECT,
  HAS_ON_SCALE_AS_VALUE,
  IS_LOCATED_IN,
} from '@corpus-relica/sdk-protocol';

const TABLE_SPEC: EntitySpec = {
  _type: [IS_CLASSIFIED_AS, TABLE_KIND_UID],
  name: { _field: 'lh_object_name' },
  location: { _via: IS_LOCATED_IN },
  dimensions: {
    _via: HAS_AS_ASPECT,
    width: {
      _via: HAS_ON_SCALE_AS_VALUE,
      _field: 'rh_object_name',
      _type: [1726, METER_UID]
    }
  }
};
```

## Type Safety

All relation constants use TypeScript's `as const` assertion for readonly type safety:

```typescript
export const IS_CLASSIFIED_AS = 1225 as const;
// Type: 1225 (literal type, not just 'number')
```

This enables:
- Compile-time validation of relation UIDs
- IDE autocomplete for available relations
- Prevention of accidental UID modification

## Gellish Methodology

Relations follow Gellish upper ontology semantics. Each constant includes comprehensive JSDoc documentation with:
- Semantic meaning
- Usage examples
- Distinctions from similar relations

Refer to individual constant documentation for detailed usage guidance.

## Related Packages

- **@corpus-relica/sdk-backend**: Data layer implementation using these constants
- **@corpus-relica/sdk-frontend**: Rich entity model consuming protocol types

## License

MIT
