// Where does the JavaScript time of one benchmark operation go?
//
//   node benchmarks/krausest/profile.mjs --app rocket-keyed --benchmark 01 [--runs 15] [--top 30]
//   node benchmarks/krausest/profile.mjs --app rocket-keyed --benchmark 03 --calls [--top 30]
//
// Builds the app without minification (so function names are readable), runs the
// operation with Chrome's sampling profiler on, and prints the self time of every
// function, grouped by where the code comes from: Rocket State, React, the app, or
// another library. It is a tool for finding what to optimise; the numbers that are
// published come from `run.mjs`, never from here (the profiler itself slows code down).
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DURATION_BENCHMARKS, domMismatch } from './lib/benchmarks.mjs';
import { detectChromePath, launchChrome } from './lib/chrome.mjs';
import { startStaticServer } from './lib/server.mjs';
import {
  collectGarbage,
  createStepContext,
  nextFrames,
  openApp,
  waitForResultInPage,
} from './lib/session.mjs';

const benchFolder = dirname(fileURLToPath(import.meta.url));
const repositoryFolder = resolve(benchFolder, '../..');
const profileFolder = join(benchFolder, '.tmp', 'profile');
// `--library <folder>` profiles the app against another build of Rocket State (to
// compare two versions of the library while working on it); the default is ./dist
const libraryOption = process.argv.indexOf('--library');
const libraryFolder =
  libraryOption === -1 ? join(repositoryFolder, 'dist') : resolve(process.argv[libraryOption + 1]);

function readOption(name, fallback) {
  const position = process.argv.indexOf(`--${name}`);
  return position === -1 ? fallback : process.argv[position + 1];
}

const appName = readOption('app', 'rocket-keyed');
const benchmarkPrefix = readOption('benchmark', '01');
const runs = Number(readOption('runs', '15'));
const topCount = Number(readOption('top', '30'));
const benchmark = DURATION_BENCHMARKS.find((candidate) => candidate.id.startsWith(benchmarkPrefix));
if (benchmark === undefined) {
  throw new Error(`No duration benchmark starts with "${benchmarkPrefix}"`);
}

async function buildUnminified() {
  const rootRequire = createRequire(join(repositoryFolder, 'package.json'));
  const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
  const { build } = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
  const outFolder = join(profileFolder, appName);
  await rm(outFolder, { recursive: true, force: true });
  await mkdir(outFolder, { recursive: true });
  await build({
    entryPoints: [join(benchFolder, 'apps', `${appName}.jsx`)],
    outfile: join(outFolder, 'main.js'),
    absWorkingDir: repositoryFolder,
    bundle: true,
    minify: false,
    format: 'iife',
    target: 'es2020',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: {
      'rocket-state/react': join(libraryFolder, 'react/index.js'),
      'rocket-state': join(libraryFolder, 'index.js'),
    },
    legalComments: 'none',
    logLevel: 'warning',
    logOverride: { 'ignored-bare-import': 'silent' },
  });
  // The page of the measured build (same stylesheet, so rows and links have their real size)
  const measuredPage = join(benchFolder, 'dist', appName, 'index.html');
  await writeFile(join(outFolder, 'index.html'), await readFile(measuredPage, 'utf8'));
  return join(outFolder, 'main.js');
}

/** esbuild writes `// path/of/module.js` above each module: the start line of every module. */
async function readModuleStarts(bundlePath) {
  const lines = (await readFile(bundlePath, 'utf8')).split('\n');
  const starts = [];
  lines.forEach((line, index) => {
    const match = /^\s*\/\/ ((?:\.\.\/)*(?:node_modules|dist|benchmarks)\/\S+)$/.exec(line);
    if (match !== null) {
      starts.push({ line: index, module: match[1] });
    }
  });
  return starts;
}

function findModule(moduleStarts, lineNumber) {
  let found = '(bundle prelude)';
  for (const start of moduleStarts) {
    if (start.line > lineNumber) {
      break;
    }
    found = start.module;
  }
  return found;
}

function groupOf(moduleName) {
  if (moduleName.startsWith('dist/')) {
    return 'Rocket State';
  }
  if (moduleName.includes('benchmarks/krausest/apps')) {
    return 'the app';
  }
  if (
    /node_modules\/(?:\.pnpm\/)?(?:react|react-dom|scheduler|use-sync-external-store)[@/+]/.test(
      moduleName,
    )
  ) {
    return 'React';
  }
  return moduleName.startsWith('(') ? moduleName : 'another library';
}

/** Self time in microseconds per profile node, from the sample stream. */
function selfTimes(profile) {
  const times = new Map();
  profile.samples.forEach((nodeId, index) => {
    times.set(nodeId, (times.get(nodeId) ?? 0) + (profile.timeDeltas[index] ?? 0));
  });
  return times;
}

async function profileOnce(browser, origin) {
  const session = await openApp(browser, origin, appName);
  const { page, cdp } = session;
  try {
    const ctx = createStepContext(session, `${appName} ${benchmark.id}`);
    await benchmark.prepare(ctx);
    const expect = benchmark.expect(ctx);
    await page.hover(benchmark.selector);
    await nextFrames(page);
    await collectGarbage(cdp);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 50 });
    await cdp.send('Profiler.start');
    await page.click(benchmark.selector);
    await page.evaluate(waitForResultInPage, expect, domMismatch.toString(), 30_000);
    const { profile } = await cdp.send('Profiler.stop');
    return profile;
  } finally {
    await page.close();
  }
}

/**
 * `--calls`: how many times every function of the app's script is called by one
 * operation (exact counts from Chrome's coverage, not samples).
 */
async function countCallsOnce(browser, origin) {
  const session = await openApp(browser, origin, appName);
  const { page, cdp } = session;
  try {
    const ctx = createStepContext(session, `${appName} ${benchmark.id}`);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
    await benchmark.prepare(ctx);
    const expect = benchmark.expect(ctx);
    await page.hover(benchmark.selector);
    await nextFrames(page);
    // Taking the counts resets them: what is taken after the click is the click alone
    await cdp.send('Profiler.takePreciseCoverage');
    await page.click(benchmark.selector);
    await page.evaluate(waitForResultInPage, expect, domMismatch.toString(), 30_000);
    const { result } = await cdp.send('Profiler.takePreciseCoverage');
    return result.find((script) => script.url.endsWith('/main.js'))?.functions ?? [];
  } finally {
    await page.close();
  }
}

async function printCallCounts(browser, origin, bundlePath, moduleStarts) {
  const bundleText = await readFile(bundlePath, 'utf8');
  const calledFunctions = (await countCallsOnce(browser, origin))
    .map(({ functionName, ranges }) => ({ functionName, ...ranges[0] }))
    .filter(({ count, functionName }) => count > 0 && functionName !== '')
    .sort((first, second) => second.count - first.count);
  const totalByGroup = new Map();
  const lines = [];
  for (const { functionName, count, startOffset } of calledFunctions) {
    const lineNumber = bundleText.slice(0, startOffset).split('\n').length - 1;
    const moduleName = findModule(moduleStarts, lineNumber);
    const group = groupOf(moduleName);
    totalByGroup.set(group, (totalByGroup.get(group) ?? 0) + count);
    lines.push(`${String(count).padStart(8)}  ${group} | ${functionName}`);
  }
  console.log(`\n${appName}, ${benchmark.id} (${benchmark.name}): calls made by one operation`);
  for (const [group, count] of totalByGroup) {
    console.log(`${String(count).padStart(8)}  ${group} (all functions)`);
  }
  console.log(`\nTop ${topCount} functions:\n${lines.slice(0, topCount).join('\n')}`);
}

const bundlePath = await buildUnminified();
const moduleStarts = await readModuleStarts(bundlePath);
const server = await startStaticServer(profileFolder);
const browser = await launchChrome({ chromePath: detectChromePath(), headless: false });
if (process.argv.includes('--calls')) {
  try {
    await printCallCounts(browser, server.origin, bundlePath, moduleStarts);
  } finally {
    await browser.close();
    await server.close();
  }
  process.exit(0);
}

const byFunction = new Map();
const byGroup = new Map();
// `--lines <function name>`: also count the profiler's samples per source line of that function
const linesOf = readOption('lines', undefined);
const byLine = new Map();
try {
  for (let run = 0; run < runs; run += 1) {
    const profile = await profileOnce(browser, server.origin);
    const times = selfTimes(profile);
    for (const node of profile.nodes) {
      const selfMicroseconds = times.get(node.id) ?? 0;
      if (selfMicroseconds === 0) {
        continue;
      }
      const { functionName, url, lineNumber } = node.callFrame;
      // Only the app's own script is of interest: not the harness, not idle time
      if (!url.endsWith('/main.js')) {
        const special = functionName.startsWith('(') ? functionName : '(harness and browser)';
        byGroup.set(special, (byGroup.get(special) ?? 0) + selfMicroseconds);
        continue;
      }
      const moduleName = findModule(moduleStarts, lineNumber);
      const group = groupOf(moduleName);
      byGroup.set(group, (byGroup.get(group) ?? 0) + selfMicroseconds);
      const key = `${group} | ${functionName || '(anonymous)'} | ${moduleName.split('/').slice(-2).join('/')}:${lineNumber + 1}`;
      byFunction.set(key, (byFunction.get(key) ?? 0) + selfMicroseconds);
      if (functionName === linesOf) {
        for (const { line, ticks } of node.positionTicks ?? []) {
          byLine.set(line, (byLine.get(line) ?? 0) + ticks);
        }
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}

const perRun = (microseconds) => (microseconds / runs / 1000).toFixed(3).padStart(8);
console.log(
  `\n${appName}, ${benchmark.id} (${benchmark.name}): self time per run in ms, mean of ${runs} runs, no CPU throttling`,
);
console.log('\nBy origin of the code:');
for (const [group, microseconds] of [...byGroup].sort((first, second) => second[1] - first[1])) {
  console.log(`${perRun(microseconds)}  ${group}`);
}
const wanted = readOption('group', undefined);
console.log(`\nTop ${topCount} functions${wanted === undefined ? '' : ` of ${wanted}`}:`);
[...byFunction]
  .filter(([key]) => wanted === undefined || key.startsWith(wanted))
  .sort((first, second) => second[1] - first[1])
  .slice(0, topCount)
  .forEach(([key, microseconds]) => console.log(`${perRun(microseconds)}  ${key}`));
if (linesOf !== undefined) {
  const bundleLines = (await readFile(bundlePath, 'utf8')).split('\n');
  console.log(`\nSamples per line of ${linesOf} (all runs together):`);
  for (const [line, ticks] of [...byLine].sort((first, second) => first[0] - second[0])) {
    console.log(`${String(ticks).padStart(6)}  ${line}: ${bundleLines[line - 1].trim()}`);
  }
}
