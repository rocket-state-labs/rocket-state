// The runner of the hero's captures (`node docs/scripts/capture-hero-scenes.mjs`): each
// `<library>.capture.tsx` plays the two stories in jsdom against a real MCP server and
// writes its fixture. Not part of `pnpm test`: a capture writes files, a test does not.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

export default defineConfig({
  root: repoRoot,
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    // A capture imports the package as an app does; here it is the source
    alias: [
      {
        find: /^rocket-state\/adapters\/(.+)$/,
        replacement: join(repoRoot, 'src/adapters/$1/index.ts'),
      },
      {
        find: /^rocket-state\/(react|devtools|async|adapters)$/,
        replacement: join(repoRoot, 'src/$1/index.ts'),
      },
      { find: /^rocket-state$/, replacement: join(repoRoot, 'src/index.ts') },
    ],
  },
  test: {
    environment: 'jsdom',
    include: ['docs/scripts/hero-scenes/*.capture.tsx'],
    setupFiles: ['docs/scripts/hero-scenes/devtoolsRecorder.ts'],
    // One library at a time: each starts a server and owns the page's globals
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
