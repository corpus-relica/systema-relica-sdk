/**
 * @corpus-relica/sdk-backend
 *
 * Backend SDK for Relica - data layer and command execution.
 */

// Core
export * from './core/backend-sdk';

// Re-export shared types for convenience
export { UnitOfMeasure, AuthenticationError } from '@corpus-relica/sdk-protocol';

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
