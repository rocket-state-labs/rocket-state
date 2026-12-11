import { createRequire } from 'node:module';
import { defineConfig } from 'vitest/config';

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
const installedReactMajor = Number(
  (createRequire(import.meta.url)('react/package.json') as { version: string }).version.split(
    '.',
  )[0],
);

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
          benchmark: {
            include: ['benchmarks/**/*.bench.tsx'],
          },
        },
      },
    ],
  },
});
