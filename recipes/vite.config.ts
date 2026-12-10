import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const source = (path: string) => fileURLToPath(new URL(`../src/${path}`, import.meta.url));

/**
 * Runs a React recipe from inside this repository, against the library's source:
 *
 *   pnpm exec vite --config recipes/vite.config.ts recipes/apps/react
 *
 * Outside the repository an app needs none of this: `npm install` and `npm run dev`.
 */
export default defineConfig({
  resolve: {
    alias: [
      { find: 'rocket-state/react', replacement: source('react/index.ts') },
      { find: 'rocket-state/async', replacement: source('async/index.ts') },
      { find: 'rocket-state/reducer', replacement: source('reducer/index.ts') },
      { find: 'rocket-state/devtools', replacement: source('devtools/index.ts') },
      { find: /^rocket-state$/, replacement: source('index.ts') },
    ],
  },
  esbuild: { jsx: 'automatic' },
});
