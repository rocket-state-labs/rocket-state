// Does the built package resolve the way the install page says, for every kind of project?
//
//  - TypeScript finds the types of every entry point with `moduleResolution` set to
//    `bundler`, to `node16` from an ES module, to `node16` from a CommonJS module (which
//    needs the `.d.cts` files: an ES module's types there are error TS1479), and to the
//    old `node10` (which reads `typesVersions`, not `exports`).
//  - A project with `exactOptionalPropertyTypes` can hand an option a value that may
//    be `undefined` (`{ identify: maybeLabel }`).
//  - `rocket-state/package.json` can be asked for (tools read versions from it).
//  - In Node, `import` and `require` of an entry give the very same functions: one
//    copy of the engine, however the library is loaded (the "node" condition).
//  - No built entry imports a chunk for nothing, which esbuild warns about in every
//    app that bundles it (`scripts/strip-bare-chunk-imports.mjs` removes those lines).
//  - One built file of each format imports React (`src/react/reactNamespace.ts`): an
//    app's bundler makes a namespace object of React for every built file that does.
//  - No built file names a source map that is not beside it: a `//# sourceMappingURL=`
//    comment left behind without its file makes tools that follow it warn.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const manifest = JSON.parse(readFileSync(join(repositoryFolder, 'package.json'), 'utf8'));
const ENTRY_NAMES = [
  '',
  'react',
  'reducer',
  'async',
  'devtools',
  'collections',
  'collections/react',
  'adapters',
  'adapters/redux',
  'adapters/zustand',
  'adapters/mobx',
  'adapters/valtio',
  'adapters/jotai',
  'adapters/recoil',
  'adapters/legend-state',
  'adapters/xstate',
  'adapters/react',
  'adapters/tanstack-query',
];

/**
 * The adapters whose library Node gives an `import` and a `require` two builds of
 * (`ENTRIES_WITH_A_LIBRARY` in `scripts/write-node-entries.mjs`).
 */
const ENTRIES_WITH_A_LIBRARY = ['adapters/valtio'];

// --- every file the manifest points at exists ---
/** Every file named anywhere below one entry of `exports`, whatever conditions it is under. */
function findFiles(target) {
  return typeof target === 'string' ? [target] : Object.values(target).flatMap(findFiles);
}
for (const [subpath, target] of Object.entries(manifest.exports)) {
  for (const file of findFiles(target)) {
    assert.ok(existsSync(join(repositoryFolder, file)), `${subpath}: ${file} is not built`);
  }
}

// --- a bundler is handed the ES modules, whether it meets an import or a require ---
for (const [subpath, target] of Object.entries(manifest.exports)) {
  if (typeof target !== 'string') {
    assert.equal(Object.keys(target)[0], 'module', `${subpath}: "module" must be asked first`);
    assert.equal(target.module.default, target.import.default, `${subpath}: "module" is the ES module build`);
  }
}

// --- in Node, `import` and `require` load one copy of the library ---
// (Two copies would be two engines: `restorePods()` of one resets nothing of the other.)
const requireFromHere = createRequire(import.meta.url);
for (const name of ENTRY_NAMES) {
  const specifier = name === '' ? 'rocket-state' : `rocket-state/${name}`;
  const required = requireFromHere(specifier);
  const imported = await import(specifier);
  const builtForBundlers = await import(join(repositoryFolder, 'dist', name, 'index.js'));
  assert.deepEqual(
    Object.keys(imported).sort(),
    Object.keys(builtForBundlers).sort(),
    `${specifier}: Node's import has other exports than the ES module build`,
  );
  if (ENTRIES_WITH_A_LIBRARY.includes(name)) {
    // (Its `import` is a function of its own on purpose, which hands the copy of the
    // library the app imports to the same CommonJS build: `adaptersStripped.mjs` runs it)
    continue;
  }
  for (const exportName of Object.keys(required)) {
    assert.equal(
      imported[exportName],
      required[exportName],
      `${specifier}: import and require give two copies of ${exportName}`,
    );
  }
}
for (const files of Object.values(manifest.typesVersions['*'])) {
  assert.ok(existsSync(join(repositoryFolder, files[0])), `typesVersions: ${files[0]} is not built`);
}
// (Every entry is checked here, and a subpath added to one list and not the others is caught)
assert.deepEqual(
  Object.keys(manifest.exports).filter((subpath) => subpath !== './package.json'),
  ENTRY_NAMES.map((name) => (name === '' ? '.' : `./${name}`)),
  'the exports map and ENTRY_NAMES list other entries',
);
assert.deepEqual(
  Object.keys(manifest.typesVersions['*']),
  ENTRY_NAMES.filter((name) => name !== ''),
  'typesVersions and ENTRY_NAMES list other entries',
);

// --- a project that has the package installed ---
const projectFolder = mkdtempSync(join(tmpdir(), 'rocket-state-packaging-'));
try {
  mkdirSync(join(projectFolder, 'node_modules'));
  symlinkSync(repositoryFolder, join(projectFolder, 'node_modules', 'rocket-state'), 'dir');
  // (So that the types of React, which the package's own types name, are found too)
  symlinkSync(
    join(repositoryFolder, 'node_modules', 'react'),
    join(projectFolder, 'node_modules', 'react'),
    'dir',
  );
  symlinkSync(
    join(repositoryFolder, 'node_modules', '@types'),
    join(projectFolder, 'node_modules', '@types'),
    'dir',
  );

  const imports = ENTRY_NAMES.map((name, index) => {
    const specifier = name === '' ? 'rocket-state' : `rocket-state/${name}`;
    return `import * as entry${index} from '${specifier}';\nexport const used${index}: object = entry${index};`;
  }).join('\n');
  const tsc = join(repositoryFolder, 'node_modules', '.bin', 'tsc');

  const OPTIONS_THAT_MAY_BE_UNDEFINED = `
import { persist, pod, satellite } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { reducerPod } from 'rocket-state/reducer';
declare const label: string | undefined;
declare const port: number | undefined;
export const count$ = pod(0, { identify: label, shouldUpdate: undefined });
export const stored$ = pod(0, { identify: label, persist: persist('count') });
export const controls = satellite(() => void count$.get(), { identify: label });
export const listener = count$.onChange(() => {}, { identify: label });
export const user$ = asyncPod(async () => 'Ada', { identify: label, initialData: undefined });
export const counter$ = reducerPod((count: number, _action: { type: 'add' }) => count + 1, 0, {
  identify: label,
  middleware: undefined,
  devtools: undefined,
});
rocketStateReduxDevTools.enable({ name: label, mcp: { port, host: undefined, lru: undefined } });
`;

  // An ES module of an app that hands a pod, an origin and a `persist()` value to a
  // CommonJS module of the same app, and takes an origin and a `persist()` value back.
  // The two read the package's types through two declaration files (.d.ts and .d.cts),
  // which share one file of the declarations they have in common.
  const ES_MODULE_WITH_A_COMMONJS_FEATURE = `
import { origin, persist, pod } from 'rocket-state';
import { approve, approvalOrigin, openLedger, ledgerStorage } from './legacy.cjs';
const status$ = pod('pending');
approve(status$, origin('Checkout'));
status$.set('complete', approvalOrigin());
openLedger(persist('ledger'));
export const ledger$ = pod(0, { persist: ledgerStorage() });
`;
  const COMMONJS_FEATURE = `
import core = require('rocket-state');
export function approve(status$: core.Pod<string>, writeOrigin: core.Origin): void {
  status$.set('approved', writeOrigin);
}
export function approvalOrigin(): core.Origin {
  return core.origin('Legacy billing');
}
export function openLedger(kept: core.PersistOption): core.PersistedPod<number> {
  return core.pod(0, { persist: kept });
}
export function ledgerStorage(): core.PersistOption {
  const settings: core.PersistSettings = { key: 'legacy-ledger' };
  return core.persist(settings);
}
`;

  const PROJECTS = [
    { name: 'bundler', file: 'app.ts', options: { module: 'esnext', moduleResolution: 'bundler' } },
    { name: 'node16, an ES module', file: 'app.mts', options: { module: 'node16', moduleResolution: 'node16' } },
    { name: 'node16, a CommonJS module', file: 'app.cts', options: { module: 'node16', moduleResolution: 'node16' } },
    {
      name: 'node10',
      file: 'app.ts',
      options: { module: 'commonjs', moduleResolution: 'node10', ignoreDeprecations: '6.0' },
    },
    {
      name: 'exactOptionalPropertyTypes',
      file: 'app.ts',
      source: OPTIONS_THAT_MAY_BE_UNDEFINED,
      options: { module: 'esnext', moduleResolution: 'bundler', exactOptionalPropertyTypes: true },
    },
    {
      name: 'node16, an ES module with a CommonJS module beside it',
      file: 'app.mts',
      source: ES_MODULE_WITH_A_COMMONJS_FEATURE,
      otherFiles: { 'legacy.cts': COMMONJS_FEATURE },
      options: { module: 'node16', moduleResolution: 'node16' },
    },
  ];
  for (const project of PROJECTS) {
    const folder = join(projectFolder, project.name.replace(/\W+/g, '-'));
    mkdirSync(folder);
    writeFileSync(join(folder, project.file), project.source ?? imports);
    for (const [name, source] of Object.entries(project.otherFiles ?? {})) {
      writeFileSync(join(folder, name), source);
    }
    writeFileSync(
      join(folder, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          noEmit: true,
          skipLibCheck: false,
          target: 'es2020',
          lib: ['es2021', 'dom'],
          types: [],
          ...project.options,
        },
        files: [project.file],
      }),
    );
    let filesRead;
    try {
      filesRead = execFileSync(tsc, ['-p', folder, '--listFiles'], { cwd: folder, encoding: 'utf8', stdio: 'pipe' });
    } catch (error) {
      assert.fail(`TypeScript (${project.name}) does not accept the package:\n${error.stdout}`);
    }
    // The declarations the entries share are read from their `.d.cts` file, whichever way the
    // package was reached (scripts/share-type-chunks.mjs): `Origin`, `PersistOption` and every
    // other type of that file is declared once in a program that imports the package in one
    // file and requires it in another.
    const sharedEsmDeclarations = filesRead.split('\n').filter((file) => /\/dist\/types-[^/]+\.d\.ts$/.test(file));
    assert.deepEqual(sharedEsmDeclarations, [], `TypeScript (${project.name}) read an ES module copy of the shared declarations`);
  }

  // --- the manifest itself can be asked for ---
  const projectRequire = createRequire(join(projectFolder, 'index.js'));
  assert.equal(
    JSON.parse(readFileSync(projectRequire.resolve('rocket-state/package.json'), 'utf8')).name,
    'rocket-state',
  );
} finally {
  rmSync(projectFolder, { recursive: true, force: true });
}

// --- no entry imports a chunk for nothing ---
for (const name of ENTRY_NAMES) {
  const file = join(repositoryFolder, 'dist', name, 'index.js');
  const bareImport = /^import ['"][^'"]+['"];$/m.exec(readFileSync(file, 'utf8'));
  assert.equal(bareImport, null, `${file} imports a chunk for nothing: ${bareImport?.[0]}`);
}

// --- one built file of each format imports React ---
// (The React bindings are built as more than one file: a chunk both React entries share, and
// each entry's own. An app's bundler makes one namespace object of React for every built file
// that imports it, 4.4 KB of heap at load each with esbuild, so every source file takes the
// namespace from `src/react/reactNamespace.ts`, which ends up in one file per format.
// The adapters of Recoil and of React's hooks import React in a file of their own: they
// must not load the bindings' chunk, which is the engine's, and an app has one of them.)
const builtFiles = readdirSync(join(repositoryFolder, 'dist'), { recursive: true });
for (const [extension, importsReact] of [
  ['.js', /\bfrom\s*['"]react['"]/],
  ['.cjs', /\brequire\(['"]react['"]\)/],
]) {
  const filesThatImportReact = builtFiles.filter(
    (file) =>
      file.endsWith(extension) &&
      !file.startsWith('adapters/') &&
      importsReact.test(readFileSync(join(repositoryFolder, 'dist', file), 'utf8')),
  );
  assert.equal(
    filesThatImportReact.length,
    1,
    `one built ${extension} file may import React (see src/react/reactNamespace.ts), ` +
      `and these do: ${filesThatImportReact.join(', ')}`,
  );
}

// --- no built file names a source map that is not there ---
for (const file of builtFiles.filter((name) => /\.(c|m)?js$/.test(name))) {
  const path = join(repositoryFolder, 'dist', file);
  for (const [, mapName] of readFileSync(path, 'utf8').matchAll(/^\/\/# sourceMappingURL=(.+)$/gm)) {
    assert.ok(
      mapName.startsWith('data:') || existsSync(join(dirname(path), mapName)),
      `dist/${file} names a source map that is not built: ${mapName}`,
    );
  }
}

console.log(
  'packaging: the types of every entry resolve with bundler, node16 (ESM and CommonJS) and node10; ' +
    'options take undefined under exactOptionalPropertyTypes; package.json is exported; ' +
    'in Node, import and require load one copy; no entry imports a chunk for nothing; ' +
    'one built file of each format imports React; no built file names a source map that is not there',
);
