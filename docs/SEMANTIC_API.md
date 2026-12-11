# Semantic API - SDK Implementation Guide

This document defines the SDK API surface for semantic knowledge modeling based on Gellish Formal English methodology. The SDK provides domain-aware facades over Portal's fact operations.

---

## Architecture

```
Consumer App
    ↓
SDK (domain facades: Physical Object, Aspect, State, Occurrence)
    ↓
┌─────────────────────────────────────────────────────────────┐
│                    Portal (port 2204)                       │
│   • WebSocket Gateway (primary communication)               │
│   • REST Controllers (secondary)                            │
│   • JWT Authentication                                      │
└─────────────────────────────────────────────────────────────┘
    │
    ├──→ Archivist (port 3000) - Fact storage (PostgreSQL)
    ├──→ Clarity (port 3001) - Semantic object mapping
    └──→ Other services (Aperture, NOUS, Prism, Shutter)
```

The SDK owns semantic knowledge ("what does it mean to connect two physical objects") and translates that into fact creation via Portal's WebSocket/REST operations.

---

## 0) Portal Primitives - What Actually Exists

All SDK operations reduce to **fact operations** via Portal. There are no generic "expression" primitives.

### The Fact Model

All knowledge in Systema Relica is stored as **facts** - semantic triples with rich metadata:

```typescript
interface Fact {
  // === CORE TRIPLE (Required) ===
  fact_uid: Uid;           // Unique identifier for this fact
  lh_object_uid: Uid;      // Left-hand (subject) entity UID
  rel_type_uid: Uid;       // Relation type (predicate) UID
  rh_object_uid: Uid;      // Right-hand (object) entity UID

  // === DENORMALIZED NAMES ===
  lh_object_name?: string;    // Subject entity name
  rel_type_name?: string;     // Relation name
  rh_object_name?: string;    // Object entity name

  // === CONTEXT & ROLES ===
  lh_context_uid?: Uid;    // Context for left-hand entity
  lh_role_uid?: Uid;       // Role the subject plays
  rh_role_uid?: Uid;       // Role the object plays

  // === DEFINITIONS ===
  partial_definition?: string; // Short description
  full_definition?: string;    // Complete definition

  // === COLLECTION/DOMAIN ===
  collection_uid?: Uid;     // Which collection this belongs to
  collection_name?: string;

  // === MEASUREMENT ===
  uom_uid?: Uid;            // Unit of Measure UID
  uom_name?: string;

  // === METADATA ===
  author?: string;             // Creator of the fact
  approval_status?: string;    // 'proposed', 'accepted', etc.

  // === TEMPORAL ===
  effective_from?: string;     // When fact became effective
  latest_update?: string;      // Last modification
  validity_context_uid?: Uid;

  // === LIFECYCLE ===
  successor_uid?: Uid;      // If superseded, points to replacement
}
```

### Primary: WebSocket Operations

```typescript
// Connect to Portal WebSocket
const socket = io('ws://portal:2204');

// Create a fact
socket.emit('facts/submit-fact', {
  lh_object_uid: '123',
  rel_type_uid: '1146',
  rh_object_uid: '456',
  partial_definition: 'Pump is a specialization of Equipment'
});

// Delete a fact by triple
socket.emit('fact:unrelateByTriple', {
  lh_object_uid: '123',
  rel_type_uid: '1146',
  rh_object_uid: '456'
});

// Query hierarchy
socket.emit('fact:getSubtypesCone', { uid: '730044' });
socket.emit('fact:getSpecializationHierarchy', { uid: entityUid });
```

### Secondary: REST Operations

```typescript
// Create fact
POST /fact/relate
{
  lh_object_uid: Uid,
  rel_type_uid: Uid,
  rh_object_uid: Uid,
  partial_definition?: string,
  collection_uid?: Uid,
  // ... other Fact fields
}

// Delete fact by triple
POST /fact/unrelate
{ lh_object_uid, rel_type_uid, rh_object_uid }

// Batch create
POST /fact/submit-batch
{ facts: Fact[] }

// Fetch shaped data (Pull)
POST /model/pull
{ rootUid: Uid, spec: PullSpec }

// Transform object to facts (Push)
POST /model/scaffold
{ spec: PullSpec, payload: object }

POST /model/persist
{ facts: FactDraft[] }

// Hierarchy queries
GET /fact/subtypes-cone?uid=<id>
GET /concept/specialization-hierarchy/:uid
GET /fact/classified?uid=<id>&recursive=<bool>

// Search
GET /generalSearch/text?searchTerm=<term>&page=<n>&pageSize=<n>
```

### WebSocket Events (Subscribe for real-time updates)

```typescript
socket.on('fact:created', (fact) => { /* handle new fact */ });
socket.on('fact:updated', (fact) => { /* handle update */ });
socket.on('fact:deleted', (fact) => { /* handle deletion */ });
```

---

## Core Relation Type UIDs

These are **real, implemented** UIDs in Systema Relica:

```typescript
// packages/protocol/src/relations/core.ts
export const CORE_RELATIONS = {
  // Hierarchy
  IS_SPECIALIZATION_OF: '1146',    // Kind-to-Kind subtype
  IS_CLASSIFIED_AS: '1225',        // Individual-to-Kind classification
  ANYTHING: '730000',              // Root of all hierarchies

  // Aspects
  HAS_ASPECT: '1727',              // Individual possesses aspect
  CONCEPTUAL_POSSESSION: '2069',   // Kind defines possible aspects
  IS_ASPECT_OF: '2850',            // Aspect belongs to entity
  IS_QUANTIFIED_AS: '2044',        // Numerical quantification

  // Roles
  REQUIRES_ROLE_1: '5944',         // First role in relation (Gellish 2020; 4731 on 2012)
  REQUIRES_ROLE_2: '5945',         // Second role in relation (Gellish 2020; 4733 on 2012)
  CAN_HAVE_ROLE_AS: '5343',        // Kind can by definition play a role (Gellish 2020; 4714 on 2012)

  // Occurrences
  IS_INVOLVED_IN: '4767',          // Participation in occurrence

  // General
  IS_RELATED_TO: '5052',           // General hierarchical relation
  HAS_QUALIFICATION: '4703',       // Qualification relationship
} as const;
```

---

## 1) Physical Object

Physical objects are individual things with location in time and space - solid objects, persons, organizations, spaces, even fluids.

### Relation Type Constants

```typescript
// packages/protocol/src/relations/physical-object.ts
export const PHYSICAL_OBJECT_RELATIONS = {
  // These need to be looked up or defined in your Gellish dictionary
  CONNECTED_TO: /* lookup from dictionary */,
  IS_PART_OF: /* lookup from dictionary */,
  IS_CONTAINED_IN: /* lookup from dictionary */,
  IS_LOCATED_IN: /* lookup from dictionary */,

  // Core relations (known UIDs)
  IS_CLASSIFIED_AS: '1225',
  IS_SPECIALIZATION_OF: '1146',
} as const;
```

---

### 1A) Kinds

Users can create one level of subtypes below "physical object". These provide classification semantics.

**Backend SDK**

```typescript
// Query
const kinds = await sdk.physicalObjects.getKinds();
const kind = await sdk.physicalObjects.getKind(kindUid);

// Operation
const kind = await sdk.physicalObjects.createKind({
  name: "pump",
  description?: "A device for moving fluids"
});
```

**Portal Operation**

```typescript
// Via WebSocket
socket.emit('facts/submit-batch', {
  facts: [
    {
      lh_object_uid: <new-uid>,
      rel_type_uid: '1146',  // IS_SPECIALIZATION_OF
      rh_object_uid: PHYSICAL_OBJECT_KIND,
      lh_object_name: "pump",
      partial_definition: "A device for moving fluids"
    }
  ]
});

// Via REST
POST /fact/submit-batch
{
  facts: [{
    lh_object_uid: <new-uid>,
    rel_type_uid: '1146',
    rh_object_uid: PHYSICAL_OBJECT_KIND,
    lh_object_name: "pump",
    partial_definition: "A device for moving fluids"
  }]
}
```

---

### 1B) Instances

**Backend SDK**

```typescript
// Query
const object = await sdk.physicalObjects.get(uid);
const objects = await sdk.physicalObjects.getByKind(kindUid, { limit?, cursor? });

// Operation
const object = await sdk.physicalObjects.create({
  kindUid,
  name?: "Pump P-101",
  description?: "Main feed pump"
});
```

**Frontend SDK (Behavior Methods)**

Physical object instances inherit base entity behaviors. Classification-specific behaviors are registered against `PHYSICAL_OBJECT` in the behavior registry.

```typescript
const entity = useEntity(uid);
// Base behaviors available on all physical objects
entity.name        // reactive property
entity.description // reactive property
entity.taxonomy    // array of kind UIDs
```

**Portal Operation**

```typescript
// WebSocket
socket.emit('facts/submit-fact', {
  lh_object_uid: <new-uid>,
  rel_type_uid: '1225',  // IS_CLASSIFIED_AS
  rh_object_uid: kindUid,
  lh_object_name: "Pump P-101",
  partial_definition: "Main feed pump"
});

// REST
POST /fact/relate
{
  lh_object_uid: <new-uid>,
  rel_type_uid: '1225',
  rh_object_uid: <kindUid>,
  lh_object_name: "Pump P-101",
  partial_definition: "Main feed pump"
}
```

---

### 1C) Connection

Connections are symmetric relationships between physical objects. When A is connected to B, B is connected to A.

**Backend SDK**

```typescript
// Queries
const isConnected = await sdk.physicalObjects.areConnected(aUid, bUid);
// Returns: { connected: boolean, factUids?: Uid[] }

const connections = await sdk.physicalObjects.getConnections(uid, {
  depth?: 1,        // 1 = direct only, n = traverse n hops
  kindUid?: uid,    // filter connected objects by kind
});
// Returns: PhysicalObjectData[]

const mutual = await sdk.physicalObjects.getMutualConnections(aUid, bUid);
// Returns: PhysicalObjectData[] (intersection of connection networks)

// Operations
await sdk.physicalObjects.connect(aUid, bUid, {
  effectiveFrom?: ISO8601  // optional temporal context
});

await sdk.physicalObjects.connectNew(aUid, {
  kindUid,
  name?: "New connected object"
});
// Creates new object AND connects in single transaction

await sdk.physicalObjects.disconnect(aUid, bUid);
```

**Frontend SDK (Behavior Methods)**

```typescript
const pump = useEntity(pumpUid);

// Commands (optimistic update + backend sync)
await pump.connect(motorUid);
await pump.connectNew({ kindUid: MOTOR_KIND, name: "Motor M-101" });
await pump.disconnect(motorUid);

// Reactive queries via hooks
const connections = useConnections(pumpUid, { depth: 2 });
```

**Portal Operation**

Query - using Pull spec for traversal:
```typescript
POST /model/pull
{
  rootUid: <uid>,
  spec: {
    name: { _field: 'lh_object_name' },
    connections: {
      _via: CONNECTED_TO_UID,
      _array: true,
      name: { _field: 'rh_object_name' }
    }
  }
}
```

Create connection:
```typescript
// WebSocket
socket.emit('facts/submit-fact', {
  lh_object_uid: aUid,
  rel_type_uid: CONNECTED_TO_UID,
  rh_object_uid: bUid,
  effective_from: "2024-01-15"
});

// REST
POST /fact/relate
{
  lh_object_uid: <aUid>,
  rel_type_uid: CONNECTED_TO_UID,
  rh_object_uid: <bUid>,
  effective_from: "2024-01-15"
}
```

Delete connection:
```typescript
// WebSocket
socket.emit('fact:unrelateByTriple', {
  lh_object_uid: aUid,
  rel_type_uid: CONNECTED_TO_UID,
  rh_object_uid: bUid
});

// REST
POST /fact/unrelate
{
  lh_object_uid: <aUid>,
  rel_type_uid: CONNECTED_TO_UID,
  rh_object_uid: <bUid>
}
```

---

### 1D) Composition (Part-Whole)

Composition is asymmetric: parts belong to wholes. A part can belong to multiple wholes (shared components).

**Backend SDK**

```typescript
// Queries
const isPartOf = await sdk.physicalObjects.isPartOf(partUid, wholeUid);
// Returns: { isPartOf: boolean, factUids?: Uid[] }

const parts = await sdk.physicalObjects.getParts(wholeUid, {
  depth?: 1,        // 1 = direct parts, n = recursive to n levels, -1 = full tree
  kindUid?: uid,    // filter parts by kind
});
// Returns: PhysicalObjectData[] (flat list with parentUid for tree reconstruction)

const wholes = await sdk.physicalObjects.getWholes(partUid, {
  depth?: 1,
});
// Returns: PhysicalObjectData[]

const sharedWholes = await sdk.physicalObjects.getSharedWholes(aUid, bUid);
// Returns: PhysicalObjectData[] (wholes that contain both a and b as parts)

// Operations
await sdk.physicalObjects.makePartOf(partUid, wholeUid);

await sdk.physicalObjects.makePartOfNew(partUid, {
  kindUid,
  name?: "New assembly"
});
// Creates new whole AND adds part in single transaction

await sdk.physicalObjects.addPart(wholeUid, partUid);
// Semantic inverse of makePartOf, same underlying fact

await sdk.physicalObjects.addNewPart(wholeUid, {
  kindUid,
  name?: "New component"
});

await sdk.physicalObjects.removePart(wholeUid, partUid);
```

**Frontend SDK (Behavior Methods)**

```typescript
const impeller = useEntity(impellerUid);
const pump = useEntity(pumpUid);

// From part's perspective
await impeller.makePartOf(pumpUid);
await impeller.removeFromWhole(pumpUid);

// From whole's perspective
await pump.addPart(impellerUid);
await pump.addNewPart({ kindUid: SEAL_KIND, name: "Seal S-1" });
await pump.removePart(impellerUid);

// Reactive queries
const parts = useParts(pumpUid, { depth: -1 });  // full tree
const wholes = useWholes(impellerUid);
```

**Portal Operation**

Query - recursive parts via related-subtypes-cone:
```typescript
// WebSocket
socket.emit('fact:getRelatedSubtypesCone', {
  lh_object_uid: wholeUid,
  rel_type_uid: IS_PART_OF_UID
});

// REST
GET /fact/related-subtypes-cone?lh_object_uid=<wholeUid>&rel_type_uid=<IS_PART_OF_UID>
```

Create composition:
```typescript
socket.emit('facts/submit-fact', {
  lh_object_uid: partUid,
  rel_type_uid: IS_PART_OF_UID,
  rh_object_uid: wholeUid
});
```

---

### 1E) Containment

Containment is spatial enclosure. Unlike composition, containment is typically exclusive - an object is usually in one container at a time (though the model doesn't enforce this).

**Backend SDK**

```typescript
// Queries
const contains = await sdk.physicalObjects.contains(containerUid, itemUid);
// Returns: { contains: boolean, factUids?: Uid[] }

const contents = await sdk.physicalObjects.getContents(containerUid, {
  depth?: 1,
  kindUid?: uid,
});
// Returns: PhysicalObjectData[]

const containers = await sdk.physicalObjects.getContainers(itemUid, {
  depth?: 1,
});
// Returns: PhysicalObjectData[]

const coLocated = await sdk.physicalObjects.getCoLocated(containerUid, aUid, bUid);
// Returns: boolean (are a and b in the same container?)

// Operations
await sdk.physicalObjects.putIn(containerUid, itemUid);

await sdk.physicalObjects.putInNew(containerUid, {
  kindUid,
  name?: "New item"
});

await sdk.physicalObjects.putInto(itemUid, containerUid);
// Semantic inverse of putIn

await sdk.physicalObjects.takeOut(containerUid, itemUid);
```

**Frontend SDK (Behavior Methods)**

```typescript
const room = useEntity(roomUid);
const equipment = useEntity(equipmentUid);

// From container's perspective
await room.putIn(equipmentUid);
await room.putInNew({ kindUid: DESK_KIND, name: "Desk D-1" });
await room.takeOut(equipmentUid);

// From item's perspective
await equipment.putInto(roomUid);
await equipment.removeFrom(roomUid);

// Reactive queries
const contents = useContents(roomUid, { depth: 2 });
const containers = useContainers(equipmentUid);
```

**Portal Operation**

Same pattern as composition with `IS_CONTAINED_IN` relation type UID.

---

### 1F) Relative Location

Location establishes a spatial reference relationship. An object is located "in" or "at" another object that serves as a reference frame. Unlike containment, this is purely referential - it doesn't imply physical enclosure.

**Backend SDK**

```typescript
// Queries
const isLocatedIn = await sdk.physicalObjects.isLocatedIn(objectUid, locatorUid);
// Returns: { located: boolean, factUids?: Uid[] }

const location = await sdk.physicalObjects.getLocation(objectUid);
// Returns: PhysicalObjectData | null (the locator)

const locatedHere = await sdk.physicalObjects.getLocatedIn(locatorUid, {
  depth?: 1,
  kindUid?: uid,
});
// Returns: PhysicalObjectData[] (things using this as location reference)

// Operations
await sdk.physicalObjects.locate(objectUid, locatorUid);

await sdk.physicalObjects.locateInNew(objectUid, {
  kindUid,
  name?: "New location"
});

await sdk.physicalObjects.unlocate(objectUid);
// Removes location reference
```

**Frontend SDK (Behavior Methods)**

```typescript
const equipment = useEntity(equipmentUid);

await equipment.locate(buildingUid);
await equipment.locateInNew({ kindUid: ZONE_KIND, name: "Zone A" });
await equipment.unlocate();

// Reactive
const location = useLocation(equipmentUid);
const locatedHere = useLocatedIn(buildingUid);
```

**Portal Operation**

Same pattern with `IS_LOCATED_IN` relation type UID.

---

## 2) Aspect

Aspects are individual things possessed by physical objects or states. The fundamental split is **properties** (quantified on a scale) versus **qualities** (qualified by a qualitative value).

### Relation Type Constants

```typescript
// packages/protocol/src/relations/aspect.ts
export const ASPECT_RELATIONS = {
  HAS_ASPECT: '1727',              // Individual possesses aspect
  CONCEPTUAL_POSSESSION: '2069',   // Kind defines possible aspects
  IS_ASPECT_OF: '2850',            // Aspect belongs to entity
  IS_QUANTIFIED_AS: '2044',        // Numerical quantification
  // These may need lookup from dictionary:
  IS_QUALIFIED_AS: /* lookup */,
  ON_SCALE: /* lookup */,
} as const;
```

---

### 2A) Kinds

Users create subtypes of property or quality. These are the kinds of aspects things can have.

**Backend SDK**

```typescript
// Queries
const aspectKinds = await sdk.aspects.getKinds();
const propertyKinds = await sdk.aspects.getPropertyKinds();
const qualityKinds = await sdk.aspects.getQualityKinds();
const kind = await sdk.aspects.getKind(kindUid);

// Operations
const propertyKind = await sdk.aspects.createPropertyKind({
  name: "diameter",
  description?: "The width of a circular cross-section"
});

const qualityKind = await sdk.aspects.createQualityKind({
  name: "color",
  description?: "The visual appearance based on light reflection"
});
```

**Portal Operation**

```typescript
socket.emit('facts/submit-fact', {
  lh_object_uid: <new-uid>,
  rel_type_uid: '1146',  // IS_SPECIALIZATION_OF
  rh_object_uid: PROPERTY_KIND,  // or QUALITY_KIND
  lh_object_name: "diameter",
  partial_definition: "The width of a circular cross-section"
});
```

---

### 2B) Qualitative Values

For qualities, users create the set of allowed values.

**Backend SDK**

```typescript
// Query
const values = await sdk.aspects.getQualitativeValues(qualityKindUid);

// Operation
const value = await sdk.aspects.createQualitativeValue(qualityKindUid, {
  name: "red",
  description?: "A color in the long-wavelength range"
});
```

**Portal Operation**

```typescript
socket.emit('facts/submit-fact', {
  lh_object_uid: <new-uid>,
  rel_type_uid: IS_QUALITATIVE_VALUE_OF,
  rh_object_uid: qualityKindUid,
  lh_object_name: "red",
  partial_definition: "A color in the long-wavelength range"
});
```

---

### 2C) Scales (Units of Measure)

Base scales are provided (mm, m, kg, degC, etc.). Users can extend if needed.

**Backend SDK**

```typescript
// Queries
const scales = await sdk.scales.getAll();
const scale = await sdk.scales.get(scaleUid);

// Operation
const scale = await sdk.scales.create({
  name: "parts per million",
  symbol?: "ppm",
  description?: "Concentration measurement"
});
```

---

### 2D) Instances

Aspects are possessed by physical objects or by states (temporal parts). When possessed by a state, the aspect is only valid during that state's period.

**Backend SDK**

```typescript
// Queries
const aspect = await sdk.aspects.get(aspectUid);
// Returns: { uid, kind, possessor, value, scale?, ... }

const possessor = await sdk.aspects.getPossessor(aspectUid);
// Returns: PhysicalObjectData | StateData

// Get aspects of a physical object
const aspects = await sdk.physicalObjects.getAspects(objectUid, {
  includeStates?: false,    // include aspects from states
  at?: ISO8601,             // point-in-time resolution
  kindUid?: uid,            // filter by aspect kind
});

const properties = await sdk.physicalObjects.getProperties(objectUid);
const qualities = await sdk.physicalObjects.getQualities(objectUid);

// Get aspects of a state
const stateAspects = await sdk.states.getAspects(stateUid);

// Operations - on physical objects
await sdk.physicalObjects.addProperty(objectUid, {
  propertyKindUid,
  value: 100,
  scaleUid,
});

await sdk.physicalObjects.addQuality(objectUid, {
  qualityKindUid,
  qualitativeValueUid,
});

// Operations - on states
await sdk.states.addProperty(stateUid, {
  propertyKindUid,
  value: 100,
  scaleUid,
});

await sdk.states.addQuality(stateUid, {
  qualityKindUid,
  qualitativeValueUid,
});

// Modify aspect
await sdk.aspects.setValue(aspectUid, {
  value?: number,
  qualitativeValueUid?: uid,
});

// Remove aspect
await sdk.aspects.remove(aspectUid);
```

**Frontend SDK (Behavior Methods)**

```typescript
const pump = useEntity(pumpUid);

// Add aspects
await pump.addProperty({
  propertyKindUid: DIAMETER_KIND,
  value: 100,
  scaleUid: MILLIMETER_SCALE
});

await pump.addQuality({
  qualityKindUid: COLOR_KIND,
  qualitativeValueUid: RED_VALUE
});

// Reactive queries
const aspects = useAspects(pumpUid);
const properties = useProperties(pumpUid);
const qualities = useQualities(pumpUid);

// Point-in-time resolution
const historicalAspects = useAspects(pumpUid, { at: "2024-01-15T00:00:00Z" });
```

**Portal Operation - Aspect Possession Pattern**

Creating a property requires multiple facts:

```typescript
// Batch submit via REST
POST /fact/submit-batch
{
  facts: [
    // 1. Object possesses the aspect instance
    {
      lh_object_uid: objectUid,
      rel_type_uid: '1727',  // HAS_ASPECT
      rh_object_uid: <new-aspect-uid>
    },
    // 2. Aspect instance is classified as the property kind
    {
      lh_object_uid: <new-aspect-uid>,
      rel_type_uid: '1225',  // IS_CLASSIFIED_AS
      rh_object_uid: propertyKindUid
    },
    // 3. Aspect is quantified with value and UOM
    {
      lh_object_uid: <new-aspect-uid>,
      rel_type_uid: '2044',  // IS_QUANTIFIED_AS
      rh_object_uid: '100',  // or use rh_object_name for the value
      uom_uid: MILLIMETER_UID,
      uom_name: "mm"
    }
  ]
}
```

---

## 3) Role

In Gellish Formal English, every relation type defines required roles by definition. When you assert "impeller I-1 is a part of pump P-1", the roles (part, whole) are implicit in the relation type.

**MVP Approach**: Roles remain implicit. The fixed set of supported relation types (composition, connection, containment, location, involvement in occurrences) have known role structures handled internally by the SDK.

### Role-Related UIDs (for reference)

```typescript
export const ROLE_RELATIONS = {
  REQUIRES_ROLE_1: '5944',         // First role in relation (Gellish 2020; 4731 on 2012)
  REQUIRES_ROLE_2: '5945',         // Second role in relation (Gellish 2020; 4733 on 2012)
  CAN_HAVE_ROLE_AS: '5343',        // Kind can by definition play a role (Gellish 2020; 4714 on 2012)
} as const;
```

**Post-MVP**: Explicit role modeling becomes relevant for:
- User-defined relation types where the system must dynamically understand role requirements
- Complex constraints on what kinds of things can play which roles in which contexts

```typescript
// Future API sketch (not MVP)
const roleRequirements = await sdk.relationTypes.getRoles(relTypeUid);
// Returns: [{ roleKind, requiredKinds[], cardinality }]

await sdk.relationTypes.create({
  name: "is mentor of",
  roles: [
    { name: "mentor", requiredKinds: [PERSON_KIND], cardinality: "one" },
    { name: "mentee", requiredKinds: [PERSON_KIND], cardinality: "many" }
  ]
});
```

---

## 4) Fact

In Gellish, every assertion is a fact - an individual relation instance with its own UID and contextual metadata. The domain endpoints (physical object, aspect, etc.) are the primary interface for creating facts. The Fact API provides cross-cutting inspection and lifecycle management.

Each fact carries contextual metadata: author, timestamp, approval_status, validity period.

**Note**: The `intention` field (statement/question/denial) exists in the schema but is rarely used. Use `approval_status` for workflow states.

### Approval Status Values

```typescript
export const APPROVAL_STATUS = {
  PROPOSED: 'proposed',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  DELETED: 'deleted',
} as const;
```

---

### 4A) Queries

**Backend SDK**

```typescript
// Get full fact
const fact = await sdk.facts.get(factUid);
// Returns full Fact object with all metadata

// Query by relation type
const compositionFacts = await sdk.facts.getByRelationType(IS_PART_OF, {
  limit?, cursor?
});

// Query by entity involvement
const facts = await sdk.facts.getInvolving(entityUid, {
  relationType?: uid,
  role?: "subject" | "object" | "any",
  limit?, cursor?
});

// Get all facts about an entity
const allFacts = await sdk.facts.getAllRelated(entityUid);
```

**Frontend SDK**

```typescript
// Reactive fact inspection
const facts = useFacts({ involves: entityUid });
```

**Portal Operation**

```typescript
// WebSocket
socket.emit('fact:get', { uid: factUid });
socket.emit('fact:getAllRelated', { uid: entityUid });

// REST
GET /model/:uid  // Returns semantic model with facts
```

---

### 4B) Lifecycle Operations

**Backend SDK**

```typescript
// Change approval status
await sdk.facts.setStatus(factUid, 'accepted');
await sdk.facts.setStatus(factUid, 'deleted');

// Set validity period
await sdk.facts.setValidity(factUid, {
  effectiveFrom?: ISO8601,
  latestUpdate?: ISO8601,
});

// Replace fact (marks old with successor_uid, creates new)
const newFact = await sdk.facts.replace(factUid, {
  // new fact values - same structure as original
  rh_object_uid?: newValue,
});
```

**Portal Operation**

Update fact:
```typescript
// WebSocket
socket.emit('fact:update', {
  fact_uid: factUid,
  approval_status: 'accepted'
});

// REST
POST /fact/relate  // with existing fact_uid to update
```

---

## 5) State

States are situations that last for some time. A physical object "in a state" creates a temporal part - the aspects and relations of that temporal part are only valid during the state's period. Static states persist unchanged; dynamic states (occurrences) involve change and are covered in section 6.

### Relation Type Constants

```typescript
// packages/protocol/src/relations/state.ts
// These need to be looked up from the Gellish dictionary
export const STATE_RELATIONS = {
  IS_IN_STATE: /* lookup */,
  HAS_PERIOD: /* lookup */,
  IS_CHANGED_INTO: /* lookup */,
  FOLLOWS: /* lookup */,
  PRECEDES: /* lookup */,
} as const;
```

---

### 5A) Kinds

Users can create one level of subtypes below "state" to classify the states objects can be in.

**Backend SDK**

```typescript
// Queries
const stateKinds = await sdk.states.getKinds();
const stateKind = await sdk.states.getKind(kindUid);

// Operation
const stateKind = await sdk.states.createKind({
  name: "operational",
  description?: "The object is functioning normally"
});
```

---

### 5B) Instances

**Backend SDK**

```typescript
// Queries
const state = await sdk.states.get(stateUid);
// Returns: {
//   uid, kind, subject (physical object),
//   period: { start?, end? },
//   aspects: AspectData[],
//   predecessor?, successor?
// }

// States of a physical object
const states = await sdk.physicalObjects.getStates(objectUid, {
  kindUid?: uid,          // filter by state kind
  at?: ISO8601,           // active at this point
  during?: { start, end }, // overlapping this period
});

// Current state
const currentState = await sdk.physicalObjects.getCurrentState(objectUid, {
  kindUid?: uid,
});

// State sequence
const successor = await sdk.states.getSuccessor(stateUid);
const predecessor = await sdk.states.getPredecessor(stateUid);

// Find states
const states = await sdk.states.find({
  kindUid?: uid,
  subjectUid?: uid,
  during?: { start, end },
});

// Operations
const state = await sdk.physicalObjects.enterState(objectUid, {
  stateKindUid,
  startsAt?: ISO8601,
  description?: string,
});

await sdk.states.end(stateUid, {
  endsAt?: ISO8601,  // defaults to now
});

// Transition: end one state, begin another, link them
const newState = await sdk.states.transition(fromStateUid, {
  toStateKindUid,
  at?: ISO8601,
});

// Add aspects to state (see section 2D)
await sdk.states.addProperty(stateUid, { ... });
await sdk.states.addQuality(stateUid, { ... });
```

**Frontend SDK (Behavior Methods)**

```typescript
const pump = useEntity(pumpUid);

// Enter states
await pump.enterState({
  stateKindUid: OPERATIONAL_STATE,
  startsAt: "2024-01-15T08:00:00Z"
});

// Reactive queries
const states = useStates(pumpUid);
const currentState = useCurrentState(pumpUid);

// State entity methods
const state = useEntity(stateUid);
await state.end();
await state.transitionTo(MAINTENANCE_STATE);
await state.addProperty({ ... });
```

**Portal Operation**

Enter state (batch of facts):
```typescript
POST /fact/submit-batch
{
  facts: [
    {
      lh_object_uid: objectUid,
      rel_type_uid: IS_IN_STATE,
      rh_object_uid: <new-state-uid>,
      effective_from: "2024-01-15"
    },
    {
      lh_object_uid: <new-state-uid>,
      rel_type_uid: '1225',  // IS_CLASSIFIED_AS
      rh_object_uid: stateKindUid
    }
  ]
}
```

---

## 6) Occurrence

Occurrences are dynamic states - situations where change happens. Activities, processes, events. They have duration, participants, and crucially they cause states to begin and end.

Occurrences are subtypes of states, so everything valid for states applies. The occurrence API adds participant/involvement semantics and causality.

### Relation Type Constants

```typescript
// packages/protocol/src/relations/occurrence.ts
export const OCCURRENCE_RELATIONS = {
  IS_INVOLVED_IN: '4767',          // Participation in occurrence (known UID)
  // These need lookup from dictionary:
  PLAYS_ROLE_IN: /* lookup */,
  CAUSES_BEGIN_OF: /* lookup */,
  CAUSES_END_OF: /* lookup */,
  IS_TRIGGERED_BY: /* lookup */,
  FOLLOWS_AFTER: /* lookup */,
} as const;
```

---

### 6A) Kinds

Users can create one level of subtypes below "occurrence" to classify what kinds of things can happen.

**Backend SDK**

```typescript
// Queries
const occurrenceKinds = await sdk.occurrences.getKinds();
const kind = await sdk.occurrences.getKind(kindUid);

// Operation
const kind = await sdk.occurrences.createKind({
  name: "meeting",
  description?: "A gathering of people for discussion"
});
```

---

### 6B) Instances

**Backend SDK**

```typescript
// Queries
const occurrence = await sdk.occurrences.get(occUid);
// Returns: {
//   uid, kind,
//   period: { start?, end? },
//   participants: PhysicalObjectData[],
//   effects: { begun: StateData[], ended: StateData[] },
//   triggers: OccurrenceData[],
//   sequence: { predecessor?, successor? }
// }

// Find occurrences
const occurrences = await sdk.occurrences.find({
  kindUid?: uid,
  participantUid?: uid,
  during?: { start, end },
});

// Participants
const participants = await sdk.occurrences.getParticipants(occUid);

// Causal effects
const effects = await sdk.occurrences.getEffects(occUid);
// Returns: { begun: StateData[], ended: StateData[] }

// Triggers/causes
const triggers = await sdk.occurrences.getTriggers(occUid);

// Sequence queries
const isAfter = await sdk.occurrences.isAfter(aUid, bUid);
// Returns: { after: boolean, gap?: { value, scale } }

const timeline = await sdk.occurrences.getTimeline(occUid);
// Returns: { start, end, participants, sequence, effects }

// Operations
const occurrence = await sdk.occurrences.create({
  occurrenceKindUid,
  startTime?: ISO8601,
  endTime?: ISO8601,
  participants?: UID[],
});

await sdk.occurrences.addParticipant(occUid, playerUid);

await sdk.occurrences.removeParticipant(occUid, playerUid);

// Sequence
await sdk.occurrences.setSequence(aUid, bUid, {
  relationship: "after",  // a comes after b
  gap?: { value: 30, scaleUid: MINUTE_SCALE },  // negative = overlap
});

// Causality
await sdk.occurrences.setTrigger(occUid, triggerOccUid);

await sdk.occurrences.causesBeginState(occUid, {
  stateUid?: uid,                    // existing state
  newState?: { subjectUid, stateKindUid },  // or create new
  at?: ISO8601,
});

await sdk.occurrences.causesEndState(occUid, {
  stateUid,
  at?: ISO8601,
});
```

**Frontend SDK (Behavior Methods)**

```typescript
const meeting = useEntity(meetingUid);

// Participant management
await meeting.addParticipant(personUid);
await meeting.removeParticipant(personUid);

// Causality
await meeting.causesBeginState({
  newState: { subjectUid: projectUid, stateKindUid: ACTIVE_STATE }
});

// Reactive queries
const participants = useParticipants(meetingUid);
const timeline = useTimeline(meetingUid);

// Physical object perspective
const person = useEntity(personUid);
const involvements = useInvolvements(personUid);  // occurrences they're in
```

**Portal Operation**

Create occurrence with participants:
```typescript
POST /fact/submit-batch
{
  facts: [
    {
      lh_object_uid: <new-occ-uid>,
      rel_type_uid: '1225',  // IS_CLASSIFIED_AS
      rh_object_uid: occurrenceKindUid,
      effective_from: "2024-01-15T09:00:00",
      latest_update: "2024-01-15T10:00:00"
    },
    {
      lh_object_uid: participant1Uid,
      rel_type_uid: '4767',  // IS_INVOLVED_IN
      rh_object_uid: <new-occ-uid>
    },
    {
      lh_object_uid: participant2Uid,
      rel_type_uid: '4767',  // IS_INVOLVED_IN
      rh_object_uid: <new-occ-uid>
    }
  ]
}
```

---

## 7) Time

MVP time is simple: Use ISO 8601 strings and the fact's temporal fields.

### Temporal Fields in Facts

```typescript
interface TemporalFields {
  effective_from?: string;     // ISO 8601 - when fact became effective
  latest_update?: string;      // ISO 8601 - last modification
  validity_context_uid?: Uid;   // Context where fact is valid
}
```

**Backend SDK**

```typescript
// Queries
const point = await sdk.time.resolve("2025-12-15T12:34:56Z");
// Returns existing point entity or creates canonical one

// Most temporal queries work through fact fields
const states = await sdk.physicalObjects.getStates(objectUid, {
  at: "2024-01-15T00:00:00Z"  // SDK filters by effective_from/latest_update
});
```

**Frontend SDK**

```typescript
// Temporal queries use ISO strings; SDK resolves internally
const aspects = useAspects(pumpUid, { at: "2024-01-15T00:00:00Z" });
const states = useStates(pumpUid, { during: { start: "2024-01-01", end: "2024-12-31" } });
```

---

## Summary: MVP Knowledge Layer

The MVP supports one level of user-defined subtypes for:

| Base Kind | User Creates | Examples |
|-----------|--------------|----------|
| Physical Object | Subtypes | person, pump, room, document |
| State | Subtypes | operational, under-maintenance, occupied |
| Occurrence | Subtypes | meeting, repair, inspection |
| Property (aspect) | Subtypes | diameter, temperature, mass |
| Quality (aspect) | Subtypes + Values | color -> red, blue; shape -> cylindrical |
| Scale | Extensions | user-defined units if base set insufficient |

Relation types and roles remain fixed. The semantic richness comes from classifying individuals against user-defined kinds.

---

## Portal Capabilities Used

| Capability | Portal Operation | Notes |
|------------|------------------|-------|
| Create fact | `POST /fact/relate` or WS `facts/submit-fact` | Single fact creation |
| Batch create | `POST /fact/submit-batch` | Multiple facts in transaction |
| Delete fact | `POST /fact/unrelate` or WS `fact:unrelateByTriple` | By triple |
| Fetch shaped data | `POST /model/pull` | Pull specification |
| Transform to facts | `POST /model/scaffold` + `POST /model/persist` | Push system |
| Hierarchy queries | `GET /fact/subtypes-cone` | Recursive subtypes |
| Classification | `GET /fact/classified` | Instances of a kind |
| Search | `GET /generalSearch/text` | Full-text search |

---

## SDK Implementation Patterns

### Backend: Domain Namespace Pattern

```typescript
// packages/backend/src/core/backend-sdk.ts
export class RelicaBackendSDK {
  readonly physicalObjects: PhysicalObjectOperations;
  readonly aspects: AspectOperations;
  readonly states: StateOperations;
  readonly occurrences: OccurrenceOperations;
  readonly facts: FactOperations;
  readonly scales: ScaleOperations;

  constructor(private portal: PortalClient) {
    this.physicalObjects = new PhysicalObjectOperations(portal);
    this.aspects = new AspectOperations(portal);
    // ...
  }
}
```

### Portal Client (WebSocket + REST)

```typescript
// packages/backend/src/portal/client.ts
export class PortalClient {
  private socket: Socket;
  private baseUrl: string;

  // WebSocket operations (primary)
  async emit<T>(action: string, data: any): Promise<T> {
    return new Promise((resolve, reject) => {
      this.socket.emit(action, data, (response) => {
        if (response.error) reject(response.error);
        else resolve(response.data);
      });
    });
  }

  // REST operations (secondary)
  async post<T>(path: string, data: any): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return response.json();
  }

  // Fact operations
  async createFact(fact: Partial<Fact>): Promise<Fact> {
    return this.emit('facts/submit-fact', fact);
  }

  async deleteFact(triple: { lh_object_uid: Uid; rel_type_uid: Uid; rh_object_uid: Uid }): Promise<void> {
    return this.emit('fact:unrelateByTriple', triple);
  }

  async pull(rootUid: Uid, spec: PullSpec): Promise<any> {
    return this.post('/model/pull', { rootUid, spec });
  }
}
```

### Frontend: Behavior Registry Pattern

```typescript
// packages/frontend/src/behaviors/index.ts
import { PHYSICAL_OBJECT, STATE, OCCURRENCE } from '@corpus-relica/sdk-protocol';

behaviorRegistry.register(PHYSICAL_OBJECT, physicalObjectBehaviors);
behaviorRegistry.register(STATE, stateBehaviors);
behaviorRegistry.register(OCCURRENCE, occurrenceBehaviors);
// Occurrence inherits state behaviors through taxonomy
```

### Example: SDK Method Implementation

```typescript
// packages/backend/src/domains/physical-object.ts
export class PhysicalObjectOperations {
  constructor(private portal: PortalClient) {}

  async connect(aUid: Uid, bUid: Uid, options?: { effectiveFrom?: string }): Promise<{ factUid: Uid }> {
    // SDK knows the semantic meaning: construct the correct fact
    const fact = await this.portal.createFact({
      lh_object_uid: aUid,
      rel_type_uid: PHYSICAL_OBJECT_RELATIONS.CONNECTED_TO,
      rh_object_uid: bUid,
      effective_from: options?.effectiveFrom,
    });

    return { factUid: fact.fact_uid };
  }

  async disconnect(aUid: Uid, bUid: Uid): Promise<void> {
    await this.portal.deleteFact({
      lh_object_uid: aUid,
      rel_type_uid: PHYSICAL_OBJECT_RELATIONS.CONNECTED_TO,
      rh_object_uid: bUid,
    });
  }
}
```

### Command/Event Flow

```
Frontend                    Backend                     Portal
   |                           |                           |
   |-- command(CONNECT) ------>|                           |
   |                           |-- WS: facts/submit-fact ->|
   |                           |<-- fact:created ----------|
   |<-- event(UPDATED) --------|                           |
   |                           |                           |
```

---

## Appendix: Key WebSocket Actions Reference

### Fact Actions

```typescript
// Create/Submit
'facts/submit-fact'      // Create validated fact
'facts/submit-batch'     // Create batch of facts
'fact:update'            // Update existing fact

// Delete
'fact:unrelateByTriple'  // Delete by subject-predicate-object

// Query
'fact:get'               // Get fact by UID
'fact:getAllRelated'     // Get all facts involving entity
'fact:getSubtypes'       // Direct child kinds
'fact:getSubtypesCone'   // All descendants
'fact:getSpecializationHierarchy'  // Ancestors
'fact:getClassified'     // Instances of a kind
'fact:getRelatedSubtypesCone'      // Traverse relation + hierarchy
```

### Events (Subscribe for real-time)

```typescript
'fact:created'           // Fact was created
'fact:updated'           // Fact was updated
'fact:deleted'           // Fact was deleted
```
