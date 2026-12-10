/**
 * Rocket State as the micro-benchmarks load it: the BUILT package (`dist/`), i.e.
 * what npm users get, loaded natively by Node (its CommonJS build, which is the
 * same esbuild output as the ESM build the Chrome reproduction bundles).
 *
 * Why not `../src` like the tests: Vitest runs project files (anything outside
 * `node_modules`) through Vite's module runner, which turns every cross-module call
 * into an export-getter lookup. Rocket State's source is split into many small
 * modules, so every internal call (`trackRead`, `queueSubscriber`, ...) pays that
 * cost, while Legend-State, a `node_modules` package, is externalized and imported
 * natively by Node, paying nothing. Measured with this suite, importing `src/`
 * made Rocket State 1.7x to 3x slower than its own built output (and Vitest
 * prints "accessed module export getters too many times" for it). Even `dist/`
 * goes through the runner when imported normally (it is not in `node_modules`), so
 * `dist/react` -> `dist/chunk` calls would still pay the getter cost.
 *
 * The fair setup is the one Legend-State gets: the built package loaded by Node
 * itself, outside Vite's module runner. Any `import()` written here would be
 * rewritten by Vite, and Vitest's VM gives `new Function` no dynamic-import hook,
 * so the package is loaded with Node's `require` (`createRequire`). `react` is a
 * CommonJS package, so Vitest's native import of it and this `require('react')`
 * share Node's module cache: Rocket State's bindings use the benchmark's React.
 *
 * Set `ROCKET_STATE_BENCH_SOURCE=1` to benchmark `src/` through Vite instead (handy
 * while iterating without rebuilding; NOT comparable with Legend-State).
 *
 * The types always come from `src/`, so `pnpm typecheck` works without a build.
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import type * as RocketCore from '../../src';
import type * as RocketReact from '../../src/react';

export const ROCKET_STATE_SOURCE = process.env.ROCKET_STATE_BENCH_SOURCE === '1' ? 'src' : 'dist';

// `import.meta.url` is not a file URL under jsdom, so the repo root comes from
// `import.meta.dirname` when Vitest provides it, else from the working directory
// (Vitest always runs from the repo root here)
const repoRoot =
  import.meta.dirname === undefined ? process.cwd() : resolve(import.meta.dirname, '../..');
const coreDistPath = join(repoRoot, 'dist/index.cjs');
const reactDistPath = join(repoRoot, 'dist/react/index.cjs');

if (ROCKET_STATE_SOURCE === 'dist' && (!existsSync(coreDistPath) || !existsSync(reactDistPath))) {
  throw new Error(
    'Rocket State dist/ is missing: run `pnpm build` first (the micro-benchmarks measure the built package; ' +
      'set ROCKET_STATE_BENCH_SOURCE=1 to measure src/ instead).',
  );
}

/** Node's own `require`, untouched by Vite's module runner (see the file comment). */
const nativeRequire = createRequire(join(repoRoot, 'package.json'));

async function loadCore(): Promise<typeof RocketCore> {
  if (ROCKET_STATE_SOURCE === 'src') {
    return import('../../src');
  }
  return nativeRequire(coreDistPath) as typeof RocketCore;
}

/**
 * The core module as one object. Bench files destructure it into local constants
 * (`const { pod } = rocketCore`), so their hot loops call a plain local function.
 */
export const rocketCore: typeof RocketCore = await loadCore();
export type { Pod } from '../../src';

/** Loaded only by the React benchmarks (the core benchmarks never import React). */
export async function loadRocketReact(): Promise<typeof RocketReact> {
  if (ROCKET_STATE_SOURCE === 'src') {
    return import('../../src/react');
  }
  return nativeRequire(reactDistPath) as typeof RocketReact;
}
