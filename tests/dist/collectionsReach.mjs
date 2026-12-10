// Do the places where the engine asks for Map and Set pods leak them into an app without
// the switch, and do they work in the built files with it?
//
// Ref pods, persistence, the DevTools bridge and computed pods each reach the switch
// (`rocket-state/collections`) through a hook the switch sets (`collectionHooks` in
// `src/values.ts`), never through an import, so that an app that never imports the switch
// carries none of `src/collections/` whatever else it uses (see ARCHITECTURE.md, "The pod of a
// `Map` or a `Set`"). This bundles an app that makes ref pods, computed pods and
// persisted pods and enables DevTools, without the switch, from the built library, with
// the bundler the library itself is built with, and looks; then runs the same kinds of
// pods with the switch, bundled from the ES modules and required from the CommonJS files.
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

const WITHOUT_SWITCH = `import { pod, refPod, persist, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
rocketStateReduxDevTools.enable({ mcp: {} });
export const cart$ = pod({ items: [] }, { identify: 'Cart', persist: persist('cart') });
export const total$ = pod(() => cart$.items.get().length, { identify: 'Total' });
export const latest$ = refPod({ query: 'mars' });
satellite(() => void total$.get(), { identify: 'Logger' });`;

// What only the code of `src/collections/` contains: its messages, in a minified bundle,
// and the names of the functions the hooks are given, in one that is not
const COLLECTION_MARKS = ['a Set has no entries', 'an instance of a subclass of Map or Set'];
const HOOKED_NAMES = [
  'withEntriesFrom',
  'entryPathStep',
  'resolveRefCollectionMember',
  'enableRefCollections',
  'enableComputedCollections',
  'readComputedOrEntry',
];
const containsName = (code, name) => new RegExp(`\\b${name}\\b`).test(code);

// Each kind of pod the hooks reach, with the switch, to be run here
const RUNNABLE = `import { pod, refPod, persist, restorePods } from 'rocket-state';
import { enableMapsAndSets } from 'rocket-state/collections';
enableMapsAndSets();
export { pod, refPod, persist, restorePods };`;

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-collections-reach-'));

async function bundle(source, name, minify) {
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
    alias: {
      'rocket-state/collections': join(repositoryFolder, 'dist/collections/index.js'),
      'rocket-state/devtools': join(repositoryFolder, 'dist/devtools/index.js'),
      'rocket-state': join(repositoryFolder, 'dist/index.js'),
    },
    logLevel: 'silent',
  });
  return { outfile, code: await readFile(outfile, 'utf8') };
}

/** A storage that answers later, and what it was given. */
function laterStorage(storedText) {
  const written = [];
  return {
    written,
    getItem: () => Promise.resolve(storedText),
    setItem: (_key, text) => written.push(text),
  };
}

/** A computed Map's entry, a ref Map's members, and an entry kept by key in a stored Map. */
async function exercise({ pod, refPod, persist }, format) {
  const stock$ = pod(new Map([['bolts', 1]]));
  const doubled$ = pod(() => new Map([...stock$.get()].map(([key, count]) => [key, count * 2])));
  assert.equal(doubled$.get('bolts').get(), 2, `${format}: an entry of a computed Map`);
  assert.equal(doubled$.size, 1, `${format}: the size of a computed Map`);
  assert.equal(doubled$.set, undefined, `${format}: a computed Map has no set`);

  const handlers$ = refPod(new Map([['save', 1]]));
  handlers$.set('close', 2);
  assert.equal(handlers$.get, undefined, `${format}: a ref pod of a Map has no get`);
  assert.equal(handlers$.size, 2, `${format}: the size of a ref pod of a Map`);
  assert.equal(handlers$.has('close'), true, `${format}: has() of a ref pod of a Map`);

  const stored = JSON.stringify({
    __type: 'Map',
    value: [
      ['ada', 'Stored Ada'],
      ['grace', 'Stored Grace'],
    ],
  });
  const crew$ = pod(new Map([['ada', 'Ada']]), {
    persist: persist({ key: `crew-${format}`, storage: laterStorage(stored) }),
  });
  crew$.set('ada', 'Typed');
  crew$.get('ada').reset();
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise((resolveTurn) => setTimeout(resolveTurn, 0));
  }
  assert.deepEqual(
    [...crew$.get()],
    [
      ['ada', 'Ada'],
      ['grace', 'Stored Grace'],
    ],
    `${format}: an entry reset while loading keeps what it holds for its key`,
  );
}

const builtRequire = createRequire(import.meta.url);

try {
  const minified = await bundle(WITHOUT_SWITCH, 'without', true);
  const readable = await bundle(WITHOUT_SWITCH, 'without-readable', false);
  for (const mark of COLLECTION_MARKS) {
    assert.ok(!minified.code.includes(mark), `an app without the switch contains "${mark}"`);
  }
  for (const name of HOOKED_NAMES) {
    assert.ok(!containsName(readable.code, name), `an app without the switch contains ${name}`);
  }

  const runnable = await bundle(RUNNABLE, 'runnable', true);
  await exercise(await import(pathToFileURL(runnable.outfile).href), 'ESM');

  const commonJs = builtRequire(join(repositoryFolder, 'dist/index.cjs'));
  builtRequire(join(repositoryFolder, 'dist/collections/index.cjs')).enableMapsAndSets();
  await exercise(commonJs, 'CJS');

  console.log(
    `collections: no code of the switch in an app with ref pods, computed pods, persistence and DevTools and without the switch (${minified.code.length} bytes); with it, computed and ref pods of a Map and storage by key work in ESM and CJS.`,
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
