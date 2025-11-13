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
});
