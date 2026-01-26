module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/__tests__/**'
  ],
  // Integration test safety settings
  testTimeout: 15000,  // 15 second global timeout
  maxWorkers: 1,       // Run tests serially (no parallelization)
  bail: 1,             // Stop on first test failure
};
