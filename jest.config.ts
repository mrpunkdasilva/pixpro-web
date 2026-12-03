import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Config } from 'jest';

/**
 * US-026: metas por camada (ratchet). Os valores refletem a cobertura medida
 * em 2026-10-17 (suíte verde) com folga mínima — só podem subir à medida que
 * novos testes entram. Nunca reduzir para "passar o CI".
 */
const LAYER_TARGETS: Record<string, { statements: number; branches: number; functions: number; lines: number }> = {
  'src/app/core': { statements: 90, branches: 80, functions: 90, lines: 90 },
  'src/app/shared': { statements: 85, branches: 65, functions: 85, lines: 85 },
};

const hasSources = (directory: string): boolean => {
  const absolute = join(__dirname, directory);
  if (!existsSync(absolute)) {
    return false;
  }

  return readdirSync(absolute, { recursive: true, encoding: 'utf8' }).some(
    (entry: string) => entry.endsWith('.ts') && !entry.endsWith('.spec.ts'),
  );
};

/** Layer thresholds are only enforced for layers that already contain code. */
const layerThresholds = Object.fromEntries(
  Object.entries(LAYER_TARGETS)
    .filter(([directory]) => hasSources(directory))
    .map(([directory, thresholds]) => [`./${directory}/`, thresholds]),
);

const config: Config = {
  preset: 'jest-preset-angular',
  rootDir: __dirname,
  setupFilesAfterEnv: ['<rootDir>/test-setup.ts'],
  testEnvironment: 'jsdom',
  testMatch: ['<rootDir>/tests/unit/**/*.spec.ts', '<rootDir>/tests/component/**/*.spec.ts'],
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  moduleNameMapper: {
    '^@core/(.*)$': '<rootDir>/src/app/core/$1',
    '^@shared/(.*)$': '<rootDir>/src/app/shared/$1',
    '^@features/(.*)$': '<rootDir>/src/app/features/$1',
    '^@layout/(.*)$': '<rootDir>/src/app/layout/$1',
    '^@store/(.*)$': '<rootDir>/src/app/store/$1',
    '^@env$': '<rootDir>/src/environments/environment',
    '^@env/(.*)$': '<rootDir>/src/environments/$1',
  },
  transform: {
    '^.+\\.(ts|js|mjs|html|svg)$': [
      'jest-preset-angular',
      {
        tsconfig: '<rootDir>/tsconfig.spec.json',
        stringifyContentPathRegex: '\\.(html|svg)$',
      },
    ],
  },
  transformIgnorePatterns: ['node_modules/(?!.*\\.mjs$|@angular|rxjs|ngrx)'],
  reporters: process.env['CI'] ? ['default', ['jest-junit', { outputName: 'test-results.xml' }]] : ['default'],
  collectCoverageFrom: [
    'src/app/**/*.ts',
    '!src/app/**/*.spec.ts',
    '!src/app/**/*.d.ts',
    '!src/app/**/index.ts',
    '!src/main.ts',
    '!src/app/app.config.ts',
    '!src/app/app.routes.ts',
  ],
  coverageDirectory: '<rootDir>/coverage',
  coveragePathIgnorePatterns: ['/node_modules/', '/tests/'],
  coverageReporters: ['text-summary', 'lcov', 'json-summary', 'cobertura'],
  coverageThreshold: {
    global: {
      statements: 75,
      branches: 60,
      functions: 85,
      lines: 75,
    },
    ...layerThresholds,
  },
};

export default config;
