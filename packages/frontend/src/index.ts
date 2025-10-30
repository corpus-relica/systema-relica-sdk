/**
 * @corpus-relica/sdk-frontend
 *
 * Frontend SDK for Relica - rich semantic entity model.
 */

// Core
export { RelicaFrontendSDK } from './core/frontend-sdk.js';
export type { FrontendSDKConfig } from './core/frontend-sdk.js';
export { SemanticEntity } from './core/semantic-entity.js';

// Re-export protocol types for convenience
export * from '@corpus-relica/sdk-protocol';
