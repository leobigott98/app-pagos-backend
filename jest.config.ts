import type { Config } from '@jest/types';

const config: Config.InitialOptions = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  verbose: true,
  moduleNameMapper: {
    '^@modules/(.*)$': '<rootDir>/src/modules/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1',
  },
  // Ignorar lo compilado y node_modules
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  // VARIABLES DE AMBIENTE DE PRUEBA:
  setupFiles: ['<rootDir>/jest.setup.ts'],
};

export default config;