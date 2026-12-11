// Run by `pnpm test:dist`. `broadcast()` comes from `rocket-state/devtools`, the entry of
// the DevTools bridge, and an app calls it anywhere in its code. The bridge itself is
// enabled behind a check the bundler settles at build time
// (`process.env.NODE_ENV !== 'production'`): a production build must then ship
// `broadcast()` and the core's hook, and none of the bridge. This bundles such an app from
// the built ES modules with every bundler this repository has (esbuild, Rollup, Rolldown),
// and looks. It also checks that an app that never imports `broadcast` ships none of it,
// and that a broadcast made with one built entry reaches a bridge enabled with another,
// in ESM, in CommonJS, and in Node where an `import` is handed the CommonJS build.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const rootRequire = createRequire(join(repositoryFolder, 'package.json'));
const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
const viteRequire = createRequire(rootRequire.resolve('vite/package.json'));
const esbuild = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
const { rollup } = await import(pathToFileURL(tsupRequire.resolve('rollup')).href);
const { rolldown } = await import(pathToFileURL(viteRequire.resolve('rolldown')).href);

const ENTRIES = {
  'rocket-state/devtools': join(repositoryFolder, 'dist/devtools/index.js'),
  'rocket-state': join(repositoryFolder, 'dist/index.js'),
};

const APP = `
const cart$ = pod({ items: 0 }, { identify: 'Cart' });
satellite(() => void cart$.items.get(), { identify: 'Cart logger' });
cart$.items.set(1);
`;
const CALLS = `
broadcast('app started');
broadcast('checkout started', { cartId: 'c1' }, origin('CheckoutButton'));
launchPods(() => broadcast('saved', origin('Editor')), origin('Toolbar'));
`;
const WITHOUT_DEVTOOLS = `import { pod, satellite } from 'rocket-state';${APP}`;
/** Calls `broadcast()` everywhere, and enables the bridge in development only. */
const BROADCASTS_BEHIND_A_CHECK = `import { launchPods, origin, pod, satellite } from 'rocket-state';
import { broadcast, rocketStateReduxDevTools } from 'rocket-state/devtools';
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}${APP}${CALLS}`;
/** Enables the bridge in development and never imports `broadcast`. */
const BRIDGE_WITHOUT_BROADCAST = `import { pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}${APP}`;
/** The smallest app that calls it: what `broadcast()` costs by itself. */
const ONLY_BROADCAST = `import { broadcast } from 'rocket-state/devtools';
broadcast('checkout started');`;

/**
 * What only the bridge contains: the extension's global and the form of its action
 * types (`reduxDevTools.ts`), the path it reports to and the tag of a value it cannot
 * read (`mcpSender.ts`), the name of an unlabelled pod (`resolveEvent.ts`), the tag of a
 * loop (`wireJson.ts`) and the address of the server (`src/mcp/wire.ts`).
 */
const BRIDGE_MARKS = [
  '__REDUX_DEVTOOLS_EXTENSION__',
  '[origin]',
  '/events',
  'Unserializable',
  '(unlabelled pod)',
  'Circular',
  '127.0.0.1',
];
/** The call `broadcast()` makes: the bridge has the name too, in a comparison only. */
const BROADCAST_CALL = /\(\s*["'`]broadcast["'`],/;

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-broadcast-'));

const BUNDLERS = {
  async esbuild(entry, mode) {
    const outfile = join(workFolder, 'out-esbuild.js');
    await esbuild.build({
      entryPoints: [entry],
      outfile,
      bundle: true,
      minify: true,
      format: 'esm',
      target: 'es2020',
      define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
      alias: ENTRIES,
      logLevel: 'silent',
    });
    return readFile(outfile, 'utf8');
  },
  async rollup(entry, mode) {
    const bundle = await rollup({
      input: entry,
      treeshake: true,
      onwarn: () => {},
      plugins: [
        {
          name: 'rocket-state-from-dist',
          resolveId: (specifier) => ENTRIES[specifier] ?? null,
          transform: (code, id) =>
            id === entry ? code.replaceAll('process.env.NODE_ENV', JSON.stringify(mode)) : null,
        },
      ],
    });
    const { output } = await bundle.generate({ format: 'es' });
    await bundle.close();
    return output.map((chunk) => chunk.code ?? '').join('\n');
  },
  async rolldown(entry, mode) {
    const bundle = await rolldown({
      input: entry,
      resolve: { alias: ENTRIES },
      transform: { define: { 'process.env.NODE_ENV': JSON.stringify(mode) } },
      logLevel: 'silent',
    });
    const { output } = await bundle.generate({ format: 'esm', minify: true });
    await bundle.close();
    return output.map((chunk) => chunk.code ?? '').join('\n');
  },
};

async function bundle(bundlerName, source, mode) {
  const entry = join(workFolder, `entry-${bundlerName}.js`);
  await writeFile(entry, source);
  return BUNDLERS[bundlerName](entry, mode);
}

/** Every built module of the library, by its path under `dist/`. */
async function builtModules(folder = 'dist') {
  const names = await readdir(join(repositoryFolder, folder), { withFileTypes: true });
  const paths = await Promise.all(
    names.map((entry) => {
      const path = `${folder}/${entry.name}`;
      if (entry.isDirectory()) {
        return builtModules(path);
      }
      return /\.(js|cjs|mjs)$/.test(entry.name) && path !== 'dist/cli.js' ? [path] : [];
    }),
  );
  return paths.flat();
}

/** The type of every action the stand-in extension is sent, in order, until `disable()`. */
function recordActions(rocketStateReduxDevTools) {
  const types = [];
  globalThis.__REDUX_DEVTOOLS_EXTENSION__ = {
    connect: () => ({ init() {}, send: (action) => types.push(action.type) }),
  };
  rocketStateReduxDevTools.enable();
  return types;
}

/** One built devtools entry's `broadcast()`, reaching the bridge another one enabled. */
function checkAcrossEntries({ broadcast, rocketStateReduxDevTools, origin, launchPods, where }) {
  const types = recordActions(rocketStateReduxDevTools);
  try {
    broadcast('app started');
    broadcast('checkout started', { cartId: 'c1' }, origin('CheckoutButton'));
    launchPods(() => broadcast('saved'), origin('Toolbar'));
  } finally {
    rocketStateReduxDevTools.disable();
    delete globalThis.__REDUX_DEVTOOLS_EXTENSION__;
  }
  assert.deepEqual(
    types,
    [
      'broadcast/app started',
      'broadcast/checkout started [origin] CheckoutButton',
      'broadcast/saved [origin] Toolbar',
    ],
    `${where}: broadcast() reached the bridge, and the origins of the core entry were told apart`,
  );
}

try {
  const withoutDevtools = await bundle('esbuild', WITHOUT_DEVTOOLS, 'production');
  for (const bundlerName of Object.keys(BUNDLERS)) {
    const production = await bundle(bundlerName, BROADCASTS_BEHIND_A_CHECK, 'production');
    const development = await bundle(bundlerName, BROADCASTS_BEHIND_A_CHECK, 'development');
    for (const mark of BRIDGE_MARKS) {
      assert.ok(development.includes(mark), `${bundlerName}: the development build reports (it contains ${mark})`);
      assert.ok(
        !production.includes(mark),
        `${bundlerName}: the production build contains ${mark}: the bridge was not left out`,
      );
    }
    // (A bundler that sees the bridge's listener is never set in production may drop the
    // calls altogether, the core's hook with them: Rollup does, esbuild keeps them)
    const keepsTheCalls = BROADCAST_CALL.test(production);
    assert.match(development, BROADCAST_CALL, `${bundlerName}: the development build calls broadcast()`);
    const withoutBroadcast = await bundle(bundlerName, BRIDGE_WITHOUT_BROADCAST, 'development');
    assert.doesNotMatch(
      withoutBroadcast,
      BROADCAST_CALL,
      `${bundlerName}: an app that enables the bridge and never imports broadcast ships it`,
    );
    console.log(
      `${bundlerName}: none of the bridge in a production build, broadcast() ${keepsTheCalls ? 'kept' : 'dropped with its calls'} ` +
        `(${production.length} bytes, ${development.length} with the bridge)`,
    );
  }

  // What the calls cost by themselves, past an app that never imports the bridge
  const production = await bundle('esbuild', BROADCASTS_BEHIND_A_CHECK, 'production');
  assert.match(production, BROADCAST_CALL, 'esbuild: the production build calls broadcast()');
  const gzipped = (text) => gzipSync(text, { level: 9 }).length;
  const onlyBroadcast = await bundle('esbuild', ONLY_BROADCAST, 'production');
  const withOneCall = await bundle(
    'esbuild',
    `import { broadcast } from 'rocket-state/devtools';${WITHOUT_DEVTOOLS}broadcast('checkout started');`,
    'production',
  );
  console.log(
    `esbuild, minified and gzipped: one broadcast() call adds ${gzipped(withOneCall) - gzipped(withoutDevtools)} bytes ` +
      `(${withOneCall.length - withoutDevtools.length} minified) to an app of the core`,
  );
  console.log(
    `esbuild, minified and gzipped: an app that only calls broadcast() is ${gzipped(onlyBroadcast)} bytes ` +
      `(${onlyBroadcast.length} minified); the app above ships ${gzipped(production) - gzipped(withoutDevtools)} ` +
      `bytes more than without its broadcasts and the bridge (the calls and origin() included)`,
  );

  // No built file of another entry holds `broadcast()`: an app that never imports
  // rocket-state/devtools cannot ship it. (`rocket-state/adapters` has one of its own, for
  // an app without pods, which goes to the session and not through the core's hook:
  // `tests/dist/adaptersStripped.mjs` checks what that entry carries)
  for (const path of await builtModules()) {
    if (path.startsWith('dist/devtools/') || path.startsWith('dist/adapters/index.')) {
      continue;
    }
    const code = await readFile(join(repositoryFolder, path), 'utf8');
    assert.ok(
      !code.includes('broadcast'),
      `${path} holds broadcast(): only rocket-state/devtools and rocket-state/adapters may`,
    );
  }

  // One engine across entries: ESM, CommonJS, and Node's own resolution, where an
  // `import` of the package is handed its CommonJS build
  const require = createRequire(import.meta.url);
  const esm = {
    ...(await import('../../dist/index.js')),
    ...(await import('../../dist/devtools/index.js')),
  };
  checkAcrossEntries({ ...esm, where: 'ESM' });
  const cjs = { ...require('../../dist/index.cjs'), ...require('../../dist/devtools/index.cjs') };
  checkAcrossEntries({ ...cjs, where: 'CJS' });
  const importedDevtools = await import('rocket-state/devtools');
  const requiredDevtools = require('rocket-state/devtools');
  const requiredCore = require('rocket-state');
  checkAcrossEntries({
    broadcast: requiredDevtools.broadcast,
    rocketStateReduxDevTools: importedDevtools.rocketStateReduxDevTools,
    origin: (await import('rocket-state')).origin,
    launchPods: requiredCore.launchPods,
    where: "Node: import 'rocket-state/devtools' and 'rocket-state', require() them too",
  });
  console.log(
    'dist: broadcast() of rocket-state/devtools reaches the bridge in ESM, in CJS, and in Node across import and require',
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
