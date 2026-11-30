import { configDefaults, defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aliases } from './vite.config.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    root,
    environment: 'node',
    setupFiles: [path.join(root, 'tests/setup.js')],
    clearMocks: true,
    restoreMocks: true,
    unstubGlobals: true,
    exclude: [...configDefaults.exclude, 'dist/**', '.stryker-tmp/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: 'coverage',
      reportOnFailure: true,
    },
  },
  resolve: { alias: aliases },
});
