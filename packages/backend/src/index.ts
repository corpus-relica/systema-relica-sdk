/**
 * @corpus-relica/sdk-backend
 *
 * Backend SDK for Relica - data layer and command execution.
 */

// Core
export * from './core/backend-sdk';

// Domains
export * from './domains';

// Adapters
export * from './adapters/cache-adapter';
export * from './adapters/pubsub-adapter';
export * from './adapters/portal-client';

// Specs
export * from './specs/event-spec';
export * from './specs/occurrence-spec';
export * from './specs/physical-object-spec';
export * from './specs/role-spec';
export * from './specs/relation-spec';
export * from './specs/state-spec';
