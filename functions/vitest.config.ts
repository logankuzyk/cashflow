import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Plugin } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

function resolveSrcJsToTs(): Plugin {
  return {
    enforce: 'pre',
    name: 'resolve-src-js-to-ts',
    resolveId(source) {
      if (source.startsWith('@src/') && source.endsWith('.js')) {
        const inner = source.slice('@src/'.length, -'.js'.length);
        return path.resolve(root, 'src', `${inner}.ts`);
      }
    },
  };
}

const sharedPlugins = [resolveSrcJsToTs(), tsconfigPaths()];

export default defineConfig({
  plugins: sharedPlugins,
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/__tests__/**', 'src/index.ts'],
      thresholds: {
        'src/services/**': {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80,
        },
        'src/schemas/**': {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90,
        },
      },
    },
    projects: [
      {
        plugins: sharedPlugins,
        test: {
          name: 'unit',
          include: ['src/__tests__/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        plugins: sharedPlugins,
        test: {
          name: 'integration',
          include: ['src/__tests__/integration/**/*.test.ts'],
          environment: 'node',
          pool: 'forks',
          poolOptions: {
            forks: {
              singleFork: true,
            },
          },
        },
      },
      {
        plugins: sharedPlugins,
        test: {
          name: 'critical',
          include: ['src/__tests__/critical/**/*.test.ts'],
          environment: 'node',
          pool: 'forks',
          poolOptions: {
            forks: {
              singleFork: true,
            },
          },
        },
      },
      {
        plugins: sharedPlugins,
        test: {
          name: 'rules',
          include: ['src/__tests__/rules/**/*.test.ts'],
          environment: 'node',
          pool: 'forks',
          poolOptions: {
            forks: {
              singleFork: true,
            },
          },
        },
      },
    ],
  },
});
