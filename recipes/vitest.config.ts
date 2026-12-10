import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const source = (path: string) => fileURLToPath(new URL(`../src/${path}`, import.meta.url));

// The recipes are tested against the library's source: `pnpm recipes:check`.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: {
    alias: [
      { find: 'rocket-state/react', replacement: source('react/index.ts') },
      { find: 'rocket-state/async', replacement: source('async/index.ts') },
      { find: 'rocket-state/reducer', replacement: source('reducer/index.ts') },
      { find: 'rocket-state/devtools', replacement: source('devtools/index.ts') },
      // (Whole names: `rocket-state/collections` would also match the start of the next one)
      { find: /^rocket-state\/collections$/, replacement: source('collections/index.ts') },
      {
        find: /^rocket-state\/collections\/react$/,
        replacement: source('collections/react/index.ts'),
      },
      { find: /^rocket-state$/, replacement: source('index.ts') },
    ],
  },
  test: {
    include: ['**/*.test.ts', '**/*.test.tsx'],
    exclude: ['**/node_modules/**'],
    environment: 'node',
  },
});
