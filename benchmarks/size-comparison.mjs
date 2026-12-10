// Bundle and package size comparison: Rocket State vs Legend-State 2.x and v3.
//
//   pnpm build && node benchmarks/size-comparison.mjs     (pnpm bench:size)
//
// ONE method for every library and every row: esbuild bundle + minify (ESM, es2020,
// NODE_ENV=production), react / react-dom external, then gzip level 9 and brotli
// quality 11 of the output. Rocket State is measured from its built dist/ (what npm
// users get). Results are written to benchmarks/size-comparison.json, every size in bytes.
//
// `use-sync-external-store`: Legend-State v3's React bindings import React's shim
// (`use-sync-external-store/shim/index.js`); Legend-State 2.x ships a copy of the shim
// inlined in its own react.mjs; Rocket State has its own few lines for React 16 and 17
// and no dependency on the shim. Every React row is therefore measured twice with the
// same rule for all libraries: once with the shim external, once with it bundled
// (the two are the same number for Rocket State). The shim-bundled row is the
// like-for-like one, because what 2.x and Rocket State ship can never be made external.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';

const benchDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(benchDir, '..');
const outFile = join(benchDir, 'size-comparison.json');
const rootRequire = createRequire(join(repoRoot, 'package.json'));

// esbuild is not a direct devDependency: with pnpm it is only reachable through the
// packages that depend on it (tsup). Resolved exactly like benchmarks/krausest/build.mjs.
async function loadEsbuild() {
  try {
    return await import(pathToFileURL(rootRequire.resolve('esbuild')).href);
  } catch {
    const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
    return await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  }
}

const rocketDist = {
  'rocket-state/react': join(repoRoot, 'dist/react/index.js'),
  'rocket-state': join(repoRoot, 'dist/index.js'),
};

const LIBRARIES = {
  rocket: { label: 'Rocket State', packageName: 'rocket-state' },
  legendV2: { label: 'Legend-State 2.x', packageName: '@legendapp/state' },
  legendV3: { label: 'Legend-State v3', packageName: '@legendapp/state-v3' },
};

// ---------------------------------------------------------------------------
// Entries: the same logical program for every library, written idiomatically
// ---------------------------------------------------------------------------

const ROWS = [
  {
    id: 'core-export-all',
    label: 'core, `export *`',
    react: false,
    description: 'Everything the core entry exports (no tree-shaking possible).',
    entries: {
      rocket: `export * from 'rocket-state';`,
      legendV2: `export * from '@legendapp/state';`,
      legendV3: `export * from '@legendapp/state-v3';`,
    },
  },
  {
    id: 'core-minimal',
    label: 'core, minimal usage',
    react: false,
    description:
      'One observable, one computed, one effect and one batch: what a tree-shaking bundler keeps.',
    entries: {
      rocket: `
import { launchPods, pod, satellite } from 'rocket-state';
export const count$ = pod(1);
export const double$ = pod(() => count$.get() * 2);
satellite(() => console.log(double$.get()));
launchPods(() => { count$.set(2); });`,
      legendV2: `
import { batch, computed, observable, observe } from '@legendapp/state';
export const count$ = observable(1);
export const double$ = computed(() => count$.get() * 2);
observe(() => console.log(double$.get()));
batch(() => { count$.set(2); });`,
      legendV3: `
import { batch, observable, observe } from '@legendapp/state-v3';
export const count$ = observable(1);
export const double$ = observable(() => count$.get() * 2);
observe(() => console.log(double$.get()));
batch(() => { count$.set(2); });`,
    },
  },
  {
    id: 'react-export-all',
    label: 'core + React bindings, `export *`',
    react: true,
    description: 'Everything the core and React entries export.',
    entries: {
      rocket: `export * from 'rocket-state'; export * from 'rocket-state/react';`,
      legendV2: `export * from '@legendapp/state'; export * from '@legendapp/state/react';`,
      legendV3: `export * from '@legendapp/state-v3'; export * from '@legendapp/state-v3/react';`,
    },
  },
  {
    id: 'react-minimal',
    label: 'React, minimal usage (one hook + the list component)',
    react: true,
    description: 'One observable list, one selector hook and the keyed list component.',
    entries: {
      rocket: `
import React from 'react';
import { pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';
const rows$ = pod([{ id: 1, label: 'a' }]);
export function App() {
  const count = usePodValue(() => rows$.get().length);
  return React.createElement('div', null, count,
    React.createElement(Satellite.Each, { pod: rows$, keyExtractor: (row) => row.id },
      (row$) => React.createElement('span', null, row$.label.get())));
}`,
      legendV2: `
import React from 'react';
import { observable } from '@legendapp/state';
import { For, useSelector } from '@legendapp/state/react';
const rows$ = observable([{ id: 1, label: 'a' }]);
function Row({ item$ }) { return React.createElement('span', null, useSelector(item$.label)); }
export function App() {
  const count = useSelector(() => rows$.get().length);
  return React.createElement('div', null, count, React.createElement(For, { each: rows$, item: Row }));
}`,
      legendV3: `
import React from 'react';
import { observable } from '@legendapp/state-v3';
import { For, use$ } from '@legendapp/state-v3/react';
const rows$ = observable([{ id: 1, label: 'a' }]);
function Row({ item$ }) { return React.createElement('span', null, use$(item$.label)); }
export function App() {
  const count = use$(() => rows$.get().length);
  return React.createElement('div', null, count, React.createElement(For, { each: rows$, item: Row }));
}`,
    },
  },
  {
    id: 'persist-export-all',
    label: 'core + localStorage persistence, `export *`',
    react: false,
    description:
      'Core plus everything needed to persist to localStorage. Rocket State: built into the core. ' +
      'Legend 2.x: `@legendapp/state/persist` + `persist-plugins/local-storage`. ' +
      'Legend v3: `@legendapp/state/sync` + `persist-plugins/local-storage`.',
    entries: {
      rocket: `export * from 'rocket-state';`,
      legendV2: `
export * from '@legendapp/state';
export * from '@legendapp/state/persist';
export * from '@legendapp/state/persist-plugins/local-storage';`,
      legendV3: `
export * from '@legendapp/state-v3';
export * from '@legendapp/state-v3/sync';
export * from '@legendapp/state-v3/persist-plugins/local-storage';`,
    },
  },
  {
    id: 'persist-minimal',
    label: 'core + localStorage persistence, minimal usage',
    react: false,
    description:
      "One observable object persisted to localStorage under a key, using each library's documented API.",
    entries: {
      rocket: `
import { persist, pod } from 'rocket-state';
export const settings$ = pod({ theme: 'dark' }, { persist: persist('settings') });`,
      legendV2: `
import { observable } from '@legendapp/state';
import { persistObservable } from '@legendapp/state/persist';
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage';
export const settings$ = observable({ theme: 'dark' });
persistObservable(settings$, { local: 'settings', pluginLocal: ObservablePersistLocalStorage });`,
      legendV3: `
import { observable } from '@legendapp/state-v3';
import { syncObservable } from '@legendapp/state-v3/sync';
import { ObservablePersistLocalStorage } from '@legendapp/state-v3/persist-plugins/local-storage';
export const settings$ = observable({ theme: 'dark' });
syncObservable(settings$, { persist: { name: 'settings', plugin: ObservablePersistLocalStorage } });`,
    },
  },
];

// ---------------------------------------------------------------------------
// Measuring
// ---------------------------------------------------------------------------

const BASE_EXTERNAL = ['react', 'react-dom', 'react-dom/*', 'react/*'];
const SHIM_EXTERNAL = ['use-sync-external-store', 'use-sync-external-store/*'];

function compressedSizes(buffer) {
  return {
    minified: buffer.length,
    gzip: gzipSync(buffer, { level: 9 }).length,
    brotli: brotliCompressSync(buffer, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: zlibConstants.BROTLI_MAX_QUALITY },
    }).length,
  };
}

async function measureEntry(build, contents, { shimExternal }) {
  const result = await build({
    stdin: { contents, resolveDir: repoRoot, loader: 'js', sourcefile: 'entry.js' },
    absWorkingDir: repoRoot,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    external: shimExternal ? [...BASE_EXTERNAL, ...SHIM_EXTERNAL] : BASE_EXTERNAL,
    alias: rocketDist,
    legalComments: 'none',
    write: false,
    logLevel: 'error',
    // dist/index.js re-imports a side-effect-free tsup chunk; dropping it is correct
    logOverride: { 'ignored-bare-import': 'silent' },
  });
  return compressedSizes(Buffer.from(result.outputFiles[0].contents));
}

async function measureBundles(build) {
  const rows = [];
  for (const row of ROWS) {
    const variants = row.react
      ? [
          { id: 'shimExternal', label: '`use-sync-external-store` external', shimExternal: true },
          { id: 'shimBundled', label: '`use-sync-external-store` bundled', shimExternal: false },
        ]
      : [{ id: 'default', label: 'no React', shimExternal: true }];
    for (const variant of variants) {
      const results = {};
      for (const [libraryKey, contents] of Object.entries(row.entries)) {
        results[libraryKey] = await measureEntry(build, contents, variant);
      }
      rows.push({
        id: variant.id === 'default' ? row.id : `${row.id}-${variant.id}`,
        label: row.label,
        variant: variant.label,
        description: row.description,
        entries: row.entries,
        bytes: results,
      });
    }
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Package footprint
// ---------------------------------------------------------------------------

function rocketPackFootprint() {
  try {
    const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const [pack] = JSON.parse(output);
    return {
      unpackedSize: pack.unpackedSize,
      fileCount: pack.entryCount ?? pack.files.length,
      tarballSize: pack.size,
      source:
        '`npm pack --dry-run --json` in the repository (the tarball `npm publish` would upload)',
      note: null,
    };
  } catch (error) {
    return {
      unpackedSize: null,
      fileCount: null,
      tarballSize: null,
      source: 'npm pack --dry-run',
      note: `failed: ${String(error.message ?? error).split('\n')[0]}`,
    };
  }
}

function registryFootprint(packageName, version) {
  try {
    const output = execFileSync(
      'npm',
      ['view', `${packageName}@${version}`, 'dist.unpackedSize', 'dist.fileCount', '--json'],
      {
        cwd: os.tmpdir(),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 30_000,
      },
    );
    const parsed = JSON.parse(output);
    return {
      unpackedSize: parsed['dist.unpackedSize'] ?? null,
      fileCount: parsed['dist.fileCount'] ?? null,
      tarballSize: null,
      source: `\`npm view ${packageName}@${version} dist.unpackedSize dist.fileCount\` (npm registry)`,
      note: null,
    };
  } catch (error) {
    return {
      unpackedSize: null,
      fileCount: null,
      tarballSize: null,
      source: `npm view ${packageName}@${version}`,
      note: `registry unavailable (offline?): ${String(error.message ?? error).split('\n')[0]}`,
    };
  }
}

/** Sum of the installed package's files: a cross-check that also works offline. */
async function installedFootprint(directory) {
  let size = 0;
  let files = 0;
  async function walk(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isFile()) {
        size += (await stat(path)).size;
        files += 1;
      }
    }
  }
  await walk(directory);
  return { unpackedSize: size, fileCount: files };
}

async function packageVersion(packageName) {
  return JSON.parse(await readFile(rootRequire.resolve(`${packageName}/package.json`), 'utf8'))
    .version;
}

async function measurePackages(versions) {
  const legendV2Dir = dirname(rootRequire.resolve('@legendapp/state/package.json'));
  const legendV3Dir = dirname(rootRequire.resolve('@legendapp/state-v3/package.json'));
  return {
    rocket: { version: versions['rocket-state'], ...rocketPackFootprint() },
    legendV2: {
      version: versions['@legendapp/state'],
      ...registryFootprint('@legendapp/state', versions['@legendapp/state']),
      installed: await installedFootprint(legendV2Dir),
    },
    legendV3: {
      version: versions['@legendapp/state-v3'],
      ...registryFootprint('@legendapp/state', versions['@legendapp/state-v3']),
      installed: await installedFootprint(legendV3Dir),
    },
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  if (!existsSync(rocketDist['rocket-state']) || !existsSync(rocketDist['rocket-state/react'])) {
    console.error('Rocket State dist/ is missing: run `pnpm build` before `pnpm bench:size`.');
    process.exit(1);
  }
  const esbuild = await loadEsbuild();
  const rocketPackage = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
  const versions = {
    'rocket-state': rocketPackage.version,
    '@legendapp/state': await packageVersion('@legendapp/state'),
    '@legendapp/state-v3': await packageVersion('@legendapp/state-v3'),
    // Not a dependency of this package any more: read the copy Legend-State v3 installs
    'use-sync-external-store': JSON.parse(
      await readFile(
        createRequire(rootRequire.resolve('@legendapp/state-v3/package.json')).resolve(
          'use-sync-external-store/package.json',
        ),
        'utf8',
      ),
    ).version,
  };
  let npmVersion = null;
  try {
    npmVersion = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim();
  } catch {
    npmVersion = null;
  }

  const bundles = await measureBundles(esbuild.build);
  const packages = await measurePackages(versions);

  const report = {
    generatedAt: new Date().toISOString(),
    method: {
      bundler:
        'esbuild bundle + minify, format esm, target es2020, platform browser, process.env.NODE_ENV="production", legal comments removed',
      external:
        'react, react-dom always external. React rows: once with use-sync-external-store external, once bundled (same rule for every library)',
      compression: 'gzip level 9 (zlib) and brotli quality 11 (zlib) of the minified output',
      rocketStateSource:
        'built dist/ (dist/index.js, dist/react/index.js), aliased exactly like benchmarks/krausest/build.mjs',
      packageFootprint:
        'Rocket State: npm pack --dry-run --json (unpackedSize, entryCount). Legend-State: npm view <name>@<version> dist.unpackedSize dist.fileCount; ' +
        'installed = files in node_modules (cross-check, works offline)',
      units: 'bytes',
    },
    tools: { esbuild: esbuild.version, node: process.version, npm: npmVersion },
    versions,
    libraries: LIBRARIES,
    bundles,
    packages,
    claims: [
      {
        library: 'legendV2',
        text: '4kb',
        bytes: 4 * 1024,
        scope:
          'unspecified (Legend-State documentation; it does not say which entry, nor minified / gzip / brotli)',
        note: 'A published claim, not a measurement. 4kb is read as 4 x 1024 bytes.',
      },
    ],
  };
  await writeFile(outFile, JSON.stringify(report, null, 2) + '\n');

  const kb = (bytes) =>
    bytes === null || bytes === undefined ? 'n/a' : `${(bytes / 1024).toFixed(2)} KB`;
  console.log(
    'row'.padEnd(52) +
      'Rocket (gzip)'.padStart(14) +
      'Legend 2 (gzip)'.padStart(17) +
      'Legend v3 (gzip)'.padStart(18),
  );
  for (const row of bundles) {
    console.log(
      `${row.id}`.padEnd(52) +
        kb(row.bytes.rocket.gzip).padStart(14) +
        kb(row.bytes.legendV2.gzip).padStart(17) +
        kb(row.bytes.legendV3.gzip).padStart(18),
    );
  }
  for (const [key, footprint] of Object.entries(packages)) {
    console.log(
      `${key} package: unpacked ${kb(footprint.unpackedSize)}, ${footprint.fileCount ?? 'n/a'} files${footprint.note ? ` (${footprint.note})` : ''}`,
    );
  }
  console.log(`\nWritten to ${outFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
