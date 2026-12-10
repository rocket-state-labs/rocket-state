// Runs the krausest js-framework-benchmark reproduction (Rocket State vs Legend-State)
// in real Chrome. See benchmarks/krausest/README.md.
//
//   node benchmarks/krausest/run.mjs [--apps a,b] [--benchmarks 01,05] [--runs 10] [--cpu-runs 40]
//        [--startup-runs 5] [--first-paint-runs 30] [--no-startup] [--headless] [--out file.json]
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DURATION_BENCHMARKS, MEMORY_BENCHMARKS, domMismatch } from './lib/benchmarks.mjs';
import { detectChromePath, launchChrome, measureFramesPerSecond, VIEWPORT } from './lib/chrome.mjs';
import { startStaticServer } from './lib/server.mjs';
import {
  assertDom,
  BenchmarkFailure,
  collectGarbage,
  createStepContext,
  nextFrames,
  openApp,
  usedHeapMegabytes,
  waitForResultInPage,
} from './lib/session.mjs';
import { measureFirstPaint, measureStartupSample } from './lib/startup.mjs';
import { CI_METHOD, summarize } from './lib/stats.mjs';
import { measureClick, parseTrace, TRACE_CATEGORIES } from './lib/trace.mjs';

const benchDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(benchDir, '../..');
const distDir = join(benchDir, 'dist');

// The apps a plain run measures: Rocket State and every state library it is compared with
const DEFAULT_APPS = [
  'legend-keyed',
  'legend-optimized',
  'legend-v3-keyed',
  'legend-v3-optimized',
  'rocket-keyed',
  'rocket-recycled',
  'zustand',
  'redux-hooks',
  'redux-toolkit',
  'jotai',
  'mobx',
  'valtio',
  'recoil',
];
// React with no library is not a competitor and is not part of the comparison. Its app
// is still built (the bytes a library adds are counted against it) and can be measured
// by name, which is useful when looking for what a library costs: `--apps react-hooks`.
const ALL_APPS = [...DEFAULT_APPS, 'react-hooks'];
// The official runner: 15 runs of every CPU benchmark (plus a benchmark's own extra runs)
const OFFICIAL_CPU_RUNS = 15;
const RESULT_TIMEOUT_MS = 60_000;
// Chrome draws on a 60 Hz clock: the paint that ends a measurement waits for its next tick
const FRAME_INTERVAL_MS = 1000 / 60;
// How long the machine is watched, before Chrome starts, to see what else is using it
const QUIET_CHECK_MILLISECONDS = 3_000;

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const options = {
    apps: DEFAULT_APPS,
    benchmarks: undefined,
    // `undefined` means the official counts; `--runs N` means exactly N of everything
    runs: undefined,
    // More (or fewer) runs of the CPU benchmarks only, in place of the official 15:
    // `--cpu-runs N`, or KRAUSEST_CPU_RUNS=N for `pnpm bench:compare`. A benchmark's own
    // extra runs are still added. More runs narrow the intervals; nothing else changes.
    cpuRuns: process.env.KRAUSEST_CPU_RUNS ? Number(process.env.KRAUSEST_CPU_RUNS) : undefined,
    memoryRuns: 5,
    startupRuns: 5,
    // First paint follows the server's compression time, whose spread over builds is about
    // 3 ms (sd): it takes this many interleaved samples, each with another build comment
    firstPaintRuns: 30,
    startup: true,
    // A window on the screen, as the official runner has (see `launchChrome`)
    headless: false,
    out: join(benchDir, 'results.json'),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = () => {
      index += 1;
      if (argv[index] === undefined) {
        throw new Error(`${flag} needs a value`);
      }
      return argv[index];
    };
    if (flag === '--apps')
      options.apps = value()
        .split(',')
        .map((app) => app.trim());
    else if (flag === '--benchmarks')
      options.benchmarks = value()
        .split(',')
        .map((id) => id.trim());
    else if (flag === '--runs') {
      options.runs = Number(value());
      options.memoryRuns = options.runs;
    } else if (flag === '--cpu-runs') options.cpuRuns = Number(value());
    else if (flag === '--startup-runs') options.startupRuns = Number(value());
    else if (flag === '--first-paint-runs') options.firstPaintRuns = Number(value());
    else if (flag === '--no-startup') options.startup = false;
    else if (flag === '--headless') options.headless = true;
    else if (flag === '--out') options.out = resolve(value());
    else throw new Error(`Unknown flag ${flag}`);
  }
  // A name starting with `ab-` is a build put into dist/ by hand, to compare two
  // versions of one library in the same session while working on it
  const unknownApps = options.apps.filter(
    (app) => !ALL_APPS.includes(app) && !app.startsWith('ab-'),
  );
  if (unknownApps.length > 0) {
    throw new Error(`Unknown app(s): ${unknownApps.join(', ')}. Known: ${ALL_APPS.join(', ')}`);
  }
  if (
    !(options.runs === undefined || options.runs >= 1) ||
    !(options.cpuRuns === undefined || options.cpuRuns >= 1) ||
    !(options.startupRuns >= 1) ||
    !(options.firstPaintRuns >= 1)
  ) {
    throw new Error(
      '--runs, --cpu-runs, --startup-runs and --first-paint-runs must be positive numbers',
    );
  }
  return options;
}

/**
 * `--benchmarks 01,05` matches by id prefix: "31" selects the Lighthouse rows (31 to 33), and
 * "43" first paint, which is measured on its own since 2026-11-30.
 */
function isSelected(options, benchmarkId) {
  return (
    options.benchmarks === undefined ||
    options.benchmarks.some((prefix) => benchmarkId.startsWith(prefix))
  );
}

// ---------------------------------------------------------------------------
// Ordering: run 1 of every app, then run 2 of every app, ... The app order is
// rotated on every run so no app is always first (fresh-browser) or last.
// ---------------------------------------------------------------------------

function interleavedSchedule(apps, runs) {
  const schedule = [];
  for (let run = 0; run < runs; run += 1) {
    for (let offset = 0; offset < apps.length; offset += 1) {
      schedule.push({ run, appName: apps[(run + offset) % apps.length] });
    }
  }
  return schedule;
}

// ---------------------------------------------------------------------------
// Samples
// ---------------------------------------------------------------------------

/**
 * Puts the measured click at a random point of Chrome's frame cycle.
 *
 * The steps before the click end on an animation frame (`nextFrames`) and then take a
 * time of their own in each app (collecting its garbage, mostly). Without this wait,
 * each app's click therefore lands at its own, nearly fixed point of the 16.7 ms cycle,
 * and the paint that ends the measurement waits for the next tick of that cycle: an app
 * whose click lands just right never waits, another one waits in most samples. Measured
 * on remove row: the same Rocket State app took 14.9 ms with its click locked to the
 * cycle and 13.8 ms without, while Recoil's took 14.0 and 13.9. The official runner has
 * no frame-aligned step before its click, so its click is anywhere in the cycle; this
 * wait puts ours there too. It is over before the click starts and is not measured.
 */
function waitForRandomFramePhase() {
  return new Promise((resolveWait) => {
    setTimeout(resolveWait, Math.random() * FRAME_INTERVAL_MS);
  });
}

async function measureDurationSample(browser, origin, appName, benchmark) {
  const description = `${appName} ${benchmark.id}`;
  const session = await openApp(browser, origin, appName);
  const { page, cdp } = session;
  try {
    const ctx = createStepContext(session, description);
    await benchmark.prepare(ctx);
    const expect = benchmark.expect(ctx);

    // Put the pointer on the target first, so hover style changes are not part of the measurement
    await page.hover(benchmark.selector);
    await nextFrames(page);
    await collectGarbage(cdp);

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: benchmark.throttle });
    let traceBuffer;
    let mismatch;
    try {
      await page.tracing.start({ categories: TRACE_CATEGORIES });
      await waitForRandomFramePhase();
      // A real, trusted mouse click (CDP Input.dispatchMouseEvent): React treats it as a discrete event
      await page.click(benchmark.selector);
      mismatch = await page.evaluate(
        waitForResultInPage,
        expect,
        domMismatch.toString(),
        RESULT_TIMEOUT_MS,
      );
      traceBuffer = await page.tracing.stop();
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    if (mismatch !== '') {
      throw new BenchmarkFailure(
        `${description}: the measured action did not do the work (${mismatch})`,
      );
    }
    await assertDom(session, expect, description);
    return measureClick(parseTrace(traceBuffer));
  } finally {
    await page.close();
  }
}

async function measureMemorySample(browser, origin, appName, benchmark) {
  const description = `${appName} ${benchmark.id}`;
  const session = await openApp(browser, origin, appName);
  try {
    await benchmark.prepare(createStepContext(session, description));
    await assertDom(session, benchmark.expect, description);
    await nextFrames(session.page);
    await collectGarbage(session.cdp);
    return usedHeapMegabytes(session.cdp);
  } finally {
    await session.page.close();
  }
}

// ---------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------

// A single self-overwriting status line; skipped when output is redirected to a file
/** Processor time used since the machine started, summed over every core. */
function readProcessorTimes() {
  let busy = 0;
  let total = 0;
  for (const { times } of os.cpus()) {
    const coreTotal = times.user + times.nice + times.sys + times.irq + times.idle;
    busy += coreTotal - times.idle;
    total += coreTotal;
  }
  return { busy, total };
}

/** The share of all processor time, in percent, that was in use between two readings. */
function processorSharePercent(earlier, later) {
  const total = later.total - earlier.total;
  return total === 0 ? 0 : Math.round(((later.busy - earlier.busy) / total) * 1000) / 10;
}

/**
 * How busy the machine is with other programs: the share of processor time in use
 * over a few seconds, taken before this run has started Chrome. (A load average
 * does not say this: it is 3 to 5 on a desktop whose processors are 96% idle, and
 * it still remembers the build that ran just before.)
 */
async function measureProcessorInUse(milliseconds) {
  const earlier = readProcessorTimes();
  await new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));
  return processorSharePercent(earlier, readProcessorTimes());
}

let processorTimesAtLastNote = readProcessorTimes();

/**
 * Records the share of processor time in use since the previous note, under the
 * name of the benchmark that was just measured. The run's own Chrome is part of
 * it; a benchmark far above its neighbours had company on the machine.
 */
/**
 * What the machine runs on: "AC" or "battery", with the charge. A laptop on a low
 * battery is given less power (clear rows took 29 ms instead of 16 at about 20%
 * charge), which the share of processor time in use does not show. `undefined`
 * where it cannot be asked (not macOS, or a machine without a battery).
 */
function readPowerSource() {
  if (process.platform !== 'darwin') {
    return undefined;
  }
  try {
    const report = execFileSync('pmset', ['-g', 'batt'], { encoding: 'utf8' });
    const charge = /(\d+)%/.exec(report);
    if (charge === null) {
      return undefined;
    }
    return `${report.includes("'AC Power'") ? 'AC' : 'battery'} ${charge[1]}%`;
  } catch {
    return undefined;
  }
}

function noteProcessorInUse(results, benchmarkId) {
  const powerSource = readPowerSource();
  if (powerSource !== undefined) {
    results.metadata.machine.powerSourceByBenchmark[benchmarkId] = powerSource;
  }
  const processorTimes = readProcessorTimes();
  // A phase that measured nothing (not selected with --benchmarks) took no time worth a figure
  const secondsPerCore =
    (processorTimes.total - processorTimesAtLastNote.total) / os.cpus().length / 1000;
  if (secondsPerCore >= 1) {
    results.metadata.machine.processorInUseByBenchmark[benchmarkId] = processorSharePercent(
      processorTimesAtLastNote,
      processorTimes,
    );
  }
  processorTimesAtLastNote = processorTimes;
}

/** Notes how often Chrome's window was given a frame when this benchmark had been measured. */
async function noteFramesPerSecond(chrome, results, benchmarkId) {
  results.metadata.machine.framesPerSecondByBenchmark[benchmarkId] = await measureFramesPerSecond(
    chrome.browser,
  );
}

function progress(message) {
  if (process.stdout.isTTY) {
    process.stdout.write(`\r\x1b[K${message}`);
  }
}

// ---------------------------------------------------------------------------
// A tab that closes under the harness
// ---------------------------------------------------------------------------

/** How often one sample is attempted before the run gives up. */
const MAX_SAMPLE_ATTEMPTS = 3;

/** `true` for the errors puppeteer raises when a tab or the browser itself went away. */
function isLostTab(error) {
  return error?.name === 'TargetCloseError' || error?.name === 'ProtocolError';
}

/**
 * Takes one sample. A tab or a browser that goes away in the middle of it (Chrome
 * ended a renderer, the window was closed) says nothing about any app: that sample
 * is taken again in a fresh tab, in a fresh browser if need be, and counted in
 * `metadata.machine.retriedSamples` so that the report can say so. An app that did not do
 * the work (`BenchmarkFailure`) still fails the run at once.
 */
async function takeSample(chrome, results, benchmarkId, measure) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await measure(chrome.browser);
    } catch (error) {
      if (!isLostTab(error) || attempt === MAX_SAMPLE_ATTEMPTS) {
        throw error;
      }
      const retriedSamples = results.metadata.machine.retriedSamples;
      retriedSamples[benchmarkId] = (retriedSamples[benchmarkId] ?? 0) + 1;
      console.error(
        `\n${benchmarkId}: a tab went away (${error.message}); taking that sample again`,
      );
      if (!chrome.browser.connected) {
        chrome.browser = await launchChrome(chrome.launchOptions);
      }
    }
  }
}

async function runDurationBenchmarks(chrome, origin, options, results) {
  for (const benchmark of DURATION_BENCHMARKS.filter((candidate) =>
    isSelected(options, candidate.id),
  )) {
    const samples = Object.fromEntries(options.apps.map((app) => [app, []]));
    const runs =
      options.runs ?? (options.cpuRuns ?? OFFICIAL_CPU_RUNS) + (benchmark.extraRuns ?? 0);
    for (const { run, appName } of interleavedSchedule(options.apps, runs)) {
      progress(`${benchmark.id} run ${run + 1}/${runs} ${appName}`);
      samples[appName].push(
        await takeSample(chrome, results, benchmark.id, (browser) =>
          measureDurationSample(browser, origin, appName, benchmark),
        ),
      );
    }
    noteProcessorInUse(results, benchmark.id);
    await noteFramesPerSecond(chrome, results, benchmark.id);
    for (const appName of options.apps) {
      const appSamples = samples[appName];
      results.apps[appName][benchmark.id] = {
        kind: 'duration',
        name: benchmark.name,
        cpuThrottling: benchmark.throttle,
        durationMs: {
          samples: appSamples.map((sample) => sample.durationMs),
          ...summarize(appSamples.map((sample) => sample.durationMs)),
        },
        scriptMs: {
          samples: appSamples.map((sample) => sample.scriptMs),
          ...summarize(appSamples.map((sample) => sample.scriptMs)),
        },
        paintingFrames: appSamples.map((sample) => sample.paintFrames),
        frameEndEvents: [...new Set(appSamples.map((sample) => sample.endEvent))],
      };
    }
  }
}

async function runMemoryBenchmarks(chrome, origin, options, results) {
  for (const benchmark of MEMORY_BENCHMARKS.filter((candidate) =>
    isSelected(options, candidate.id),
  )) {
    const samples = Object.fromEntries(options.apps.map((app) => [app, []]));
    for (const { run, appName } of interleavedSchedule(options.apps, options.memoryRuns)) {
      progress(`${benchmark.id} run ${run + 1}/${options.memoryRuns} ${appName}`);
      samples[appName].push(
        await takeSample(chrome, results, benchmark.id, (browser) =>
          measureMemorySample(browser, origin, appName, benchmark),
        ),
      );
    }
    noteProcessorInUse(results, benchmark.id);
    for (const appName of options.apps) {
      results.apps[appName][benchmark.id] = {
        kind: 'memory',
        name: benchmark.name,
        heapMB: { samples: samples[appName], ...summarize(samples[appName]) },
      };
    }
  }
}

async function runStartupBenchmarks(browser, server, options, results, sizes) {
  const origin = server.origin;
  const lighthouseState = { failed: false, error: undefined };
  const samples = Object.fromEntries(options.apps.map((app) => [app, []]));
  if (isSelected(options, '31_startup-ci')) {
    // The first navigation Lighthouse makes in a Chrome is a cold one, and costs more
    // main thread work than every one after it. It was the first sample of the first app
    // of the list, in every run. It is made here and thrown away, so that no app has it.
    progress(`31_startup-ci warm-up ${options.apps[0]}`);
    await measureStartupSample(browser, origin, options.apps[0], lighthouseState);
    for (const { run, appName } of interleavedSchedule(options.apps, options.startupRuns)) {
      progress(`31_startup-ci run ${run + 1}/${options.startupRuns} ${appName}`);
      samples[appName].push(await measureStartupSample(browser, origin, appName, lighthouseState));
    }
  }
  // The official runner measures first paint in its size run, the only one for which it
  // switches the server's compression on. Interleaved over apps, so that a change of the
  // machine's state during the measurement is shared by every app instead of falling on one
  const firstPaintSamples = Object.fromEntries(options.apps.map((app) => [app, []]));
  if (isSelected(options, '43_first-paint')) {
    server.setCompression(true);
    try {
      for (const { run, appName } of interleavedSchedule(options.apps, options.firstPaintRuns)) {
        progress(`43_first-paint run ${run + 1}/${options.firstPaintRuns} ${appName}`);
        server.setBuildVariant(run);
        firstPaintSamples[appName].push(
          await measureFirstPaint(browser, `${origin}/${appName}/index.html`),
        );
      }
    } finally {
      server.setCompression(false);
      server.setBuildVariant(-1);
    }
  }
  for (const appName of options.apps) {
    const appSamples = samples[appName];
    if (appSamples.length > 0) {
      const methods = [...new Set(appSamples.map((sample) => sample.method))];
      results.apps[appName]['31_startup-ci'] = {
        kind: 'startup',
        name: 'consistently interactive',
        method: methods.join(' + '),
        interactiveMs: {
          samples: appSamples.map((sample) => sample.interactiveMs),
          ...summarize(appSamples.map((sample) => sample.interactiveMs)),
        },
      };
      // The official runner's other startup rows, from the same Lighthouse runs
      for (const [id, name, field] of [
        ['32_startup-bt', 'script bootup time', 'bootupMs'],
        ['33_startup-mainthreadcost', 'main thread work cost', 'mainThreadMs'],
      ]) {
        const values = appSamples.map((sample) => sample[field]).filter(Number.isFinite);
        if (values.length > 0) {
          results.apps[appName][id] = {
            kind: 'startup',
            name,
            method: methods.join(' + '),
            valueMs: { samples: values, ...summarize(values) },
          };
        }
      }
    }
    const firstPaints = firstPaintSamples[appName];
    if (firstPaints.length > 0) {
      results.apps[appName]['43_first-paint'] = {
        kind: 'startup',
        name: 'first paint',
        method:
          'paint timing entry "first-paint" of a fresh, cross-origin isolated page load served with brotli per request, no throttling; runs interleaved over apps, each run with another build comment',
        valueMs: { samples: firstPaints, ...summarize(firstPaints) },
      };
    }
    const byteWeights = appSamples
      .map((sample) => sample.totalByteWeight)
      .filter((value) => typeof value === 'number');
    results.apps[appName]['34_startup-totalbytes'] = {
      kind: 'size',
      name: 'total kilobyte weight',
      gzipBytes: sizes[appName].mainJsPlusHtml.gzip,
      brotliBytes: sizes[appName].mainJsPlusHtml.brotli,
      rawBytes: sizes[appName].mainJsPlusHtml.raw,
      mainJs: sizes[appName].mainJs,
      // Transfer size as Lighthouse saw it (uncompressed, as in the official Lighthouse run)
      lighthouseTotalByteWeight: byteWeights.length > 0 ? summarize(byteWeights).median : undefined,
    };
  }
  results.metadata.startup = {
    lighthouse: lighthouseState.failed
      ? `failed: ${lighthouseState.error}`
      : 'ok (default mobile emulation, simulated throttling)',
    staticServerCompression:
      'none for Lighthouse, CPU and memory runs; brotli (default settings) on every request for first paint; ' +
      'every index.html with Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy: as the official server',
  };
}

// ---------------------------------------------------------------------------
// Metadata and report
// ---------------------------------------------------------------------------

async function readPackageVersion(packageName) {
  const rootRequire = createRequire(join(repoRoot, 'package.json'));
  const packageJson = JSON.parse(
    await readFile(rootRequire.resolve(`${packageName}/package.json`), 'utf8'),
  );
  return packageJson.version;
}

async function collectMetadata(browser, options, processorInUseAtStart) {
  const rocketPackage = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
  return {
    date: new Date().toISOString(),
    chrome: await browser.version(),
    viewport: VIEWPORT,
    headless: options.headless,
    versions: {
      react: await readPackageVersion('react'),
      'react-dom': await readPackageVersion('react-dom'),
      '@legendapp/state': await readPackageVersion('@legendapp/state'),
      '@legendapp/state-v3': await readPackageVersion('@legendapp/state-v3'),
      zustand: await readPackageVersion('zustand'),
      redux: await readPackageVersion('redux'),
      'react-redux': await readPackageVersion('react-redux'),
      '@reduxjs/toolkit': await readPackageVersion('@reduxjs/toolkit'),
      jotai: await readPackageVersion('jotai'),
      mobx: await readPackageVersion('mobx'),
      'mobx-react-lite': await readPackageVersion('mobx-react-lite'),
      valtio: await readPackageVersion('valtio'),
      recoil: await readPackageVersion('recoil'),
      'react-18 (recoil app only)': await readPackageVersion('react-18'),
      'rocket-state': rocketPackage.version,
      'puppeteer-core': await readPackageVersion('puppeteer-core'),
      lighthouse: await readPackageVersion('lighthouse'),
      node: process.version,
    },
    machine: {
      cpu: os.cpus()[0]?.model,
      cores: os.cpus().length,
      memoryGB: Math.round(os.totalmem() / 1024 ** 3),
      os: `${os.type()} ${os.release()} (${os.platform()} ${os.arch()})`,
      // Percent of all processor time in use: before Chrome was started (other
      // programs only), and while each benchmark was measured (this run included)
      processorInUseAtStart,
      processorInUseByBenchmark: {},
      powerSourceAtStart: readPowerSource(),
      powerSourceByBenchmark: {},
      // Frames a second Chrome's window is given: the clock of the screen it is on
      framesPerSecondAtStart: await measureFramesPerSecond(browser),
      framesPerSecondByBenchmark: {},
      // How many samples of each benchmark were taken again because their tab went away
      retriedSamples: {},
    },
    runsPerBenchmark:
      options.runs ??
      `${options.cpuRuns ?? OFFICIAL_CPU_RUNS} per CPU benchmark (${(options.cpuRuns ?? OFFICIAL_CPU_RUNS) + 10} for select row; the official runner takes ${OFFICIAL_CPU_RUNS} and ${OFFICIAL_CPU_RUNS + 10}), ${options.memoryRuns} per memory benchmark`,
    startupRuns: options.startup ? options.startupRuns : 0,
    firstPaintRuns: options.startup ? options.firstPaintRuns : 0,
    confidenceInterval: CI_METHOD,
    durationMethod:
      'Chrome trace: click EventDispatch start -> end of the first Commit after the last Paint (Paint end if no Commit); ' +
      'the click is made at a random point of the 60 Hz frame cycle',
    scriptMethod:
      'sum of top-level EventDispatch(click)/RunMicrotasks/FunctionCall/TimerFire/FireAnimationFrame up to that end, harness code excluded',
    memoryMethod: 'HeapProfiler.collectGarbage x2, then Runtime.getHeapUsage usedSize / 1048576',
  };
}

const ROW_ORDER = [
  ...DURATION_BENCHMARKS.map((benchmark) => [benchmark.id, (entry) => entry.durationMs, 'ms']),
  ...MEMORY_BENCHMARKS.map((benchmark) => [benchmark.id, (entry) => entry.heapMB, 'MB']),
  ['31_startup-ci', (entry) => entry.interactiveMs, 'ms'],
];

function formatCell(stat, fastestMean) {
  const factor = stat.mean / fastestMean;
  const interval = Number.isNaN(stat.ci95) ? '' : ` ±${stat.ci95.toFixed(1)}`;
  return `${stat.mean.toFixed(1)}${interval} (${factor.toFixed(2)})`;
}

function printTable(results, apps) {
  const columnWidth = 22;
  const header = 'benchmark'.padEnd(24) + apps.map((app) => app.padStart(columnWidth)).join('');
  const lines = [header, '-'.repeat(header.length)];
  for (const [benchmarkId, pickStat, unit] of ROW_ORDER) {
    const stats = apps.map((app) => {
      const entry = results.apps[app][benchmarkId];
      return entry ? pickStat(entry) : undefined;
    });
    if (stats.every((stat) => stat === undefined)) {
      continue;
    }
    const fastestMean = Math.min(...stats.filter(Boolean).map((stat) => stat.mean));
    const cells = stats.map((stat) =>
      (stat ? formatCell(stat, fastestMean) : 'n/a').padStart(columnWidth),
    );
    lines.push(`${benchmarkId} (${unit})`.padEnd(24) + cells.join(''));
  }
  const sizeRow = (label, pick) => {
    const values = apps.map((app) => pick(results.apps[app]['34_startup-totalbytes']));
    const smallest = Math.min(...values);
    return (
      label.padEnd(24) +
      values
        .map((value) =>
          `${(value / 1024).toFixed(1)}KB (${(value / smallest).toFixed(2)})`.padStart(columnWidth),
        )
        .join('')
    );
  };
  if (apps.every((app) => results.apps[app]['34_startup-totalbytes'])) {
    lines.push(sizeRow('34_totalbytes gzip', (entry) => entry.gzipBytes));
    lines.push(sizeRow('34_totalbytes brotli', (entry) => entry.brotliBytes));
    if (
      apps.every(
        (app) =>
          typeof results.apps[app]['34_startup-totalbytes'].lighthouseTotalByteWeight === 'number',
      )
    ) {
      lines.push(sizeRow('34_totalbytes LH', (entry) => entry.lighthouseTotalByteWeight));
    }
  }
  console.log(`\nmean ±95% CI (factor vs fastest in row)\n${lines.join('\n')}`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const startedAt = Date.now();
  const sizes = JSON.parse(
    await readFile(join(distDir, 'sizes.json'), 'utf8').catch(() => {
      throw new Error(
        'benchmarks/krausest/dist is missing: run `node benchmarks/krausest/build.mjs` first.',
      );
    }),
  );
  const chromePath = detectChromePath();
  const server = await startStaticServer(distDir);
  const processorInUseAtStart = await measureProcessorInUse(QUIET_CHECK_MILLISECONDS);
  const launchOptions = { chromePath, headless: options.headless };
  // (Held in an object: a browser that goes away is replaced, see `takeSample`)
  const chrome = { browser: await launchChrome(launchOptions), launchOptions };
  processorTimesAtLastNote = readProcessorTimes();
  const results = {
    metadata: await collectMetadata(chrome.browser, options, processorInUseAtStart),
    apps: Object.fromEntries(options.apps.map((app) => [app, {}])),
  };
  console.log(
    `${results.metadata.chrome} | React ${results.metadata.versions.react} | ${results.metadata.machine.cpu} | apps: ${options.apps.join(', ')}`,
  );

  let failure;
  try {
    await runDurationBenchmarks(chrome, server.origin, options, results);
    await runMemoryBenchmarks(chrome, server.origin, options, results);
    if (options.startup) {
      await runStartupBenchmarks(chrome.browser, server, options, results, sizes);
      noteProcessorInUse(results, 'startup');
      await noteFramesPerSecond(chrome, results, 'startup');
    }
  } catch (error) {
    failure = error;
  } finally {
    progress('');
    await chrome.browser.close().catch(() => {});
    await server.close();
  }

  results.metadata.wallClockSeconds = Math.round((Date.now() - startedAt) / 1000);
  if (failure) {
    results.failure = String(failure.stack ?? failure);
    await writeFile(options.out, JSON.stringify(results, null, 2) + '\n');
    console.error(
      `\n!!! BENCHMARK FAILED !!!\n${failure.stack ?? failure}\nPartial results written to ${options.out}`,
    );
    process.exit(1);
  }
  await writeFile(options.out, JSON.stringify(results, null, 2) + '\n');
  printTable(results, options.apps);
  console.log(`\nWall clock: ${results.metadata.wallClockSeconds}s. Results: ${options.out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
