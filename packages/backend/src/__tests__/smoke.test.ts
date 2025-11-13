import { createMockPortalClient } from './mocks/portal-client.mock';

describe('Backend Package', () => {
  it('should pass smoke test', () => {
    expect(true).toBe(true);
  });

  it('should be able to create mock Portal client', () => {
    const mockClient = createMockPortalClient();
    expect(mockClient).toBeDefined();
    expect(mockClient.modelPull).toBeDefined();
    expect(jest.isMockFunction(mockClient.modelPull)).toBe(true);
  });

  it('should be able to import backend SDK', async () => {
    const backend = await import('../index');
    expect(backend).toBeDefined();
    expect(backend.RelicaBackendSDK).toBeDefined();
  });
});
