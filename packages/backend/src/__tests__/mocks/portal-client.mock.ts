import { PortalAPIClient } from '../../core/backend-sdk';

export function createMockPortalClient(): jest.Mocked<PortalAPIClient> {
  return {
    modelPull: jest.fn(),
    classified: jest.fn(),
    modelScaffold: jest.fn(),
    modelPersist: jest.fn(),
    deleteEntities: jest.fn(),
    relate: jest.fn(),
    unrelate: jest.fn(),
    submitBatch: jest.fn(),
    subtypes: jest.fn(),
  };
}
