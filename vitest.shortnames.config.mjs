import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { defineConfig } from 'vitest/config';
import { packageAliases } from './vitest.aliases.ts';
import { INTERNAL_PROPERTY_NAMES, PINNED_PROPERTY_NAMES } from './tsup.config.ts';

/**
 * Runs the whole test suite with the engine's internal property names shortened,
 * exactly as the published build shortens them (`pnpm test:shortnames`).
 *
 * The normal suite tests `src/` as written; the published files are `src/` with the
 * names in `INTERNAL_PROPERTY_NAMES` replaced. This run proves that the replacement
 * changes nothing: every source file and every test file goes through the same
 * esbuild option the build uses, with one fixed table of short names so that all
 * files agree. (A name shared with something from outside the package cannot be
 * caught here, because the tests' stand-ins would be renamed with it; that is what
 * tests/dist/shortNames.mjs is for.)
 */
const rootRequire = createRequire(import.meta.url);
const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
const { transform } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);

const names = INTERNAL_PROPERTY_NAMES.source.match(/[A-Za-z$_][\w$]*/g);
// A fixed table (not esbuild's per-file choice), so every file gets the same short name; a
// name the build pins (PINNED_PROPERTY_NAMES) gets the very one the build gives it
const mangleCache = {
  ...Object.fromEntries(names.map((name, index) => [name, 'short_' + index])),
  ...PINNED_PROPERTY_NAMES,
};

function shortenInternalNames() {
  return {
    name: 'rocket-state:short-internal-names',
    enforce: 'pre',
    async transform(code, id) {
      const path = id.split('?')[0];
      if (!/\/(src|tests)\/.*\.tsx?$/.test(path) || path.includes('/node_modules/')) {
        return null;
      }
      // The MCP server is built without shortened names (tsup.cli.config.ts), and its
      // tests are left as written too: the bridge then talks to it across real JSON,
      // as the published files do
      if (path.includes('/src/mcp/') || /\/tests\/mcp\.[^/]*$/.test(path)) {
        return null;
      }
      // The release-compatibility scripts (`.github/scripts/compatibility/`) are no part of
      // the published build and are never shortened: their tests are left as written, so
      // that a field such as `version` is the same name on both sides
      if (/\/tests\/(helpers\/)?compatibility[^/]*$/i.test(path)) {
        return null;
      }
      const result = await transform(code, {
        loader: path.endsWith('.tsx') ? 'tsx' : 'ts',
        jsx: 'transform',
        target: 'esnext',
        sourcemap: true,
        sourcefile: path,
        mangleProps: INTERNAL_PROPERTY_NAMES,
        mangleCache,
      });
      return { code: result.code, map: result.map };
    },
  };
}

export default defineConfig({
  resolve: { alias: packageAliases },
  plugins: [shortenInternalNames()],
  oxc: { jsx: { runtime: 'classic' } },
  cacheDir: 'node_modules/.vite-short-names',
  test: {
    fsModuleCache: false,
    projects: [
      {
        extends: true,
        test: { name: 'core-short-names', environment: 'node', include: ['tests/**/*.test.ts'] },
      },
      {
        extends: true,
        test: { name: 'react-short-names', environment: 'jsdom', include: ['tests/**/*.test.tsx'] },
      },
    ],
  },
});
