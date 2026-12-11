import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { configDefaults, defineConfig } from 'vitest/config';
import { packageAliases } from './vitest.aliases.ts';

/**
 * The files that are the drop-in of a hook only React 19 has. The compatibility checks run
 * this suite, with its coverage thresholds, on every React from 16.8.0: there those hooks do
 * not exist, their tests skip saying so, and code that cannot run on the installed React is
 * not counted as code the tests missed.
 */
const NEEDS_REACT_19 = [
  'src/adapters/react/useActionState.ts',
  'src/adapters/react/useOptimistic.ts',
];
const installedReact = (createRequire(import.meta.url)('react/package.json') as { version: string })
  .version;
const installedReactMajor = Number(installedReact.split('.')[0]);

/**
 * The site's own tests: what the home page and each library's pages show, run on the
 * libraries the site is built with. They hold only on that set (a recorded run names the
 * React it was made on; a stage's frame is bundled with the installed React; the samples'
 * libraries ask for a React of their own). A compatibility run installs another React to test
 * the LIBRARY on it, and the site is not what it tests: there these files are left out.
 *
 * The React the site is built with is the one its recorded runs name. `pnpm docs:check`
 * fails when a recording was made on another release than the installed one, so a change of
 * the repository's own React cannot leave these tests out unnoticed.
 */
const SITE_TESTS = [
  'tests/docs.heroScenes.test.ts',
  'tests/docs.homeMission.test.ts',
  'tests/docs.homeStores.test.ts',
  'tests/docs.homeStores.react.test.ts',
  'tests/docs.homeStores.recoil.test.ts',
  'tests/docs.hubStage.test.ts',
];
const reactOfTheSite = (
  JSON.parse(
    readFileSync(
      new URL('./docs/.vitepress/theme/landing/scene/fixtures/react.json', import.meta.url),
      'utf8',
    ),
  ) as { capturedWith: { react: string } }
).capturedWith.react;
const testsLeftOut = installedReact === reactOfTheSite ? [] : SITE_TESTS;

/**
 * Vitest 5 removed `environmentMatchGlobs`, so the node/jsdom split is
 * expressed as two inline projects that inherit this root config
 * (`extends: true`):
 *   - `core`  -> `*.test.ts` / `*.bench.ts`  in `node`
 *   - `react` -> `*.test.tsx` / `*.bench.tsx` in `jsdom`
 *
 * JSX uses the CLASSIC transform (`React.createElement`) to match
 * `"jsx": "react"` in tsconfig.json: React 16.8 has no `react/jsx-runtime`.
 * Vite 8 transforms with Oxc (the old `esbuild` option is deprecated).
 */
export default defineConfig({
  resolve: { alias: packageAliases },
  oxc: {
    jsx: {
      runtime: 'classic',
    },
  },
  test: {
    // `include` and `benchmark.include` live only on the projects below:
    // with `extends: true` Vitest concatenates array options, so root-level
    // globs would make every file run in BOTH environments. Together the
    // projects cover `tests/**/*.test.{ts,tsx}` and
    // `benchmarks/**/*.bench.{ts,tsx}`.
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // (cli.ts is the few lines that hand the real process to command.ts; tests/dist/mcpCli.mjs runs it)
      exclude: [
        'src/types.ts',
        'src/mcp/cli.ts',
        ...(installedReactMajor < 19 ? NEEDS_REACT_19 : []),
      ],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      thresholds: {
        statements: 98,
        branches: 98,
        functions: 98,
        lines: 98,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          environment: 'node',
          include: ['tests/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...testsLeftOut],
          benchmark: {
            include: ['benchmarks/**/*.bench.ts'],
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'react',
          environment: 'jsdom',
          include: ['tests/**/*.test.tsx'],
          exclude: [...configDefaults.exclude, ...testsLeftOut],
          benchmark: {
            include: ['benchmarks/**/*.bench.tsx'],
          },
        },
      },
    ],
  },
});
