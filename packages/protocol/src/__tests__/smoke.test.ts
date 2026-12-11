import { ScalarKinds } from '../scalars';

describe('Protocol Package', () => {
  it('should pass smoke test', () => {
    expect(true).toBe(true);
  });

  it('should be able to import protocol types', () => {
    // This will fail at compile time if types are broken
    const testImport = async () => {
      const protocol = await import('../index');
      expect(protocol).toBeDefined();
    };
    return testImport();
  });

  it('should export ScalarKinds with correct RATIONAL_NUMBER UID', () => {
    expect(ScalarKinds).toBeDefined();
    expect(ScalarKinds.RATIONAL_NUMBER).toBe('928234');
  });
});
