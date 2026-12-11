/**
 * Run by `pnpm build`, after tsup has written the library.
 *
 * The package is built twice, as ES modules and as CommonJS. In Node both can be
 * loaded into one program: an app that `import`s the library next to a dependency
 * that `require`s it. Those would be two copies of the engine, each with its own
 * registry, its own scheduler and its own idea of what a pod is: `restorePods()` of
 * one resets nothing of the other, and a satellite of one never hears of a pod of
 * the other.
 *
 * So in Node an `import` is given a file that hands on the CommonJS build, and there
 * is one copy however the library is loaded (the "node" condition of `exports` in
 * package.json points here).
 *
 * A bundler does not come here. Every bundler asks for the "module" condition first,
 * which names the ES modules for `import` and for `require` alike: one copy in a
 * bundle too, and one it can shake.
 *
 * The CommonJS build is loaded with `require`, not with an `import` statement: a tool
 * that runs this file through a pipeline of its own (Vite's dev server and Vitest,
 * for a package they were told not to leave to Node) cannot load a CommonJS file
 * that way, and can always `require` one.
 *
 * It also lets Node `import` the React entry next to React 16 and 17: an ES module
 * cannot import `Fragment` by name from their CommonJS build, and the CommonJS build
 * of this package never asks for it that way.
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const requireEntry = createRequire(import.meta.url);
const distFolder = fileURLToPath(new URL('../dist/', import.meta.url));

/**
 * Every entry of the library, as the folder its files are in below `dist/`. A file of
 * a nested folder (`collections/react/`) loads the `index.cjs` beside it, as every
 * other one does, and that file requires the same shared chunks.
 */
const ENTRY_FOLDERS = [
  '',
  'react/',
  'reducer/',
  'async/',
  'devtools/',
  'collections/',
  'collections/react/',
  'adapters/',
  'adapters/redux/',
  'adapters/zustand/',
  'adapters/mobx/',
  'adapters/valtio/',
  'adapters/jotai/',
  'adapters/recoil/',
  'adapters/legend-state/',
  'adapters/xstate/',
  'adapters/react/',
  'adapters/tanstack-query/',
];

/**
 * An adapter that imports its library asks for the copy the app has. Valtio is published
 * as ES modules and as CommonJS, and Node gives an `import` the first and a `require` the
 * second: handed on as above, the adapter would watch proxies with a Valtio that never
 * made them, and report nothing. Its file imports Valtio as the app does and hands the
 * two functions to the CommonJS build (`withValtio.cjs`, which shares the session's
 * chunk with every other entry). MobX and Recoil give Node one build for both, and
 * need nothing of the kind.
 */
const ENTRIES_WITH_A_LIBRARY = {
  'adapters/valtio/': [
    '// Hands Valtio, as the app imports it, to the CommonJS build: one copy of each.',
    "import { createRequire } from 'node:module';",
    "import { snapshot, subscribe } from 'valtio/vanilla';",
    '',
    "const library = createRequire(import.meta.url)('./withValtio.cjs');",
    '',
    'export function reportValtioProxy(proxyObject, options) {',
    '  return library.reportValtioProxyWith(snapshot, subscribe, proxyObject, options);',
    '}',
    '',
  ],
};

for (const entryFolder of ENTRY_FOLDERS) {
  const exportNames = Object.keys(requireEntry(`${distFolder}${entryFolder}index.cjs`)).sort();
  const lines = [
    // (One line: the script it named is not in the package)
    '// Hands on the CommonJS build: in Node, `import` and `require` load one copy.',
    "import { createRequire } from 'node:module';",
    '',
    "const library = createRequire(import.meta.url)('./index.cjs');",
    '',
    `export const { ${exportNames.join(', ')} } = library;`,
    '',
  ];
  const linesOfEntry = ENTRIES_WITH_A_LIBRARY[entryFolder] ?? lines;
  writeFileSync(`${distFolder}${entryFolder}index.node.mjs`, linesOfEntry.join('\n'));
}
console.log(`dist: wrote the Node entry of ${ENTRY_FOLDERS.length} entry points.`);
