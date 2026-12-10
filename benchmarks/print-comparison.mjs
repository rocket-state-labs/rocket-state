// Prints, as one table, how Rocket State did against every state library it is
// measured against: `pnpm bench:table` (the stored results) or `pnpm bench:compare`
// (measure everything again first, about an hour, needs a local Chrome).
//
// It reads `benchmarks/comparison.json`, which `benchmarks/generate-report.mjs`
// writes from the measurements. Nothing is decided here: every verdict was made by
// the one rule in that file, and this script only lays the verdicts out. A loss is
// printed as a loss.
//
//   node benchmarks/print-comparison.mjs [--strict]
//
// `--strict` exits with code 1 unless every speed, memory and startup comparison is
// a clear win, so the table can be used as a check.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const benchmarksFolder = import.meta.dirname;
const comparison = JSON.parse(readFileSync(resolve(benchmarksFolder, 'comparison.json'), 'utf8'));
const isStrict = process.argv.includes('--strict');

/** What the Krausest run recorded about itself: the machine, and how durations were measured. */
function readRunMetadata() {
  try {
    const results = JSON.parse(
      readFileSync(resolve(benchmarksFolder, 'krausest', 'results.json'), 'utf8'),
    );
    return results.metadata;
  } catch {
    return undefined;
  }
}

/** Above this share of processor time before Chrome starts, other programs were using the machine. */
const BUSY_PERCENT_AT_START = 10;
/** A benchmark this far above the quietest one, in percent of processor time, had company. */
const BUSY_PERCENT_ABOVE_QUIETEST = 15;
const libraries = comparison.libraries;

const SHORT_LABELS = { 'Legend-State': 'Legend', 'Redux Toolkit': 'RTK' };
/** The groups of the table, in order. Bytes are shown, and counted on their own. */
const GROUP_TITLES = {
  duration: 'Speed',
  memory: 'Memory',
  startup: 'Startup',
  bytes: 'Bytes shipped (set aside for now; shown so nothing is hidden)',
};
const GROUP_ORDER = Object.keys(GROUP_TITLES);
/**
 * Rows the official results page does not publish. Looked up on 2026-11-24 (its Chrome
 * 158 results): it shows the nine duration rows, ready memory, run memory,
 * creating/clearing 1k rows, uncompressed size, compressed size and first paint. The
 * rows below are measured and shown all the same (the official runner still has the
 * code for them, and Legend-State's page shows some), but only published rows are
 * counted in the summary.
 */
const NOT_PUBLISHED_OFFICIALLY = new Set([
  '23_update5-memory',
  '26_run-10k-memory',
  '31_startup-ci',
  '32_startup-bt',
  '33_startup-mainthreadcost',
  '34_startup-totalbytes',
]);

const METRIC_WIDTH = 50;
const CELL_WIDTH = 11;

function shortLabel(library) {
  return SHORT_LABELS[library.label] ?? library.label;
}

/** `ratio` is Rocket State divided by the other library: below 1 means Rocket State is lower (better). */
function describeCell(result) {
  if (result === undefined || result.verdict === 'not run') {
    return { text: 'not run', outcome: 'none' };
  }
  const percent = `${Math.round(Math.abs(1 - result.ratio) * 100)}%`;
  switch (result.verdict) {
    case 'ahead':
      return { text: `WIN ${percent}`, outcome: 'win' };
    case 'ahead (within noise)':
      return { text: `~win ${percent}`, outcome: 'level' };
    case 'tied':
      return { text: 'tie', outcome: 'level' };
    case 'behind (within noise)':
      return { text: `~loss ${percent}`, outcome: 'level' };
    default:
      return { text: `LOSS ${percent}`, outcome: 'loss' };
  }
}

/** The size each library adds to the app is exact, so it is a plain comparison of bytes. */
function createAddedSizeMetric() {
  const sizeByApp = new Map(comparison.addedSize.map((entry) => [entry.app, entry.gzipBytes]));
  const rocketBytes = sizeByApp.get(comparison.rocket.app);
  const results = {};
  for (const library of libraries) {
    const libraryBytes = sizeByApp.get(library.app);
    if (libraryBytes === undefined || libraryBytes === 0) {
      continue;
    }
    const ratio = rocketBytes / libraryBytes;
    results[library.id] = { result: { verdict: ratio < 1 ? 'ahead' : 'behind', ratio } };
  }
  return {
    name: `size added to the app (${(rocketBytes / 1000).toFixed(2)} kB gzip)`,
    kind: 'size',
    isAddedSize: true,
    libraries: results,
  };
}

/** A size ratio such as 17x does not fit "percent": say how many times larger or smaller. */
function describeAddedSizeCell(result) {
  if (result === undefined) {
    return { text: 'n/a', outcome: 'none' };
  }
  const isSmaller = result.ratio < 1;
  const times = isSmaller ? 1 / result.ratio : result.ratio;
  return {
    text: `${isSmaller ? 'WIN' : 'LOSS'} ${times.toFixed(1)}x`,
    outcome: isSmaller ? 'win' : 'loss',
  };
}

function describeRocket(metric) {
  if (metric.rocket === undefined) {
    return '';
  }
  const digits = metric.rocket.mean >= 100 ? 0 : 1;
  return `${metric.rocket.mean.toFixed(digits)} ${metric.unit}`;
}

/** Speed, memory and startup are the categories to win; bytes are listed after them. */
const metrics = [...comparison.metrics, createAddedSizeMetric()]
  .map((metric) => ({ ...metric, group: metric.kind === 'size' ? 'bytes' : metric.kind }))
  .sort((first, second) => GROUP_ORDER.indexOf(first.group) - GROUP_ORDER.indexOf(second.group));

const counts = new Map(libraries.map((library) => [library.label, { win: 0, level: 0, loss: 0 }]));
const notWon = [];
let lossCount = 0;

console.log('Rocket State against every state library it is measured with');
console.log(
  'The same app (the js-framework-benchmark table), the same machine, the same run. Lower is better everywhere.',
);
console.log('');
console.log(
  '  WIN / LOSS   clearly ahead or behind: the difference is over 1% and the 95% intervals do not overlap',
);
console.log(
  '  ~win / ~loss the mean differs by more than 1%, but the intervals overlap: inside the noise of the measurement',
);
console.log('  tie          the means are within 1% of each other');
console.log(
  "  The percentage is the size of the difference. The last column is Rocket State's own measurement.",
);
console.log('');
console.log(
  `${'Rocket State is ...'.padEnd(METRIC_WIDTH)}${libraries.map((library) => shortLabel(library).padStart(CELL_WIDTH)).join('')}`,
);
console.log('-'.repeat(METRIC_WIDTH + CELL_WIDTH * libraries.length));

let previousGroup;
for (const metric of metrics) {
  if (metric.group !== previousGroup) {
    console.log(`${GROUP_TITLES[metric.group]}:`);
    previousGroup = metric.group;
  }
  const cells = libraries.map((library) => {
    const result = metric.libraries[library.id]?.result;
    const cell = metric.isAddedSize ? describeAddedSizeCell(result) : describeCell(result);
    const isCounted = metric.group !== 'bytes' && !NOT_PUBLISHED_OFFICIALLY.has(metric.id);
    if (isCounted && cell.outcome !== 'none') {
      counts.get(library.label)[cell.outcome] += 1;
      if (cell.outcome !== 'win') {
        notWon.push(`${metric.name} vs ${library.label} (${cell.text})`);
        lossCount += cell.outcome === 'loss' ? 1 : 0;
      }
    }
    return cell.text.padStart(CELL_WIDTH);
  });
  const name = `  ${metric.name}${NOT_PUBLISHED_OFFICIALLY.has(metric.id) ? ' *' : ''}`;
  console.log(
    `${name.slice(0, METRIC_WIDTH - 1).padEnd(METRIC_WIDTH)}${cells.join('')}   ${describeRocket(metric)}`,
  );
}

console.log(
  '\n  * not on the official results page today: measured and shown, but not counted in the summary',
);
console.log(
  '  The official page lists first paint under "Transferred size (in kBs) and first paint"; it is counted here.',
);
console.log(
  '  "consistently interactive" and "first paint" follow the size of the bundle, not the speed of the library:',
);
console.log(
  '    files are served as the official server serves them (uncompressed for Lighthouse, brotli per request for first paint),',
);
console.log(
  '    so the first is a simulated figure that moves in 150 ms steps with the uncompressed size, and the second includes',
);
console.log('    the time the server takes to compress the bundle.');
console.log(
  '  Recoil does not run on React 19: its app alone uses React 18.3.1, so its startup and bytes rows compare different React versions.',
);

console.log(
  '\nSUMMARY: the rows the official results page publishes (bytes and the rows marked * are not counted)',
);
for (const [label, libraryCounts] of counts) {
  console.log(
    `  ${label.padEnd(16)} ${String(libraryCounts.win).padStart(2)} clear wins, ` +
      `${String(libraryCounts.level).padStart(2)} level, ` +
      `${String(libraryCounts.loss).padStart(2)} clear losses`,
  );
}
if (notWon.length === 0) {
  console.log('\nRocket State clearly wins every comparison the official results page publishes.');
} else {
  console.log(
    `\nNot a clear win on ${notWon.length} comparisons (${lossCount} of them clear losses):`,
  );
  for (const entry of notWon) {
    console.log(`  - ${entry}`);
  }
}
const runMetadata = readRunMetadata();
const machineLoad = runMetadata?.machine;
// Runs from before 2026-11-25 made every app's click at its own fixed point of Chrome's
// frame cycle (benchmarks/krausest/README.md, "The click and the frame clock")
if (runMetadata !== undefined && !runMetadata.durationMethod.includes('random point')) {
  console.log(
    '\nThis run is from before the measured click was put at a random point of the frame cycle.\n' +
      '  Its short rows are off by up to 1.5 ms, each app its own way: select row flatters Rocket State,\n' +
      '  remove row is unfair to it. Measure again: pnpm bench:compare',
  );
}
// Runs without a window (every run before 2026-11-25) waited for headless Chrome's fixed
// frame clock (benchmarks/krausest/README.md, "A visible window")
if (runMetadata?.headless === true) {
  console.log(
    '\nThis run was measured in headless Chrome. The official runner shows the browser, and so does this one now.\n' +
      '  Without a window every paint waits up to 16.7 ms for a frame tick, the same for every app: the short rows\n' +
      '  (select, remove, partial update, clear) are slower and far noisier than they are in a window, and a lead of\n' +
      '  under a millisecond cannot be seen in them. Measure again: pnpm bench:compare',
  );
}
if (machineLoad?.processorInUseAtStart !== undefined) {
  const sharesByBenchmark = Object.entries(machineLoad.processorInUseByBenchmark);
  const shares = sharesByBenchmark.map(([, share]) => share);
  const quietest = Math.min(...shares);
  const busiest = Math.max(...shares);
  console.log(
    `\nProcessor time in use (${machineLoad.cores} cores): ${machineLoad.processorInUseAtStart}% before the run started Chrome, ` +
      `${quietest}% to ${busiest}% while it measured (the run itself included).`,
  );
  const crowded = sharesByBenchmark
    .filter(([, share]) => share > quietest + BUSY_PERCENT_ABOVE_QUIETEST)
    .map(([benchmarkId]) => benchmarkId);
  if (machineLoad.processorInUseAtStart > BUSY_PERCENT_AT_START || crowded.length > 0) {
    console.log(
      '  Other programs were using the processor' +
        (crowded.length > 0 ? ` (during ${crowded.join(', ')})` : '') +
        '. Every app saw the same conditions (their samples are taken in turns),\n' +
        '  but all times are slower and noisier than on a quiet machine. Measure again with nothing else running.',
    );
  }
}
if (machineLoad?.powerSourceByBenchmark !== undefined) {
  const onBattery = Object.entries(machineLoad.powerSourceByBenchmark).filter(([, source]) =>
    source.startsWith('battery'),
  );
  if (onBattery.length === 0 && machineLoad.powerSourceAtStart !== undefined) {
    console.log(`Power: ${machineLoad.powerSourceAtStart} at the start, on AC throughout.`);
  }
  if (onBattery.length > 0) {
    console.log(
      `Power: on battery during ${onBattery.map(([benchmarkId, source]) => `${benchmarkId} (${source.slice(8)})`).join(', ')}.\n` +
        '  A laptop on a low battery is given less power: times measured then are slower. Measure again on AC.',
    );
  }
}
// The paint that ends a measurement waits for the screen Chrome's window is on
// (benchmarks/krausest/README.md, "One screen")
if (machineLoad?.framesPerSecondAtStart !== undefined) {
  const movedDuring = Object.entries(machineLoad.framesPerSecondByBenchmark).filter(
    ([, framesPerSecond]) => framesPerSecond !== machineLoad.framesPerSecondAtStart,
  );
  if (movedDuring.length === 0) {
    console.log(
      `Chrome's window: given ${machineLoad.framesPerSecondAtStart} frames a second, at the start and after every benchmark.`,
    );
  }
  if (movedDuring.length > 0) {
    console.log(
      `Chrome's window: given ${machineLoad.framesPerSecondAtStart} frames a second at the start, but ` +
        `${movedDuring.map(([benchmarkId, framesPerSecond]) => `${framesPerSecond} after ${benchmarkId}`).join(', ')}.\n` +
        '  The window changed screens during the run (a monitor went to sleep, woke up or was plugged in), and a\n' +
        '  paint waits for the screen it is on: the rows before and after were measured on different clocks.\n' +
        '  Measure again with one screen for the whole run.',
    );
  }
}
const retriedSamples = Object.entries(machineLoad?.retriedSamples ?? {});
if (retriedSamples.length > 0) {
  console.log(
    `Samples taken again because their browser tab went away: ${retriedSamples.map(([benchmarkId, count]) => `${count} of ${benchmarkId}`).join(', ')}.`,
  );
}
console.log(
  '\nFull numbers, method and raw files: BENCHMARKS.md. Measure it yourself: pnpm bench:compare',
);

if (isStrict && notWon.length > 0) {
  process.exitCode = 1;
}
