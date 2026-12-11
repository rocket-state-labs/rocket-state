import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { packageAliases } from './vitest.aliases.ts';

/**
 * Runs the whole test suite with the freeze check on (`pnpm test:freeze`).
 *
 * The engine changes a value in place only while it is a copy of its own that nobody
 * has been handed (`copyEpoch` in `src/tracking.ts`). This run freezes, deep, every
 * value the engine hands out (`handOut`) and every value a root is created with, and
 * freezes every value that enters a node (`applyValue`), so that a write that changed
 * any of them in place throws a `TypeError`. A `push` storing the copy it made is the
 * one value that enters a node unfrozen. It also makes the shared empty dependency map
 * throw when it is written (`tests/helpers/freezeCheckSetup.ts`).
 *
 * The source is not changed: the plugin below adds the calls as each file is loaded.
 * Every place it adds one must be found exactly once, so a rewrite of those lines
 * stops this run at once instead of leaving it checking nothing.
 */
const freezeCheck = fileURLToPath(new URL('./tests/helpers/freezeCheck.ts', import.meta.url));
const importLine = `import * as freezeCheck from ${JSON.stringify(freezeCheck)};\n`;

const INSERTIONS = {
  'src/tracking.ts': [
    ['export function handOut<T>(value: T): T {\n', '  freezeCheck.freezeDeep(value);\n'],
  ],
  'src/node.ts': [
    [
      '    this.initialValue = parent === undefined ? value : (undefined as T);\n',
      "    if (parent === undefined && key === '') freezeCheck.freezeDeep(value);\n",
    ],
    [
      'function applyValue(node: PodNode<unknown>, nextValue: unknown): void {\n',
      '  freezeCheck.freezeEntering(nextValue);\n',
    ],
  ],
};

/** A replacement, not an insertion: the write of a `push` is wrapped. */
const PUSH_WRITE = '      this.replaceValue(nextItems as T, writeOrigin);\n';
const PUSH_WRITE_CHECKED =
  '      freezeCheck.storeOwnCopy(nextItems, () => this.replaceValue(nextItems as T, writeOrigin));\n';

function countOf(code, text) {
  return code.split(text).length - 1;
}

function addFreezeCheck() {
  return {
    name: 'rocket-state:freeze-check',
    enforce: 'pre',
    transform(code, id) {
      const path = id.split('?')[0];
      const file = Object.keys(INSERTIONS).find((name) => path.endsWith(`/${name}`));
      if (file === undefined) {
        return null;
      }
      let checkedCode = code;
      for (const [anchor, insertion] of INSERTIONS[file]) {
        if (countOf(checkedCode, anchor) !== 1) {
          throw new Error(`freeze check: ${file} must have this line once: ${anchor}`);
        }
        checkedCode = checkedCode.replace(anchor, anchor + insertion);
      }
      if (file === 'src/node.ts') {
        if (countOf(checkedCode, PUSH_WRITE) !== 1) {
          throw new Error(`freeze check: ${file} must have this line once: ${PUSH_WRITE}`);
        }
        checkedCode = checkedCode.replace(PUSH_WRITE, PUSH_WRITE_CHECKED);
      }
      return { code: importLine + checkedCode, map: null };
    },
  };
}

export default defineConfig({
  resolve: { alias: packageAliases },
  plugins: [addFreezeCheck()],
  oxc: { jsx: { runtime: 'classic' } },
  cacheDir: 'node_modules/.vite-freeze-check',
  test: {
    fsModuleCache: false,
    setupFiles: ['tests/helpers/freezeCheckSetup.ts'],
    projects: [
      {
        extends: true,
        test: { name: 'core-freeze-check', environment: 'node', include: ['tests/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'react-freeze-check',
          environment: 'jsdom',
          include: ['tests/**/*.test.tsx'],
        },
      },
    ],
  },
});
