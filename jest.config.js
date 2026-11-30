export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/api/src', '<rootDir>/worker/src'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/?(*.)+(spec|test).ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  moduleFileExtensions: ['ts', 'js'],
  collectCoverageFrom: [
    'api/src/**/*.{ts,js}',
    'worker/src/**/*.{ts,js}',
    '!**/*.d.ts',
    '!**/node_modules/**',
  ],
};
