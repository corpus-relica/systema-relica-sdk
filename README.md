# Systema Relica SDK

A dual-architecture SDK for building semantic knowledge applications with Relica, grounded in Portal facts and a shared protocol.

**Version:** `v2.1.0`

`v2.1.0` removes app-supplied frontend scope config in `RelicaFrontendSDK`.
Session scope is token-derived and scoped JWTs are expected to include:

- `defaultCollectionId`
- `visibleCollections`
- `environmentId`

Frontend usage:

```typescript
const sdk = new RelicaFrontendSDK('http://localhost:4001', { token });
const session = sdk.getSessionContext();
```

## Overview

This SDK is a thin, typed layer over Portal's fact model. The backend SDK translates domain intent (create, relate, move, connect) into Portal fact operations and broadcasts state changes; the frontend SDK consumes those events and exposes rich semantic entities with domain methods.

The core idea: **facts are the source of truth**, and the SDK provides higher-level, domain-friendly operations so consumers don't hand-assemble facts.

Also important: `sdk.get...` returns **semantic entities**, not plain objects. These entities are proxies with **category-specific APIs** attached (for example, physical objects can `connect`, `addPart`, `putIn`, etc.). Treat them as rich objects, not raw JSON.

## Architecture

### Three Package System

1. **@corpus-relica/sdk-protocol** - Shared types and interfaces
   - EntityData, EntitySpec, EntityQuery types
   - Command/Event enums and interfaces
   - EntityProducer and EntityConsumer interfaces
   - Quintessential type constants

2. **@corpus-relica/sdk-backend** - Backend SDK (Producer)
   - Data layer with Portal API integration
   - Entity caching with TTL
   - Command execution and translation
   - WebSocket pub/sub for real-time updates

3. **@corpus-relica/sdk-frontend** - Frontend SDK (Consumer)
   - Rich semantic entity model with Proxy-based method resolution
   - Optimistic updates
   - Real-time WebSocket subscriptions
   - React Context and hooks ready

### Mental Model

- **Portal owns facts**: every domain operation reduces to "create/relate/unrelate" facts.
- **Backend = producer**: enforces auth, talks to Portal, emits events, owns data access.
- **Frontend = consumer**: holds local entity cache, exposes domain methods, does optimistic UI.
- **Protocol = contract**: shared types, commands, and event shapes between producer/consumer.

If something seems "extra" (like a pull spec), it usually exists to tell Portal which fields/relations to return so the SDK can hydrate rich entities.

## Installation

### From GitHub Packages (Recommended)

See [QUICKSTART.md](./QUICKSTART.md) for detailed setup instructions.

Quick steps:
1. Get GitHub Personal Access Token with `read:packages` permission
2. Configure `.npmrc` in your project
3. Install packages:

```bash
npm install @corpus-relica/sdk-protocol @corpus-relica/sdk-backend @corpus-relica/sdk-frontend
```

### Local Development

For SDK development or contributing:

```bash
yarn install
yarn build:all
```

## Usage

### Backend (NestJS Example)

```typescript
import { RelicaBackendSDK } from '@corpus-relica/sdk-backend';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';

// Initialize SDK
const sdk = new RelicaBackendSDK({
  portalClient: myPortalAdapter,
  cache: myCacheAdapter,
  pubsub: myPubSubAdapter
});

// Create entity
const event = await sdk.create(
  QuintessentialTypes.OCCURRENCE,
  { name: 'Team Meeting' }
);

// Get entities (optionally pass a pull spec to shape fields/relations)
const events = await sdk.getByKind({
  kindUid: QuintessentialTypes.OCCURRENCE,
  spec: {
    name: { _field: 'lh_object_name' }
  }
});
```

### Backend Auth Lifecycle API

Use the backend SDK auth facade for lifecycle flows:

```typescript
const sdk = new RelicaBackendSDK(portalClient, cacheAdapter, pubSubAdapter);

const login = await sdk.auth.login({ username, password });
const refreshed = await sdk.auth.refresh({ refresh_token: login.refresh_token! });

await sdk.auth.switchEnvironment({
  access_token: refreshed.access_token,
  environmentId: 'env-b',
  refresh_token: refreshed.refresh_token,
});

await sdk.auth.logout({
  access_token: refreshed.access_token,
  refresh_token: refreshed.refresh_token,
});
```

Avoid app-level auth lifecycle usage through `authenticateUser`, `logoutUser`, or generic auth proxy calls.

### Frontend (React Example)

```typescript
import { RelicaFrontendSDK } from '@corpus-relica/sdk-frontend';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';

// Initialize SDK
const sdk = new RelicaFrontendSDK('http://localhost:4001', {
  token: 'your-jwt-token'
});

// Query entities (SDK auto-subscribes to updates for loaded entities/kinds)
const events = await sdk.getByKind(QuintessentialTypes.OCCURRENCE);

// Listen for updates
sdk.onEntityUpdate((entity) => {
  console.log('Updated entity:', entity.getUid());
});

// Get entity with rich methods
const event = await sdk.get(uid);
console.log(event.name);
```

### Session Context API

```typescript
// Read SDK-managed scope
const session = sdk.getSessionContext();
const visibleCollections = sdk.getVisibleCollections();
const defaultCollectionId = sdk.getDefaultCollectionId();
const environmentId = sdk.getEnvironmentId();

// React to refresh/re-auth/switch-driven scope changes
const unsubscribe = sdk.onSessionContextChanged((next) => {
  console.log('Session context changed:', next);
});

// Switch environment through backend token re-issuance flow
await sdk.switchEnvironment('env-b');

// Update active default collection in current SDK session context
sdk.setDefaultCollectionId('1000000007');
```

### UIDs Are Text

From 7.0.0 every UID is text (`Uid`): digits such as `"730044"`, or for a
number `#` and its written value (`"#34E-1"` is 3.4). Pass UIDs as text,
compare them with `===` and order them with `compareUids`; never turn one
into a number. A number's UID follows from how it is written, so pass a
number as the text you mean (`"3.40"` and `"3.4"` are different numbers).
See CHANGELOG.md, 7.0.0, for moving from 6.x.

### Pull Specs (EntitySpec)

Portal's pull API only returns what you ask for. The SDK uses `EntitySpec` to shape fields and relations. Use this when you need related entities or non-default fields.

```typescript
const spec = {
  name: { _field: 'lh_object_name' },
  connections: {
    _via: 1726,
    _reverse: true,
    _array: true,
    name: { _field: 'lh_object_name' }
  }
};
```

## Development

### Build Individual Packages

```bash
yarn build:protocol   # Build protocol first (dependency)
yarn build:backend    # Then backend
yarn build:frontend   # Then frontend
```

### Clean Build Artifacts

```bash
yarn clean
```

## Documentation

- `docs/ARCHITECTURE.md` - Comprehensive architecture specification
- `docs/MIGRATION_GUIDE.md` - Migration guide with code comparison
- `docs/STATUS.md` - Implementation status and known issues
- `docs/SEMANTIC_API.md` - Portal primitives and domain operations
- `docs/SEMANTIC_API_EPIC.md` - Domain roadmap and phase status
- `docs/design-notes.md` - Rules for changing the SDK

## Contributing

Issues and discussion are welcome. Pull requests require a CLA — see [CONTRIBUTING.md](CONTRIBUTING.md). Before changing the code, read [docs/design-notes.md](docs/design-notes.md).

## License

[Apache License 2.0](LICENSE) © Ad Specmentis Foundation. See [NOTICE](NOTICE).

The Systema Relica platform itself is licensed under the [AGPL-3.0](https://github.com/corpus-relica/systema-relica). This client is permissively licensed so you can build applications on Relica under whatever terms you choose.
