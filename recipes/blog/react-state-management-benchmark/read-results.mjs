// read-results.mjs: reads the benchmark's stored results and prints what the article quotes from
// them, one JSON object per line. It runs no benchmark and writes nothing: every figure is in
// the repository already (benchmarks/krausest/results.json, benchmarks/krausest/README.md,
// BENCHMARKS.md). Run from a checkout: node recipes/blog/react-state-management-benchmark/read-results.mjs
import { readFileSync } from 'node:fs';

const fromRepository = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const results = JSON.parse(fromRepository('benchmarks/krausest/results.json'));
const comparison = JSON.parse(fromRepository('benchmarks/comparison.json'));
// The nine apps the report compares: Rocket State's, and one for each library it is measured against
const comparedApps = [comparison.rocket.app, ...comparison.libraries.map((library) => library.app)];
const print = (line) => console.log(JSON.stringify(line));
/** A figure to the thousandth, as precise as the article reads it. */
const rounded = (value) => Math.round(value * 1000) / 1000;

// The machine, the versions and the counts of the stored run
const { metadata } = results;
const speedRows = Object.keys(results.apps['rocket-keyed']).filter(
  (row) => results.apps['rocket-keyed'][row].kind === 'duration',
);
const memoryRow =
  Object.keys(results.apps['rocket-keyed']).find(
    (row) => results.apps['rocket-keyed'][row].kind === 'memory',
  ) ?? '';
print({
  environment: {
    cpu: metadata.machine.cpu,
    cores: metadata.machine.cores,
    memoryGB: metadata.machine.memoryGB,
    os: metadata.machine.os,
    processorInUseAtStart: metadata.machine.processorInUseAtStart,
    powerSources: [...new Set(Object.values(metadata.machine.powerSourceByBenchmark))],
    framesPerSecond: [...new Set(Object.values(metadata.machine.framesPerSecondByBenchmark))],
    headless: metadata.headless,
    chrome: metadata.chrome.replace(/^Chrome\//, ''),
    wallClockSeconds: metadata.wallClockSeconds,
    startupRuns: metadata.startupRuns,
    firstPaintRuns: metadata.firstPaintRuns,
    memoryRuns: results.apps['rocket-keyed'][memoryRow].heapMB.count,
  },
});
print({ versions: metadata.versions });
print({ apps: Object.keys(results.apps) });

// Each speed row's samples, summed up as the stored file records them
for (const row of speedRows) {
  const byApp = {};
  for (const app of comparedApps) {
    const { count, mean, median, stddev, min, max, ci95 } = results.apps[app][row].durationMs;
    byApp[app] = {
      count,
      mean: rounded(mean),
      median: rounded(median),
      stddev: rounded(stddev),
      min: rounded(min),
      max: rounded(max),
      ci95: rounded(ci95),
    };
  }
  print({ row, name: results.apps['rocket-keyed'][row].name, byApp });
}

// Every sample of one row, in the order measured, for the strip of samples
const stripRow = '07_create10k';
const strip = {};
for (const app of comparedApps) {
  strip[app] = results.apps[app][stripRow].durationMs.samples.map(
    (sample) => Math.round(sample * 100) / 100,
  );
}
print({ samplesOf: stripRow, strip });

// An earlier session of Zustand's app, as the harness's README records it ("One screen")
const readme = fromRepository('benchmarks/krausest/README.md');
const oneScreen = readme.slice(readme.indexOf('### One screen'));
const earlier = {};
for (const match of oneScreen.matchAll(/^\| ([a-z ]+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \|$/gm)) {
  earlier[match[1]] = Number(match[3]);
}
print({ earlierSession: { app: 'zustand', column: 'run 11, laptop screen', means: earlier } });

// The micro-benchmarks of the core engine: how many times faster than the faster Legend-State
const report = fromRepository('BENCHMARKS.md');
const core = report.slice(report.indexOf('### Creation'), report.indexOf('### React lists'));
const leads = [...core.matchAll(/\| ([\d.]+)x faster \| `rocket-state` \|$/gm)].map((match) =>
  Number(match[1]),
);
print({ microLeads: leads });
