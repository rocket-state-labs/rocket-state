// Bundles the krausest benchmark apps with identical esbuild settings and
// records their raw / gzip / brotli sizes in dist/sizes.json.
//
//   node benchmarks/krausest/build.mjs        (run `pnpm build` first: Rocket State is
//                                               bundled from its built dist/ output)
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';

const benchDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(benchDir, '../..');

// esbuild is not a direct devDependency: with pnpm it is only reachable through
// the packages that depend on it (tsup), so resolve it from there if needed.
async function loadEsbuild() {
  const rootRequire = createRequire(join(repoRoot, 'package.json'));
  try {
    return await import(pathToFileURL(rootRequire.resolve('esbuild')).href);
  } catch {
    const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
    return await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  }
}
const { build } = await loadEsbuild();
const appsDir = join(benchDir, 'apps');
const distDir = join(benchDir, 'dist');

export const APP_NAMES = [
  'legend-keyed',
  'legend-optimized',
  'legend-v3-keyed',
  'legend-v3-optimized',
  'rocket-keyed',
  'rocket-recycled',
  'react-hooks',
  'zustand',
  'redux-hooks',
  'redux-toolkit',
  'jotai',
  'mobx',
  'valtio',
  'recoil',
];

// The same stylesheet for every app, so rows have a realistic layout cost
// (a bootstrap-like table with striping, padding, borders and fixed column widths).
const STYLESHEET = `
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.42857;color:#333;margin:0}
.container{width:1170px;margin:0 auto;padding:0 15px}
.jumbotron{padding:30px 15px;margin-bottom:30px;background:#eee}
.row{display:flex;flex-wrap:wrap;margin:0 -15px}
.col-md-6,.col-sm-6{width:50%;box-sizing:border-box;padding:0 15px}
h1{font-size:36px;margin:20px 0 10px}
.smallpad{padding:5px}
.btn{display:block;width:100%;padding:6px 12px;font-size:14px;border:1px solid #2e6da4;border-radius:4px;background:#337ab7;color:#fff;cursor:pointer}
.table{width:100%;max-width:100%;margin-bottom:20px;border-collapse:collapse;border-spacing:0}
.table td{padding:8px;line-height:1.42857;vertical-align:top;border-top:1px solid #ddd}
.table-striped>tbody>tr:nth-of-type(odd){background-color:#f9f9f9}
.table-hover>tbody>tr:hover{background-color:#f5f5f5}
.table>tbody>tr.danger>td{background-color:#f2dede}
td.col-md-1{width:8.33333%}
td.col-md-4{width:33.33333%}
td.col-md-6{width:50%}
a{color:#337ab7;cursor:pointer;text-decoration:none}
.glyphicon{position:relative;top:1px;display:inline-block;width:14px;height:14px;background:#a94442}
.preloadicon{position:absolute;top:-20px;left:-20px}
`.trim();

function indexHtml(appName) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${appName}</title>
<style>${STYLESHEET}</style>
</head>
<body>
<div id="main"></div>
<script src="main.js"></script>
</body>
</html>
`;
}

// Rocket State is bundled from its built output, exactly what npm users get
const rocketStateAlias = {
  'rocket-state/react': join(repoRoot, 'dist/react/index.js'),
  'rocket-state': join(repoRoot, 'dist/index.js'),
};

// Recoil is archived and crashes on React 19 (it reads internals React 19 removed), so
// its app, and only its app, is bundled with React 18.3.1. The report says so next to
// every Recoil number.
const react18Alias = {
  'react/jsx-runtime': 'react-18/jsx-runtime',
  'react-dom/client': 'react-dom-18/client',
  'react-dom': 'react-dom-18',
  react: 'react-18',
};
export const APPS_ON_REACT_18 = ['recoil'];
export const REACT_18_BASELINE = 'react-hooks-react18';

function aliasFor(appName) {
  return APPS_ON_REACT_18.includes(appName)
    ? { ...rocketStateAlias, ...react18Alias }
    : rocketStateAlias;
}

function compressedSizes(buffer) {
  return {
    raw: buffer.length,
    gzip: gzipSync(buffer, { level: 9 }).length,
    brotli: brotliCompressSync(buffer, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: zlibConstants.BROTLI_MAX_QUALITY },
    }).length,
  };
}

async function buildApp(appName, outName = appName, alias = aliasFor(appName)) {
  const outDir = join(distDir, outName);
  await mkdir(outDir, { recursive: true });
  await build({
    entryPoints: [join(appsDir, `${appName}.jsx`)],
    outfile: join(outDir, 'main.js'),
    absWorkingDir: repoRoot,
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    alias,
    legalComments: 'none',
    logLevel: 'warning',
    // dist/index.js re-imports a side-effect-free tsup chunk; dropping it is correct
    logOverride: { 'ignored-bare-import': 'silent' },
  });
  const html = indexHtml(outName);
  await writeFile(join(outDir, 'index.html'), html);

  const script = await readFile(join(outDir, 'main.js'));
  const scriptAndHtml = Buffer.concat([script, Buffer.from(html)]);
  return { mainJs: compressedSizes(script), mainJsPlusHtml: compressedSizes(scriptAndHtml) };
}

async function main() {
  if (
    !existsSync(rocketStateAlias['rocket-state']) ||
    !existsSync(rocketStateAlias['rocket-state/react'])
  ) {
    throw new Error('Rocket State dist/ output is missing: run `pnpm build` first.');
  }
  await rm(distDir, { recursive: true, force: true });
  const sizes = {};
  for (const appName of APP_NAMES) {
    sizes[appName] = await buildApp(appName);
  }
  // Never run, only measured: the plain React app on React 18, so the bytes Recoil adds
  // can be worked out against the React version its app is bundled with
  sizes[REACT_18_BASELINE] = await buildApp('react-hooks', REACT_18_BASELINE, {
    ...rocketStateAlias,
    ...react18Alias,
  });
  await writeFile(join(distDir, 'sizes.json'), JSON.stringify(sizes, null, 2) + '\n');

  console.log('app                     main.js raw   gzip   brotli   (+index.html gzip / brotli)');
  for (const [appName, size] of Object.entries(sizes)) {
    console.log(
      `${appName.padEnd(22)} ${String(size.mainJs.raw).padStart(11)} ${String(size.mainJs.gzip).padStart(6)} ` +
        `${String(size.mainJs.brotli).padStart(8)}   (${size.mainJsPlusHtml.gzip} / ${size.mainJsPlusHtml.brotli})`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
