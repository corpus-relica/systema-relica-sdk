describe('Frontend Package', () => {
  it('should pass smoke test', () => {
    expect(true).toBe(true);
  });

  it('should be able to import frontend SDK', async () => {
    const frontend = await import('../index');
    expect(frontend).toBeDefined();
    expect(frontend.RelicaFrontendSDK).toBeDefined();
  });
});
