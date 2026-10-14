/**
 * @corpus-relica/sdk-backend
 *
 * Backend SDK for Relica - data layer and command execution.
 */

// Core
export * from './core/backend-sdk';

// Re-export shared types for convenience
export {
  UnitOfMeasure,
  AuthenticationError,
  MethodInvokeError,
  MethodRuntimeUnavailableError,
  PortalRequestError,
  FactRefusal,
  DuplicateFact,
  MethodInvokeOptions,
  RemoveResult,
} from '@corpus-relica/sdk-protocol';

// Domains
export * from './domains';

// Adapters
export * from './adapters/cache-adapter';
export * from './adapters/pubsub-adapter';
export * from './adapters/portal-client';
