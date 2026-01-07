/**
 * @corpus-relica/sdk-backend
 *
 * Backend SDK for Relica - data layer and command execution.
 */

// Core
export * from './core/backend-sdk';

// Domain (legacy)
export * from './domain';

// Domains (new namespace structure)
export * from './domains';

// Adapters
export * from './adapters/cache-adapter';
export * from './adapters/pubsub-adapter';
export * from './adapters/portal-client';

// Specs
export * from './specs/event-spec';
export * from './specs/physical-object-spec';
