/** @type {import('jest').Config} */
const moduleNameMapper = {
  '^@app/contracts$': '<rootDir>/libs/contracts/src',
  '^@app/contracts/(.*)$': '<rootDir>/libs/contracts/src/$1',
  '^@app/common$': '<rootDir>/libs/common/src',
  '^@app/common/(.*)$': '<rootDir>/libs/common/src/$1',
};

const shared = {
  testEnvironment: 'node',
  moduleNameMapper,
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }],
  },
  clearMocks: true,
  restoreMocks: true,
};

/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      ...shared,
      displayName: 'unit',
      testMatch: ['<rootDir>/apps/**/*.spec.ts', '<rootDir>/libs/**/*.spec.ts'],
    },
    {
      ...shared,
      displayName: 'e2e',
      testMatch: ['<rootDir>/test/e2e/**/*.e2e-spec.ts'],
      testTimeout: 20_000,
    },
    {
      ...shared,
      displayName: 'integration',
      testMatch: ['<rootDir>/test/integration/**/*.int-spec.ts'],
      testTimeout: 60_000,
    },
  ],
  collectCoverageFrom: [
    'apps/**/*.ts',
    'libs/**/*.ts',
    '!apps/**/*.module.ts',
    '!apps/**/main.ts',
    '!libs/**/index.ts',
    '!**/*.spec.ts',
    '!**/*.e2e-spec.ts',
    '!**/*.int-spec.ts',
    '!**/dto/**',
  ],
  coverageDirectory: 'coverage',
};
