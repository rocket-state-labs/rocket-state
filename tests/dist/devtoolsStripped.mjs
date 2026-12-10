// Is the DevTools bridge gone from a production build?
//
// An app imports `rocket-state/devtools` at the top of a file and calls `enable()` behind a
// check the bundler settles at build time (`process.env.NODE_ENV !== 'production'`). The docs
// promise that a production build then carries none of the bridge. This bundles such an app
// from the built library, with the bundler the library itself is built with, and looks.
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
const cart$ = pod({ items: 0 }, { identify: 'Cart' });
satellite(() => void cart$.items.get(), { identify: 'Cart logger' });
cart$.items.set(1);
`;
const WITHOUT_DEVTOOLS = `import { pod, satellite } from 'rocket-state';${APP}`;
const BEHIND_A_BUILD_TIME_CHECK = `import { pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}${APP}`;

/** What only the bridge contains: the extension's global, and the path it reports to. */
const BRIDGE_MARKS = ['__REDUX_DEVTOOLS_EXTENSION__', '/events'];

const workFolder = await mkdtemp(join(tmpdir(), 'rocket-state-stripped-'));

async function bundle(source, mode) {
  const entry = join(workFolder, 'entry.js');
  const outfile = join(workFolder, 'out.js');
  await writeFile(entry, source);
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    alias: {
      'rocket-state/devtools': join(repositoryFolder, 'dist/devtools/index.js'),
      'rocket-state': join(repositoryFolder, 'dist/index.js'),
    },
    logLevel: 'silent',
  });
  return readFile(outfile, 'utf8');
}

try {
  const withoutDevtools = await bundle(WITHOUT_DEVTOOLS, 'production');
  const production = await bundle(BEHIND_A_BUILD_TIME_CHECK, 'production');
  const development = await bundle(BEHIND_A_BUILD_TIME_CHECK, 'development');

  for (const mark of BRIDGE_MARKS) {
    assert.ok(development.includes(mark), `the development build reports (it contains ${mark})`);
    assert.ok(
      !production.includes(mark),
      `the production build still contains ${mark}: the DevTools bridge was not left out`,
    );
  }
  // Nothing of the bridge may be left behind in another form either
  assert.ok(
    Math.abs(production.length - withoutDevtools.length) < 40,
    `the production build is ${production.length - withoutDevtools.length} bytes larger than an app that never imports the bridge`,
  );
  console.log(
    `DevTools bridge: out of a production build (${production.length} bytes, ${development.length} with it).`,
  );
} finally {
  await rm(workFolder, { recursive: true, force: true });
}
