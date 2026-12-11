// Captures what the MCP server's tools really return when the home page's two stories are
// played against each library's shop, and writes it next to the hero's scene
// (docs/.vitepress/theme/landing/scene/fixtures/<library>.json). The scenes are drawn from
// those files; tests/docs.heroScenes.test.ts holds them to it.
//
//   node docs/scripts/capture-hero-scenes.mjs            every library
//   node docs/scripts/capture-hero-scenes.mjs redux mobx  those two
//
// Each library's shop is in docs/scripts/hero-scenes/<library>.capture.tsx, built with the
// installed release of that library and reported by its adapter from src/.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const libraries = process.argv.slice(2);
const filters = libraries.map((library) => `docs/scripts/hero-scenes/${library}.capture.tsx`);

const run = spawnSync(
  'pnpm',
  [
    'exec',
    'vitest',
    'run',
    '--config',
    join('docs/scripts/hero-scenes/vitest.config.mjs'),
    ...filters,
  ],
  { cwd: repoRoot, stdio: 'inherit' },
);
process.exit(run.status ?? 1);
