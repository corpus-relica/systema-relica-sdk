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
  LOCATION_IN_TIME,
  HAS_AS_START_POINT,
  HAS_AS_END_POINT,

  // Involvement
  IS_INVOLVED_IN,

  // Causal
  HAS_AS_CAUSE,
  HAS_AS_CAUSE_OF_BEGIN,
  HAS_AS_CAUSE_OF_END,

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
      _type: ['1726', METER_UID]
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
    start_point: { _via: HAS_AS_START_POINT, /* ... */ },
    end_point: { _via: HAS_AS_END_POINT, /* ... */ }
  }
};
```

**LOCATION_IN_TIME (4800)**
```typescript
// Umbrella for temporal anchoring — parent of OCCURRENCE_DURING_PERIOD (4872)
// and the point-in-time relation (1785). Use this to query across the whole
// family when the specific temporal shape isn't known.
```

**HAS_AS_START_POINT (1384) / HAS_AS_END_POINT (1281)**
```typescript
// Delimit the bounds of a period referenced via OCCURRENCE_DURING_PERIOD
await sdk.relateEntities(periodUid, HAS_AS_START_POINT, startPointUid);
await sdk.relateEntities(periodUid, HAS_AS_END_POINT, endPointUid);
```

### Involvement Relations

**IS_INVOLVED_IN (4767)**
```typescript
// Umbrella for entity involvement in an occurrence — parent of
// INVOLVEMENT_AS_PARTICIPANT (5644). Prefer the more specific specialization
// when the role is known; use this umbrella for reads that span the family.
```

### Causal Relations

Used to record why an occurrence or state transition happened.

**HAS_AS_CAUSE (1922)**
```typescript
// Generic causal link between two occurrences or states
await sdk.relateEntities(pumpFailureUid, HAS_AS_CAUSE, pressureSpikeUid);
```

**HAS_AS_CAUSE_OF_BEGIN (4671) / HAS_AS_CAUSE_OF_END (4672)**
```typescript
// Transition-specific causal links — pair with IS_CHANGED_INTO to record
// which event started or ended a state in the temporocausal model
await sdk.relateEntities(runningStateUid, HAS_AS_CAUSE_OF_BEGIN, startEventUid);
await sdk.relateEntities(runningStateUid, HAS_AS_CAUSE_OF_END, stopEventUid);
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

Entity shapes are determined server-side by the archivist's resolution layer
based on entity taxonomy — consumers don't pass `EntitySpec` values to
`sdk.get(uid)`. The `EntitySpec` type remains exported so that adapter-layer
callers of `portal.modelPull` (internal domain helpers) can type bespoke
multi-hop pulls. Relation constants are still the vocabulary for describing
those pulls when they're needed.

## UIDs Are Text

Every relation and kind constant is text, as every UID is from 7.0.0:

```typescript
export const IS_CLASSIFIED_AS = '1225' as const;
// Type: '1225' (a literal type, not just string)
```

Compare UIDs with `===` and order them with `compareUids`; never turn one
into a number (a number's own UID is `#` and its written value, such as
`'#34E-1'` for 3.4).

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

Apache License 2.0
