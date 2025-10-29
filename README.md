# Systema Relica SDK

A dual-architecture SDK for building semantic knowledge applications with Relica.

## Overview

This SDK provides a modern, scalable approach to semantic entity management with real-time collaboration. It uses a command/event pattern to separate backend data operations from frontend entity representation.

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

// Get entities
const events = await sdk.getByKind({
  kindUid: QuintessentialTypes.OCCURRENCE
});
```

### Frontend (React Example)

```typescript
import { RelicaFrontendSDK } from '@corpus-relica/sdk-frontend';
import { QuintessentialTypes } from '@corpus-relica/sdk-protocol';

// Initialize SDK
const sdk = new RelicaFrontendSDK({
  backendUrl: 'http://localhost:4001',
  token: 'your-jwt-token'
});

// Subscribe to entities
sdk.subscribeToKind(QuintessentialTypes.OCCURRENCE);

// Listen for updates
sdk.on('entity:created', (entity) => {
  console.log('New entity:', entity);
});

// Get entity with rich methods
const event = await sdk.getEntity(uid);
console.log(event.name); // Property access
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

## License

UNLICENSED - Private use only
