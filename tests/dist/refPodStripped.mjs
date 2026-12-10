// Are ref pods gone from an app that never calls `refPod()` or `useRefPod()`?
//
// A ref pod is a plain node with handles of its own kind, made by a trap that lives in
// `src/refPod.ts`: no plain pod's trap asks whether it is a ref (see ARCHITECTURE.md). So an
// app that creates pods, reads them in React and resets them, but never imports
// `refPod` or `useRefPod`, must carry none of that file. This bundles such an app from
// the built library, with the bundler the library itself is built with, and looks; then
// bundles one that does use ref pods, and runs the part that needs no React.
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
satellite(() => void cart$.total.get());
launchPods(() => {
  cart$.items.push({ name: 'fuel' });
  cart$.total.set(1);
});
export function CartView() {
  const draft$ = usePod('');
  return React.createElement(
    'div',
    null,
    usePodValue(draft$),
    React.createElement(Satellite.Each, { pod: cart$.items }, (item$) => item$.name.get()),
  );
}
export function signOut() {
  restorePods();
}
`;
const WITHOUT_REF_PODS = `import * as React from 'react';
import { usePod, usePodValue, Satellite } from 'rocket-state/react';
import { pod, satellite, launchPods, restorePods } from 'rocket-state';${APP}`;
const WITH_REF_PODS = `import * as React from 'react';
import { usePod, usePodValue, useRefPod, Satellite } from 'rocket-state/react';
import { pod, refPod, satellite, launchPods, restorePods } from 'rocket-state';${APP}
export const latest$ = refPod({ query: 'mars' });
export function Search() {
  const timer$ = useRefPod(0);
  return timer$.peek();
}`;
// A ref pod without React, to be run here (the bundles above leave React out)
const RUNNABLE = `import { refPod, satellite } from 'rocket-state';
export const latest$ = refPod({ query: 'mars', tags: ['red'] });
export let runs = 0;
satellite(() => {
  runs += 1;
  latest$.query.peek();
  latest$.tags[0].peek();
});`;

// What only ref pods contain, in a minified bundle: the names of the two kinds DevTools
// reports them under (nothing else of the trap keeps a name once minified)
const REF_POD_MARKS = ['"refPod"', '"useRefPod"'];

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-ref-pod-'));

async function bundle(source, name, minify = true) {
  const entry = join(workFolder, `${name}-entry.js`);
  const outfile = join(workFolder, `${name}.mjs`);
  await writeFile(entry, source);
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify,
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
  const without = await bundle(WITHOUT_REF_PODS, 'without');
  const withRefPods = await bundle(WITH_REF_PODS, 'with');

  for (const mark of REF_POD_MARKS) {
    assert.ok(withRefPods.code.includes(mark), `an app with ref pods carries them (${mark})`);
    assert.ok(
      !without.code.includes(mark),
      `an app that never imports refPod still contains ${mark}: ref pods were not left out`,
    );
  }
  // `refPod.ts` registers its trap as it loads (for `enableMapsAndSets()`): that line must
  // not keep the trap in an app that imports nothing of the file
  const withoutReadable = await bundle(WITHOUT_REF_PODS, 'without-readable', false);
  assert.ok(
    !/\bresolveRefProperty\b/.test(withoutReadable.code),
    'an app that never imports refPod still contains the trap of ref pods',
  );
  const added = withRefPods.code.length - without.code.length;
  assert.ok(added > 500, `ref pods add only ${added} bytes: are they in both bundles?`);

  // The app with a ref pod works: no get(), anywhere, and a read subscribes nobody
  const runnable = await bundle(RUNNABLE, 'runnable');
  const app = await import(pathToFileURL(runnable.outfile).href);
  assert.equal(app.latest$.get, undefined, 'a ref pod has no get()');
  assert.equal(app.latest$.tags[0].get, undefined, 'nor has its child pod');
  assert.equal(app.latest$.query.peek(), 'mars');
  app.latest$.query.set('venus');
  app.latest$.tags.push('dusty');
  assert.equal(app.latest$.query.peek(), 'venus');
  assert.equal(app.runs, 1, 'a satellite that read the ref pod was not woken');

  console.log(
    `refPod: out of an app that never imports it (${without.code.length} bytes, ${withRefPods.code.length} with it).`,
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
