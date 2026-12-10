// Are Map and Set pods gone from an app that never imports `rocket-state/collections`?
//
// The switch gives the traps of every pod a trap of its own and puts the write of an
// entry in front of the upward pass; all of that lives in `src/collections/`, which is
// an entry of its own (`rocket-state/collections`, and `rocket-state/collections/react`
// for a React app that lists a Map or a Set; the owner's choice of 2026-12-04). So the
// core entry does not export the switch at all, and an app that creates pods, reads
// them in React and resets them, importing only `rocket-state` and
// `rocket-state/react`, must carry none of it. This bundles such an app from the built
// library, with the bundler the library itself is built with, and looks; then bundles
// one that calls the switch from each of its two entries and runs it, and runs the
// switch from the built CommonJS files too. The rows of `<Satellite.Each>` over a Map or
// a Set (2026-12-04) are reachable from `rocket-state/collections/react` only: an app
// without it carries none of their code, and the built entry renders a Map's and a Set's
// rows in a DOM (jsdom), bundled as an app bundles it (ESM) and required as Node loads it
// (CJS: the core, the React bindings and the switch from their own files, one engine).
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
const cart$ = pod({ items: [], total: 0, sizes: new Set(['M']) }, { identify: 'Cart' });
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
const WITHOUT_SWITCH = `import * as React from 'react';
import { usePod, usePodValue, Satellite } from 'rocket-state/react';
import { pod, satellite, launchPods, restorePods } from 'rocket-state';${APP}`;
const WITH_SWITCH = `import * as React from 'react';
import { usePod, usePodValue, Satellite } from 'rocket-state/react';
import { pod, satellite, launchPods, restorePods } from 'rocket-state';
import { enableMapsAndSets } from 'rocket-state/collections/react';
enableMapsAndSets();${APP}`;
// Map and Set pods without React, to be run here (the bundles above leave React out),
// with the switch of `entry`
const runnable = (entry) => `import { pod, satellite } from 'rocket-state';
import { enableMapsAndSets } from '${entry}';
enableMapsAndSets();
export const users = new Map([['u1', { name: 'Ada' }]]);
export const users$ = pod(users);
export const tags$ = pod(new Set(['red']));
export const seen = [];
satellite(() => {
  seen.push(users$.get('u1').name.get() + ' ' + users$.size + ' ' + tags$.has('blue'));
});`;

// What only Map and Set pods contain, in a minified bundle: their messages
const COLLECTION_MARKS = ['a Set has no entries', 'an instance of a subclass of Map or Set'];
// What only the rows of a Map or a Set contain, in a bundle that is not minified: the
// names of their functions and classes, as whole words
const ENTRY_ROW_MARKS = ['useEntryRows', 'EntryRows', 'EntryRowWaker', 'readKeysVersion'];
const containsName = (code, name) => new RegExp(`\\b${name}\\b`).test(code);

// An app that lists a Map and a Set, with React and the DOM renderer bundled in
const LISTING_APP = `import * as React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';
import { enableMapsAndSets } from 'rocket-state/collections/react';
export { React, flushSync, createRoot, pod, Satellite, enableMapsAndSets };`;

/** Lets React render what a write outside an event scheduled. */
async function settle() {
  for (let turn = 0; turn < 4; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/**
 * Renders a Map's rows and a Set's with the built library, writes, and checks the DOM:
 * one row per entry in the collection's order, a row that moves keeps its element, and
 * only the row whose entry changed renders.
 */
async function renderEntryRows(app, format) {
  const { React, flushSync, createRoot, pod, Satellite, enableMapsAndSets } = app;
  enableMapsAndSets();
  const users$ = pod(
    new Map([
      ['u1', { name: 'Ada' }],
      ['u2', { name: 'Grace' }],
    ]),
  );
  const tags$ = pod(new Set(['red']));
  const rendered = [];
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  flushSync(() =>
    root.render(
      React.createElement(
        'div',
        null,
        React.createElement(
          'ul',
          null,
          React.createElement(Satellite.Each, { pod: users$ }, (user$, id) => {
            rendered.push(id);
            return React.createElement('li', null, `${id}=${user$.name.get()}`);
          }),
        ),
        React.createElement(
          'ol',
          null,
          React.createElement(Satellite.Each, { pod: tags$ }, (tag$, tag) =>
            React.createElement('li', null, `${tag}:${tag$.get()}`),
          ),
        ),
      ),
    ),
  );
  const texts = (selector) => Array.from(container.querySelectorAll(selector), (item) => item.textContent);
  assert.deepEqual(texts('ul li'), ['u1=Ada', 'u2=Grace'], `${format}: a Map's rows`);
  assert.deepEqual(texts('ol li'), ['red:red'], `${format}: a Set's rows`);
  rendered.length = 0;

  users$.get('u2').name.set('Grace Hopper');
  await settle();
  assert.deepEqual(texts('ul li'), ['u1=Ada', 'u2=Grace Hopper'], `${format}: an entry written`);
  assert.deepEqual(rendered, ['u2'], `${format}: only the row of the entry written renders`);

  const [firstItem, secondItem] = container.querySelectorAll('ul li');
  users$.set('u3', { name: 'Hedy' });
  tags$.add('blue');
  await settle();
  users$.set(new Map([...users$.peek()].reverse()));
  await settle();
  assert.deepEqual(texts('ul li'), ['u3=Hedy', 'u2=Grace Hopper', 'u1=Ada'], `${format}: a new order`);
  assert.deepEqual(texts('ol li'), ['red:red', 'blue:blue'], `${format}: a member added`);
  const items = container.querySelectorAll('ul li');
  assert.ok(items[1] === secondItem && items[2] === firstItem, `${format}: rows move with their key`);
  flushSync(() => root.unmount());
  container.remove();
}

/** Makes a jsdom window the global one, as a browser page has it, for the renders below. */
async function installDom() {
  const { JSDOM } = await import(pathToFileURL(rootRequire.resolve('jsdom')).href);
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
  for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLIFrameElement', 'Node', 'Event']) {
    Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
  }
}

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-collections-'));

async function bundle(source, name, { minify = true, withReact = false } = {}) {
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
    // (React itself is bundled only for the app that renders here, as an app ships it)
    external: withReact ? [] : ['react', 'react-dom'],
    nodePaths: [join(repositoryFolder, 'node_modules')],
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: {
      'rocket-state/collections/react': join(repositoryFolder, 'dist/collections/react/index.js'),
      'rocket-state/collections': join(repositoryFolder, 'dist/collections/index.js'),
      'rocket-state/react': join(repositoryFolder, 'dist/react/index.js'),
      'rocket-state': join(repositoryFolder, 'dist/index.js'),
    },
    logLevel: 'silent',
  });
  return { outfile, code: await readFile(outfile, 'utf8') };
}

/** Writes and reads through the pods `RUNNABLE` made, built from either format. */
function exercise(app, format) {
  app.users$.get('u1').name.set('Ada Lovelace');
  app.users$.set('u2', { name: 'Grace' });
  app.tags$.add('blue');
  assert.equal(app.users.get('u1').name, 'Ada', `${format}: the app's Map is not changed`);
  assert.equal(app.users$.get().get('u1').name, 'Ada Lovelace', `${format}: an entry is written`);
  assert.deepEqual(
    app.seen,
    ['Ada 1 false', 'Ada Lovelace 1 false', 'Ada Lovelace 2 false', 'Ada Lovelace 2 true'],
    `${format}: the readers of an entry, of size and of has run`,
  );
}

const builtRequire = createRequire(import.meta.url);

try {
  // The core entry cannot reach the switch: it does not export it, in either format
  const coreEntries = [
    ['ESM', await import(pathToFileURL(join(repositoryFolder, 'dist/index.js')).href)],
    ['CJS', builtRequire(join(repositoryFolder, 'dist/index.cjs'))],
  ];
  for (const [format, core] of coreEntries) {
    assert.ok(!('enableMapsAndSets' in core), `${format}: rocket-state still exports enableMapsAndSets`);
  }

  const without = await bundle(WITHOUT_SWITCH, 'without');
  const withSwitch = await bundle(WITH_SWITCH, 'with');

  for (const mark of COLLECTION_MARKS) {
    assert.ok(withSwitch.code.includes(mark), `an app with the switch carries it (${mark})`);
    assert.ok(
      !without.code.includes(mark),
      `an app that never imports enableMapsAndSets still contains "${mark}": it was not left out`,
    );
  }
  const added = withSwitch.code.length - without.code.length;
  assert.ok(added > 1500, `the switch adds only ${added} bytes: is it in both bundles?`);

  // The rows of a Map or a Set, by the names of their code in bundles that are not minified
  const withoutReadable = await bundle(WITHOUT_SWITCH, 'without-readable', { minify: false });
  const withReadable = await bundle(WITH_SWITCH, 'with-readable', { minify: false });
  for (const mark of ENTRY_ROW_MARKS) {
    assert.ok(containsName(withReadable.code, mark), `an app with the switch carries the rows (${mark})`);
    assert.ok(
      !containsName(withoutReadable.code, mark),
      `an app that never imports rocket-state/collections/react still contains "${mark}"`,
    );
  }

  // The built rows render, bundled from the ES modules with React, as an app is...
  await installDom();
  const listing = await bundle(LISTING_APP, 'listing', { withReact: true });
  await renderEntryRows(await import(pathToFileURL(listing.outfile).href), 'ESM');

  // The switch of each entry works from the ES module build, bundled (each bundle is an
  // engine of its own, switched on by that entry alone)...
  for (const entry of ['rocket-state/collections', 'rocket-state/collections/react']) {
    // (`rocket-state/collections/react` imports React for its rows: bundled in, here)
    const built = await bundle(runnable(entry), entry.replace(/\W+/g, '-'), { withReact: true });
    exercise(await import(pathToFileURL(built.outfile).href), `ESM, ${entry}`);
  }

  // ...and from the CommonJS build, as Node loads it (the core and the switch required
  // from their own files: one engine)
  const commonJs = builtRequire(join(repositoryFolder, 'dist/index.cjs'));
  builtRequire(join(repositoryFolder, 'dist/collections/index.cjs')).enableMapsAndSets();
  const users = new Map([['u1', { name: 'Ada' }]]);
  const seen = [];
  const app = { users, users$: commonJs.pod(users), tags$: commonJs.pod(new Set(['red'])), seen };
  commonJs.satellite(() => {
    seen.push(app.users$.get('u1').name.get() + ' ' + app.users$.size + ' ' + app.tags$.has('blue'));
  });
  exercise(app, 'CJS');

  // ...and from the CommonJS files, as Node loads them: the switch of
  // rocket-state/collections/react reaches the React bindings of rocket-state/react
  const reactRequire = createRequire(join(repositoryFolder, 'package.json'));
  await renderEntryRows(
    {
      React: reactRequire('react'),
      flushSync: reactRequire('react-dom').flushSync,
      createRoot: reactRequire('react-dom/client').createRoot,
      pod: commonJs.pod,
      Satellite: builtRequire(join(repositoryFolder, 'dist/react/index.cjs')).Satellite,
      enableMapsAndSets: builtRequire(join(repositoryFolder, 'dist/collections/react/index.cjs'))
        .enableMapsAndSets,
    },
    'CJS',
  );

  console.log(
    `enableMapsAndSets: not exported by rocket-state, and out of an app that imports only rocket-state and rocket-state/react, rows of a Map or a Set included (${without.code.length} bytes, ${withSwitch.code.length} with rocket-state/collections/react); both entries work in ESM, and rocket-state/collections in CJS; the rows of a Map and a Set render from the built ESM (bundled) and CJS (required) files.`,
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
