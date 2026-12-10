// Is persistence gone from an app that never calls `persist()`?
//
// Persistence is reached through `persist()` only (`pod(value, { persist: persist('cart') })`):
// `pod()` calls what the option carries and names nothing of persistence itself. So an app
// that creates pods, reads them in React and resets them, but never imports `persist`,
// must carry none of it. This bundles such an app from the built library, with the
// bundler the library itself is built with, and looks; then bundles one that does
// persist, and runs it.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const rootRequire = createRequire(join(repositoryFolder, 'package.json'));
const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);

const APP = `
const cart$ = pod({ items: [], total: 0 }, { identify: 'Cart' });
const count$ = pod(() => cart$.items.get().length);
satellite(() => void cart$.total.get());
launchPods(() => {
  cart$.items.push({ name: 'fuel' });
  cart$.total.set(1);
});
export function CartView() {
  const draft$ = usePod('');
  const count = usePodValue(count$);
  return React.createElement(
    'div',
    null,
    count,
    usePodValue(draft$),
    React.createElement(Satellite.Each, { pod: cart$.items }, (item$) => item$.name.get()),
  );
}
export function signOut() {
  restorePods();
}
`;
const IMPORTS = `import * as React from 'react';
import { usePod, usePodValue, Satellite } from 'rocket-state/react';`;
const WITHOUT_PERSIST = `${IMPORTS}
import { pod, satellite, launchPods, restorePods } from 'rocket-state';${APP}`;
const WITH_PERSIST = `${IMPORTS}
import { pod, satellite, launchPods, restorePods, persist } from 'rocket-state';${APP}
export const settings$ = pod({ theme: 'light' }, { persist: persist('settings') });`;
// The same pod without React, to be run here (the bundles above leave React out)
const RUNNABLE = `import { pod, persist } from 'rocket-state';
export const settings$ = pod({ theme: 'light' }, { persist: persist('settings') });`;

// What only persistence contains, in a minified bundle: the storage it falls back to and
// calls, and the tag it writes `Map`, `Set`, `Date` and `BigInt` under
const PERSISTENCE_MARKS = ['localStorage', 'getItem', 'setItem', '__type'];

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-persist-'));

async function bundle(source, name) {
  const entry = join(workFolder, `${name}-entry.js`);
  const outfile = join(workFolder, `${name}.mjs`);
  await writeFile(entry, source);
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    external: ['react', 'react-dom'],
    alias: {
      'rocket-state/react': join(repositoryFolder, 'dist/react/index.js'),
      'rocket-state': join(repositoryFolder, 'dist/index.js'),
    },
    logLevel: 'silent',
  });
  return { outfile, code: await readFile(outfile, 'utf8') };
}

try {
  const without = await bundle(WITHOUT_PERSIST, 'without');
  const withPersist = await bundle(WITH_PERSIST, 'with');

  for (const mark of PERSISTENCE_MARKS) {
    assert.ok(withPersist.code.includes(mark), `an app that persists carries persistence (${mark})`);
    assert.ok(
      !without.code.includes(mark),
      `an app that never imports persist still contains ${mark}: persistence was not left out`,
    );
  }
  // Nothing of persistence may be left behind in another form either: what stays is the
  // check of the option and the places a persisted root is told about (see ARCHITECTURE.md)
  const added = withPersist.code.length - without.code.length;
  assert.ok(added > 2500, `persist() adds only ${added} bytes: is persistence in both bundles?`);

  // The app that persists works: it loads what was stored and writes a change back
  const stored = new Map([['settings', '{"theme":"dark"}']]);
  globalThis.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => void stored.set(key, value),
  };
  const runnable = await bundle(RUNNABLE, 'runnable');
  const app = await import(pathToFileURL(runnable.outfile).href);
  assert.equal(app.settings$.theme.get(), 'dark', 'the stored value was loaded');
  assert.equal(app.settings$.isHydrated.get(), true, 'the pod says it has loaded');
  app.settings$.theme.set('sepia');
  assert.equal(stored.get('settings'), '{"theme":"sepia"}', 'a change was written back');
  delete globalThis.localStorage;

  // The built ESM and CJS files loaded side by side are two copies of the engine: a pod of
  // one given persist() of the other is refused, not half persisted
  const esm = await import(pathToFileURL(join(repositoryFolder, 'dist/index.js')).href);
  const cjs = createRequire(import.meta.url)(join(repositoryFolder, 'dist/index.cjs'));
  let reads = 0;
  const countedStorage = { getItem: () => (reads++, null), setItem() {} };
  for (const [podCopy, persistCopy] of [
    [cjs, esm],
    [esm, cjs],
  ]) {
    assert.throws(
      () => podCopy.pod(0, { persist: persistCopy.persist({ key: 'k', storage: countedStorage }) }),
      { name: 'TypeError', message: /two copies of rocket-state/ },
      'a pod of one copy refuses persist() of another',
    );
  }
  assert.equal(reads, 0, 'storage was not read for a pod that was refused');
  assert.equal(cjs.pod(0, { persist: cjs.persist({ key: 'k', storage: countedStorage }) }).get(), 0);
  assert.equal(reads, 1, 'a pod given persist() of its own copy reads storage');

  console.log(
    `persist: out of an app that never imports it (${without.code.length} bytes, ${withPersist.code.length} with it).`,
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
