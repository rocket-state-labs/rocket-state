// Run by `pnpm test:dist`. An adapter is for an app that keeps its state in another
// library and wants it shown by the MCP server: such an app must carry the sender and
// nothing of the engine (no pod, no satellite, no tracking), and nothing at all of the
// package in a production build that turns the session on in development only.
//
// This bundles such apps from the built ES modules and looks; runs one against a stand-in
// for the server; and checks that the built adapters and the built DevTools bridge report
// to one session, in ESM, in CommonJS, and in Node where an `import` is handed the
// CommonJS build.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const rootRequire = createRequire(join(repositoryFolder, 'package.json'));
const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);

/** Every adapter entry, as `exports` names it. The switch is `rocket-state/adapters` itself. */
const ADAPTERS = [
  'redux',
  'zustand',
  'mobx',
  'valtio',
  'jotai',
  'recoil',
  'legend-state',
  'xstate',
  'react',
  'tanstack-query',
];
/**
 * What an adapter may import and an app has installed, and the libraries the apps below
 * use: never bundled.
 */
const EXTERNAL = [
  'react',
  'react-dom',
  'mobx',
  'valtio',
  'recoil',
  '@reduxjs/toolkit',
  'zustand',
  'zustand/*',
  'jotai',
  '@legendapp/state',
  'xstate',
  '@tanstack/react-query',
];

const ENTRIES = {
  'rocket-state/devtools': join(repositoryFolder, 'dist/devtools/index.js'),
  'rocket-state/adapters': join(repositoryFolder, 'dist/adapters/index.js'),
  'rocket-state': join(repositoryFolder, 'dist/index.js'),
};
for (const adapter of ADAPTERS) {
  ENTRIES[`rocket-state/adapters/${adapter}`] = join(
    repositoryFolder,
    `dist/adapters/${adapter}/index.js`,
  );
}

/** A store with the two methods the Zustand adapter uses, and nothing of Zustand. */
const STORE = `
function createStore(state) {
  const listeners = new Set();
  return {
    getState: () => state,
    setState(nextState) {
      state = nextState;
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
export const cartStore = createStore({ items: 0 });
`;
const ADAPTER_ONLY = `import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore } from 'rocket-state/adapters/zustand';${STORE}
rocketStateMcp.enable({ name: 'Shop' });
export const stop = reportZustandStore(cartStore, { identify: 'Cart' });
export { rocketStateMcp };`;
/** The same app as it is meant to be written: the session is for development. */
const BEHIND_A_CHECK = `import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore } from 'rocket-state/adapters/zustand';${STORE}
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Shop' });
  reportZustandStore(cartStore, { identify: 'Cart' });
}`;

/** The session, turned on in development only, as every library's setup page shows it. */
const SESSION_BEHIND_A_CHECK = `import { rocketStateMcp } from 'rocket-state/adapters';
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}`;
/**
 * An app of each adapter, written as that library's pages tell a developer to write it
 * (`docs/libraries/<id>/setup.md`, "Out of your production build"; for Recoil and React's
 * hooks, `docs/agent/production.md`): the report behind the same build-time check as the
 * session, the library imported as the app imports it.
 */
const DOCUMENTED_APPS = {
  redux: `import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
${SESSION_BEHIND_A_CHECK}
const cart = createSlice({ name: 'cart', initialState: { items: [] }, reducers: {} });
export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware(),
});`,
  zustand: `import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';
${SESSION_BEHIND_A_CHECK}
const cartState = (set) => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
});
export const useCart = create()(
  devtools(
    process.env.NODE_ENV !== 'production'
      ? zustandReporter({ identify: 'Cart' })(cartState)
      : cartState,
  ),
);`,
  mobx: `import { makeAutoObservable } from 'mobx';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
class CartStore {
  items = [];
  constructor() {
    makeAutoObservable(this);
  }
}
export const cartStore = new CartStore();
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportMobxObservable(cartStore, { identify: 'Cart' });
}`,
  valtio: `import { proxy } from 'valtio';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
export const cart = proxy({ items: [], total: 0 });
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportValtioProxy(cart, { identify: 'Cart' });
}`,
  jotai: `import { atom, getDefaultStore } from 'jotai';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
export const cartAtom = atom([]);
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportJotaiAtoms(getDefaultStore(), { Cart: cartAtom });
}`,
  recoil: `import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
${SESSION_BEHIND_A_CHECK}
export function Root({ children }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      {children}
    </RecoilRoot>
  );
}`,
  'legend-state': `import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
${SESSION_BEHIND_A_CHECK}
export const cart$ = observable({ items: [] });
if (process.env.NODE_ENV !== 'production') {
  reportLegendObservable(cart$, { identify: 'Cart' });
}`,
  xstate: `import { createActor, createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';
${SESSION_BEHIND_A_CHECK}
const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});
export const toggle = createActor(toggleMachine, {
  inspect:
    process.env.NODE_ENV !== 'production' ? xstateInspector({ identify: 'Toggle' }) : undefined,
}).start();`,
  'tanstack-query': `import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
${SESSION_BEHIND_A_CHECK}
export const queryClient = new QueryClient();
if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries' });
}`,
  react: `import React from 'react';
import { useState } from 'rocket-state/adapters/react';
${SESSION_BEHIND_A_CHECK}
export function CouponField() {
  const [coupon, setCoupon] = useState(
    '',
    process.env.NODE_ENV !== 'production' ? { identify: 'Coupon' } : undefined,
  );
  return <input value={coupon} onChange={(event) => setCoupon(event.target.value)} />;
}`,
};

/**
 * What only the engine contains, by the names its built files keep (`dist/` is not
 * minified): the node of a pod, a satellite, the batch, the hook the bridge plugs into.
 */
const ENGINE_MARKS = [
  /\bPodNode\b/,
  /\bSatellite = class\b/,
  /\bfunction launchPods\b/,
  /\bfunction setInstrumentationListener\b/,
  /\bfunction runUntracked\b/,
];
/** What only the DevTools bridge contains: the extension's global, an unlabelled pod's name. */
const BRIDGE_MARKS = ['__REDUX_DEVTOOLS_EXTENSION__', '(unlabelled pod)'];
/** What the sender contains: the path it reports to and the tag of a value it cannot read. */
const SENDER_MARKS = ['/events', 'Unserializable'];

const runNode = promisify(execFile);

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-adapters-'));

async function bundle(source, name, { minify = false, mode = 'development' } = {}) {
  // (`.jsx`: an app of Recoil or of React's hooks renders, and plain JavaScript is JSX too)
  const entry = join(workFolder, `${name}-entry.jsx`);
  const outfile = join(workFolder, `${name}.mjs`);
  await writeFile(entry, source);
  const { metafile } = await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify,
    format: 'esm',
    target: 'es2020',
    external: EXTERNAL,
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    alias: ENTRIES,
    metafile: true,
    logLevel: 'silent',
  });
  return { outfile, code: await readFile(outfile, 'utf8'), packageBytes: packageBytes(metafile) };
}

/** How many bytes of each of the package's built files a bundle holds, for those it holds. */
function packageBytes(metafile) {
  const [output] = Object.values(metafile.outputs);
  return Object.fromEntries(
    Object.entries(output.inputs)
      .filter(([path, input]) => /(^|\/)dist\//.test(path) && input.bytesInOutput > 0)
      .map(([path, input]) => [path.replace(/^.*?dist\//, 'dist/'), input.bytesInOutput]),
  );
}

function assertNoEngine(code, what) {
  for (const mark of ENGINE_MARKS) {
    assert.ok(!mark.test(code), `${what} carries the engine (${mark})`);
  }
  for (const mark of BRIDGE_MARKS) {
    assert.ok(!code.includes(mark), `${what} carries the DevTools bridge (${mark})`);
  }
}

/** Stands in for `fetch` and the server: remembers the batches it is sent. */
function captureBatches() {
  const batches = [];
  const fetchBefore = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    batches.push(JSON.parse(init.body));
    return { ok: true, status: 200 };
  };
  return {
    batches,
    restore() {
      globalThis.fetch = fetchBefore;
    },
  };
}
const untilSent = () => new Promise((resolveSent) => setTimeout(resolveSent, 0));

try {
  // --- the marks are real: an app with pods and the bridge has every one of them ---
  const withEngine = await bundle(
    `import { pod, satellite, launchPods } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
rocketStateReduxDevTools.enable({ mcp: {} });
const cart$ = pod({ items: 0 }, { identify: 'Cart' });
satellite(() => void cart$.items.get());
launchPods(() => cart$.items.set(1));`,
    'with-engine',
  );
  for (const mark of ENGINE_MARKS) {
    assert.ok(mark.test(withEngine.code), `the engine no longer has the mark ${mark}`);
  }
  for (const mark of [...BRIDGE_MARKS, ...SENDER_MARKS]) {
    assert.ok(withEngine.code.includes(mark), `the bridge no longer has the mark ${mark}`);
  }

  // --- an app of one adapter and the switch: the sender, and nothing of the engine ---
  const adapterOnly = await bundle(ADAPTER_ONLY, 'adapter-only');
  assertNoEngine(adapterOnly.code, 'an app that only reports a Zustand store');
  for (const mark of SENDER_MARKS) {
    assert.ok(adapterOnly.code.includes(mark), `an app with the switch has no sender (${mark})`);
  }

  // --- `reportErrors()`: only an app that imports it ships it ---
  const ERROR_REPORTING_MARKS = ['uncaughtExceptionMonitor', 'unhandledrejection', 'ErrorUtils'];
  const withErrors = await bundle(
    `${ADAPTER_ONLY}\nimport { reportErrors } from 'rocket-state/adapters';\nreportErrors();`,
    'with-errors',
  );
  for (const mark of ERROR_REPORTING_MARKS) {
    assert.ok(withErrors.code.includes(mark), `reportErrors() no longer has the mark ${mark}`);
    assert.ok(
      !adapterOnly.code.includes(mark),
      `an app that never calls reportErrors() carries it (${mark})`,
    );
  }

  // --- the built `reportErrors()` in Node: it observes, and the process ends as before ---
  const UNCAUGHT_APP = (handlesUncaught) => `
const { rocketStateMcp, reportErrors } = require(${JSON.stringify(join(repositoryFolder, 'dist/adapters/index.cjs'))});
globalThis.fetch = async (url, init) => {
  for (const event of JSON.parse(init.body).events) console.log(JSON.stringify(event));
  return { ok: true, status: 200 };
};
rocketStateMcp.enable();
reportErrors();
${handlesUncaught ? "process.on('uncaughtException', () => setTimeout(() => process.exit(0), 20));" : ''}
setTimeout(() => { throw new RangeError('Too far'); }, 0);
setTimeout(() => {}, 100);
`;
  const uncaughtFile = join(workFolder, 'uncaught.cjs');
  await writeFile(uncaughtFile, UNCAUGHT_APP(false));
  const ended = await runNode(process.execPath, [uncaughtFile]).then(
    () => ({ code: 0, stderr: '' }),
    (failure) => failure,
  );
  assert.equal(ended.code, 1, 'reportErrors() changed how Node ends for an uncaught error');
  assert.match(ended.stderr, /RangeError: Too far/, 'Node no longer prints the uncaught error');
  const handledFile = join(workFolder, 'handled.cjs');
  await writeFile(handledFile, UNCAUGHT_APP(true));
  const { stdout: handledOutput } = await runNode(process.execPath, [handledFile]);
  assert.deepEqual(
    handledOutput.trim().split('\n').map((line) => JSON.parse(line)),
    [
      {
        at: JSON.parse(handledOutput.trim().split('\n')[0]).at,
        source: 'error',
        identify: 'uncaught',
        action: { message: 'Too far', name: 'RangeError' },
        error: 'RangeError: Too far',
      },
    ],
    'the built reportErrors() did not report an uncaught error the app handles',
  );

  // --- every adapter, whole: none of them reaches the engine ---
  for (const adapter of ADAPTERS) {
    const whole = await bundle(
      `export * from 'rocket-state/adapters/${adapter}';\nexport * from 'rocket-state/adapters';`,
      `whole-${adapter}`,
    );
    assertNoEngine(whole.code, `rocket-state/adapters/${adapter}`);
  }

  // --- a production build that turns the session on in development only: nothing ---
  const production = await bundle(BEHIND_A_CHECK, 'production', {
    minify: true,
    mode: 'production',
  });
  for (const mark of [...SENDER_MARKS, '"zustand"']) {
    assert.ok(
      !production.code.includes(mark),
      `a production build still carries ${mark}: the session was not left out`,
    );
  }
  // (An app that calls `broadcast()` everywhere keeps that one function, and no sender)
  const productionWithBroadcast = await bundle(
    `import { broadcast } from 'rocket-state/adapters';\n${BEHIND_A_CHECK}\nbroadcast('app started', { at: 1 });`,
    'production-broadcast',
    { minify: true, mode: 'production' },
  );
  for (const mark of SENDER_MARKS) {
    assert.ok(
      !productionWithBroadcast.code.includes(mark),
      `a production build that calls broadcast() carries the sender (${mark})`,
    );
  }
  assert.ok(
    productionWithBroadcast.code.includes('"app started"'),
    'a production build keeps its broadcast() calls',
  );
  const development = await bundle(BEHIND_A_CHECK, 'development', { minify: true });
  const added = development.code.length - production.code.length;
  assert.ok(added > 1500, `the session adds only ${added} bytes: is it in both bundles?`);

  // --- every adapter as its pages tell a developer to write it: nothing in production ---
  const productionHolds = {};
  for (const [adapter, source] of Object.entries(DOCUMENTED_APPS)) {
    const developmentApp = await bundle(source, `documented-${adapter}-development`, {
      minify: true,
    });
    assert.ok(
      `dist/adapters/${adapter}/index.js` in developmentApp.packageBytes,
      `the ${adapter} app, built for development, has no adapter: the check below proves nothing`,
    );
    const productionApp = await bundle(source, `documented-${adapter}-production`, {
      minify: true,
      mode: 'production',
    });
    assertNoEngine(productionApp.code, `a production build of the ${adapter} app`);
    for (const mark of SENDER_MARKS) {
      assert.ok(
        !productionApp.code.includes(mark),
        `a production build of the ${adapter} app carries the sender (${mark})`,
      );
    }
    productionHolds[adapter] = Object.values(productionApp.packageBytes).reduce(
      (total, bytes) => total + bytes,
      0,
    );
  }
  // React's hooks are called in production too, the label behind the check: the bundler
  // keeps the adapter's hooks and what they report through (no sender: the session is never
  // turned on), each of which hands React's own hook back when it is given no label
  const { react: reactHooksBytes, ...everyOtherAdapter } = productionHolds;
  assert.deepEqual(
    Object.entries(everyOtherAdapter).filter(([, bytes]) => bytes > 0),
    [],
    'a production build of an app that reports behind a check carries some of the package',
  );
  assert.ok(
    reactHooksBytes > 0 && reactHooksBytes < 4000,
    `a production build of React's hooks carries ${reactHooksBytes} bytes of the package`,
  );

  // --- the bundled app reports: the store as it is connected, and its change ---
  const captured = captureBatches();
  try {
    const app = await import(pathToFileURL(adapterOnly.outfile).href);
    app.cartStore.setState({ items: 1 });
    await untilSent();
    // (The store was connected as the module loaded, a turn before its change)
    assert.equal(captured.batches[0].session.name, 'Shop');
    assert.deepEqual(captured.batches[0].state, { Cart: { items: 0 } });
    assert.deepEqual(
      captured.batches
        .flatMap((batch) => batch.events)
        .map((event) => [event.source, event.identify, event.value]),
      [
        ['zustand', 'Cart', { items: 0 }],
        ['zustand', 'Cart', { items: 1 }],
      ],
    );
    app.stop();
    app.rocketStateMcp.disable();
  } finally {
    captured.restore();
  }

  // --- the built bridge and the built adapters share one session, in every format ---
  const SHARED_SESSION = (load) => `
const { pod } = ${load('index')};
const { rocketStateReduxDevTools } = ${load('devtools/index')};
const { rocketStateMcp } = ${load('adapters/index')};
const { reportZustandStore } = ${load('adapters/zustand/index')};
const listeners = new Set();
let state = { items: 0 };
const cartStore = {
  getState: () => state,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
};
rocketStateReduxDevTools.enable({ name: 'With pods', mcp: {} });
rocketStateMcp.enable({ name: 'Never used' });
const user$ = pod({ name: 'Ada' }, { identify: 'User' });
const stop = reportZustandStore(cartStore, { identify: 'Cart' });
user$.name.set('Grace');
state = { items: 1 };
listeners.forEach((listener) => listener(state));
await new Promise((resolveSent) => setTimeout(resolveSent, 0));
stop();
rocketStateMcp.disable();
const isOnAfterSwitchOff = rocketStateMcp.isEnabled();
rocketStateReduxDevTools.disable();
export { isOnAfterSwitchOff };
export const isOnAfterBridgeOff = rocketStateMcp.isEnabled();
`;
  const distUrl = (path, extension) =>
    JSON.stringify(pathToFileURL(join(repositoryFolder, `dist/${path}.${extension}`)).href);
  const PROGRAMS = {
    'ES modules': SHARED_SESSION((path) => `await import(${distUrl(path, 'js')})`),
    CommonJS: `import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);${SHARED_SESSION(
      (path) => `require(${JSON.stringify(join(repositoryFolder, `dist/${path}.cjs`))})`,
    )}`,
    // (In Node an `import` of the package is handed the CommonJS build: one copy)
    'Node, an import beside a require': `import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);${SHARED_SESSION((path) =>
      path.startsWith('adapters')
        ? `await import(${distUrl(path, 'node.mjs')})`
        : `require(${JSON.stringify(join(repositoryFolder, `dist/${path}.cjs`))})`,
    )}`,
  };
  for (const [format, program] of Object.entries(PROGRAMS)) {
    const file = join(workFolder, `shared-${format.replace(/\W+/g, '-')}.mjs`);
    await writeFile(file, program);
    const capturedShared = captureBatches();
    try {
      const result = await import(pathToFileURL(file).href);
      const { batches } = capturedShared;
      assert.equal(
        new Set(batches.map((batch) => batch.session.id)).size,
        1,
        `${format}: the bridge and the adapters ran more than one session`,
      );
      assert.equal(batches[0].session.name, 'With pods', `${format}: the bridge's session`);
      assert.deepEqual(
        batches.flatMap((batch) => batch.events).map((event) => `${event.source}/${event.identify}`),
        ['zustand/Cart', 'pod/User', 'zustand/Cart'],
        `${format}: the pod and the store report to one session, in order`,
      );
      assert.equal(result.isOnAfterSwitchOff, true, `${format}: the switch left the bridge's on`);
      assert.equal(result.isOnAfterBridgeOff, false, `${format}: the bridge ended the session`);
    } finally {
      capturedShared.restore();
    }
  }

  // --- Valtio in Node: the adapter watches proxies with the copy of Valtio the app has ---
  // Valtio is published as ES modules and as CommonJS, and Node gives an `import` one and
  // a `require` the other. An app that imports both packages, and one that requires
  // both, must each have one Valtio: with two, the adapter reports nothing.
  const nodeAppFolder = join(workFolder, 'node-app');
  await mkdir(join(nodeAppFolder, 'node_modules'), { recursive: true });
  await symlink(repositoryFolder, join(nodeAppFolder, 'node_modules/rocket-state'));
  await symlink(
    await realpath(dirname(rootRequire.resolve('valtio/package.json'))),
    join(nodeAppFolder, 'node_modules/valtio'),
  );
  const NODE_APP = `
const sent = [];
globalThis.fetch = async (url, init) => {
  sent.push(JSON.parse(init.body));
  return { ok: true, status: 200 };
};
rocketStateMcp.enable();
const cart = proxy({ total: 0 });
const stop = reportValtioProxy(cart, { identify: 'Cart' });
cart.total = 4;
setTimeout(() => {
  stop();
  rocketStateMcp.disable();
  console.log(JSON.stringify(sent.flatMap((batch) => batch.events.map((event) => event.value))));
}, 20);
`;
  const NODE_APPS = {
    'app.mjs': `import { proxy } from 'valtio/vanilla';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';${NODE_APP}`,
    'app.cjs': `const { proxy } = require('valtio/vanilla');
const { rocketStateMcp } = require('rocket-state/adapters');
const { reportValtioProxy } = require('rocket-state/adapters/valtio');${NODE_APP}`,
  };
  for (const [file, source] of Object.entries(NODE_APPS)) {
    await writeFile(join(nodeAppFolder, file), source);
    const { stdout } = await runNode(process.execPath, [file], { cwd: nodeAppFolder });
    assert.deepEqual(
      JSON.parse(stdout),
      [{ total: 0 }, { total: 4 }],
      `Node, ${file}: the Valtio adapter did not report the app's proxy`,
    );
  }

  const gzipBytes = gzipSync(
    (await bundle(ADAPTER_ONLY, 'adapter-only-minified', { minify: true })).code,
  ).length;
  console.log(
    `adapters: none of the engine in an app of the switch and one adapter (${gzipBytes} bytes gzipped); nothing of the package in a production build of the app of any adapter, as its pages write it, but React's hooks (${reactHooksBytes} bytes minified, no sender); one session with the bridge in ESM, CommonJS and Node; one Valtio in a Node app.`,
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
