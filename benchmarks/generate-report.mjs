// Generates BENCHMARKS.md (repo root) from the benchmark result files. Plain Node ESM,
// no dependencies. Every number in BENCHMARKS.md comes from these inputs; a missing
// input produces a clearly marked "not run" section, never invented numbers.
//
//   node benchmarks/generate-report.mjs [--root dir] [--out file]
//
// Inputs (relative to --root, default: the repository root):
//   benchmarks/results.json              Vitest bench JSON reporter output (pnpm bench)
//   benchmarks/krausest/results.json     real-Chrome krausest reproduction (benchmarks/krausest/run.mjs)
//   benchmarks/krausest/dist/sizes.json  krausest app bundle sizes (benchmarks/krausest/build.mjs)
//   benchmarks/size-comparison.json      bundle / package size comparison (pnpm bench:size)
//
// The output is included into a VitePress page, so it must not contain raw HTML, `{{`,
// angle brackets outside code, or relative links; `assertVitePressSafe` enforces that.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const options = { root: resolve(scriptDir, '..'), out: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--root') options.root = resolve(argv[++index]);
    else if (flag === '--out') options.out = resolve(argv[++index]);
    else throw new Error(`Unknown flag ${flag}`);
  }
  options.out ??= join(options.root, 'BENCHMARKS.md');
  return options;
}

const options = parseArgs(process.argv.slice(2));
const INPUTS = {
  micro: 'benchmarks/results.json',
  krausest: 'benchmarks/krausest/results.json',
  krausestSizes: 'benchmarks/krausest/dist/sizes.json',
  sizes: 'benchmarks/size-comparison.json',
};

/** Reads a JSON input: `{ data, path, modified }`, or `{ data: undefined, error }`. */
function readInput(relativePath) {
  const path = join(options.root, relativePath);
  if (!existsSync(path)) {
    return { data: undefined, path: relativePath, error: 'file not found' };
  }
  try {
    return {
      data: JSON.parse(readFileSync(path, 'utf8')),
      path: relativePath,
      modified: statSync(path).mtime,
    };
  } catch (error) {
    return {
      data: undefined,
      path: relativePath,
      error: `unreadable: ${String(error.message ?? error)}`,
    };
  }
}

const inputs = Object.fromEntries(
  Object.entries(INPUTS).map(([key, path]) => [key, readInput(path)]),
);

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

const integer = (value) => Math.round(value).toLocaleString('en-US');

function decimals(value) {
  const magnitude = Math.abs(value);
  if (magnitude >= 100) return 0;
  if (magnitude >= 10) return 1;
  return 2;
}

function fixed(value, digits = decimals(value)) {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

const kilobytes = (bytes) => `${fixed(bytes / 1024, 2)} KB`;
const percent = (fraction) => `${fixed(fraction * 100, 1)}%`;

function notRun(what, input) {
  const reason = input?.error ? ` (\`${input.path}\`: ${input.error})` : '';
  return `> **Not run.** ${what}${reason}. Nothing is reported for it; run \`pnpm bench:report\` to produce it.\n`;
}

function table(header, rows, alignment) {
  const align = alignment ?? header.map((_, index) => (index === 0 ? ':--' : '--:'));
  return [
    `| ${header.join(' | ')} |`,
    `| ${align.join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

function packageVersion(packageName) {
  try {
    const rootRequire = createRequire(join(options.root, 'package.json'));
    return JSON.parse(readFileSync(rootRequire.resolve(`${packageName}/package.json`), 'utf8'))
      .version;
  } catch {
    return undefined;
  }
}

/**
 * The version of Rocket State the report names, in every table: package.json's, as the report is
 * written. Not the version a result file noted when it was measured: a measurement is made before
 * the release it ships with is given its number (`release.yml` runs the benchmarks, then
 * semantic-release), so the noted version is always the release before, and the report named
 * `1.0.0` in one table and `0.1.0-alpha.0` in another once package.json changed.
 */
function rootPackageVersion() {
  try {
    return JSON.parse(readFileSync(join(options.root, 'package.json'), 'utf8')).version;
  } catch {
    return '?';
  }
}

// ---------------------------------------------------------------------------
// Verdict rule (scorecard)
// ---------------------------------------------------------------------------

/** Two 95% intervals overlap. An unknown interval (one sample) counts as overlapping. */
function overlaps(first, second) {
  if (!Number.isFinite(first.ci95) || !Number.isFinite(second.ci95)) {
    return true;
  }
  return Math.abs(first.mean - second.mean) <= first.ci95 + second.ci95;
}

/**
 * The verdict for one pairing (lower is better for every scorecard metric):
 *   ahead                 Rocket's mean is lower than BOTH Legend means and neither interval overlaps.
 *   ahead (within noise)  lower than both means, but an interval overlaps.
 *   tied                  not lower than both, but within noise of the better Legend version
 *                         (intervals overlap) with means within 1% of it.
 *   behind (within noise) higher than the better Legend version by more than 1%, but the
 *                         intervals overlap.
 *   behind                everything else.
 *
 * A difference of 1% or less is always "tied", in either direction: several metrics are
 * repeatable to four digits, and calling 1.3370 against 1.3372 a win would be dishonest.
 */
function verdict(rocket, legends) {
  if (rocket === undefined || legends.some((legend) => legend === undefined)) {
    return { verdict: 'not run' };
  }
  const best = legends.reduce((lowest, legend) => (legend.mean < lowest.mean ? legend : lowest));
  const ratio = rocket.mean / best.mean;
  if (Math.abs(rocket.mean - best.mean) <= 0.01 * best.mean) {
    return { verdict: 'tied', ratio };
  }
  const lowerThanBoth = legends.every((legend) => rocket.mean < legend.mean);
  if (lowerThanBoth) {
    const anyOverlap = legends.some((legend) => overlaps(rocket, legend));
    return { verdict: anyOverlap ? 'ahead (within noise)' : 'ahead', ratio };
  }
  return { verdict: overlaps(rocket, best) ? 'behind (within noise)' : 'behind', ratio };
}

const VERDICTS = [
  'ahead',
  'ahead (within noise)',
  'tied',
  'behind (within noise)',
  'behind',
  'not run',
];

// ---------------------------------------------------------------------------
// Section 1: title and environment
// ---------------------------------------------------------------------------

// Every benchmark measures the library built from `src/`. A result recorded before the
// newest change to a source file was measured on older code, which the report says next
// to that input. (Rebuilding `dist/` from unchanged sources does not make a result stale.)
function newestChangeIn(directory) {
  if (!existsSync(directory)) return undefined;
  let newest;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const changedAt = entry.isDirectory() ? newestChangeIn(path) : statSync(path).mtime;
    if (changedAt !== undefined && (newest === undefined || changedAt > newest)) {
      newest = changedAt;
    }
  }
  return newest;
}
const rocketBuiltAt = newestChangeIn(join(options.root, 'src'));
const formatDate = (date) =>
  date
    .toISOString()
    .replace('T', ' ')
    .replace(/\.\d+Z$/, ' UTC');

function inputDate(input, recorded) {
  if (input.data === undefined) return 'not run';
  const date = recorded ? new Date(recorded) : input.modified;
  if (rocketBuiltAt !== undefined && date < rocketBuiltAt) {
    return `${formatDate(date)} (**older than the newest change to Rocket State's source** in \`src/\`, ${formatDate(rocketBuiltAt)})`;
  }
  return formatDate(date);
}

/** Says how often Chrome's window was given a frame, and whether that stayed the same. */
function describeFramesPerSecond(machine) {
  if (machine.framesPerSecondAtStart === undefined) {
    return '';
  }
  const readings = [
    machine.framesPerSecondAtStart,
    ...Object.values(machine.framesPerSecondByBenchmark),
  ];
  const lowest = Math.min(...readings);
  const highest = Math.max(...readings);
  if (lowest === highest) {
    return `; Chrome's window was given ${lowest} frames a second throughout`;
  }
  return `; **Chrome's window changed screens during the run** (${lowest} to ${highest} frames a second)`;
}

/** One line saying how much of the machine other programs had while Krausest ran. */
function describeProcessorInUse(machine) {
  const shares = Object.values(machine.processorInUseByBenchmark);
  const onBattery = Object.values(machine.powerSourceByBenchmark ?? {}).filter((source) =>
    source.startsWith('battery'),
  );
  let power = '';
  if (machine.powerSourceAtStart !== undefined) {
    power =
      onBattery.length === 0
        ? '; on AC power throughout'
        : `; on battery for ${onBattery.length} of the benchmarks`;
  }
  const retriedCount = Object.values(machine.retriedSamples ?? {}).reduce(
    (total, count) => total + count,
    0,
  );
  const retried =
    retriedCount === 0
      ? ''
      : `; ${retriedCount} sample${retriedCount === 1 ? ' was' : 's were'} taken again because the browser tab went away`;
  return (
    `${machine.processorInUseAtStart}% of processor time in use before the Krausest run started Chrome, ` +
    `${Math.min(...shares)}% to ${Math.max(...shares)}% while each benchmark was measured (the run itself included)` +
    power +
    describeFramesPerSecond(machine) +
    retried
  );
}

function environmentSection() {
  const krausest = inputs.krausest.data?.metadata;
  const sizes = inputs.sizes.data;
  const cpus = os.cpus();
  const rows = [
    [
      'CPU',
      krausest?.machine?.cpu
        ? `${krausest.machine.cpu} (${krausest.machine.cores} cores, ${krausest.machine.memoryGB} GB)`
        : `${cpus[0]?.model ?? 'unknown'} (${cpus.length} cores, ${Math.round(os.totalmem() / 1024 ** 3)} GB)`,
    ],
    ['OS', krausest?.machine?.os ?? `${os.type()} ${os.release()} (${os.platform()} ${os.arch()})`],
    [
      'Load from other programs',
      krausest?.machine?.processorInUseAtStart === undefined
        ? 'not recorded for this run'
        : describeProcessorInUse(krausest.machine),
    ],
    ['Node.js', krausest?.versions?.node ?? process.version],
    [
      'Chrome',
      krausest?.chrome ? `${krausest.chrome}${krausest.headless ? ' (headless)' : ''}` : 'not run',
    ],
    [
      'React / react-dom',
      krausest?.versions
        ? `${krausest.versions.react} / ${krausest.versions['react-dom']}`
        : `${packageVersion('react') ?? '?'} / ${packageVersion('react-dom') ?? '?'}`,
    ],
    ['rocket-state', rootPackageVersion()],
    [
      '@legendapp/state (2.x)',
      krausest?.versions?.['@legendapp/state'] ??
        sizes?.versions?.['@legendapp/state'] ??
        packageVersion('@legendapp/state') ??
        '?',
    ],
    [
      '@legendapp/state (v3)',
      krausest?.versions?.['@legendapp/state-v3'] ??
        sizes?.versions?.['@legendapp/state-v3'] ??
        packageVersion('@legendapp/state-v3') ??
        '?',
    ],
    ['Vitest (micro-benchmarks)', packageVersion('vitest') ?? '?'],
    ['esbuild (sizes)', sizes?.tools?.esbuild ?? 'not run'],
    [
      'puppeteer-core / Lighthouse',
      krausest?.versions
        ? `${krausest.versions['puppeteer-core']} / ${krausest.versions.lighthouse}`
        : 'not run',
    ],
  ];
  const inputRows = [
    [
      'Micro-benchmarks (Vitest)',
      `\`${INPUTS.micro}\``,
      inputDate(inputs.micro, inputs.micro.data?.startTime),
    ],
    [
      'Chrome reproduction (krausest)',
      `\`${INPUTS.krausest}\``,
      inputDate(inputs.krausest, krausest?.date),
    ],
    ['krausest app bundle sizes', `\`${INPUTS.krausestSizes}\``, inputDate(inputs.krausestSizes)],
    [
      'Bundle and package sizes',
      `\`${INPUTS.sizes}\``,
      inputDate(inputs.sizes, sizes?.generatedAt),
    ],
  ];
  return [
    '# Rocket State benchmarks',
    '',
    `Generated ${new Date()
      .toISOString()
      .replace('T', ' ')
      .replace(
        /\.\d+Z$/,
        ' UTC',
      )} by \`benchmarks/generate-report.mjs\`. Do not edit this file by hand.`,
    '',
    'This report compares Rocket State with Legend-State 2.x and v3, the closest libraries in design, and with Zustand, Jotai, ' +
      'Valtio, MobX, Redux, Redux Toolkit and Recoil, on the same machine, in the same runs: ' +
      'the krausest js-framework-benchmark, with the steps, run counts and CPU slowdown factors of its official runner, reproduced in real Chrome with ' +
      'identical apps for every library; bundle and npm package sizes measured with one method for every library; and Vitest ' +
      'micro-benchmarks of the core engine and of React list rendering in jsdom. Every number below is read from the result ' +
      'files listed under "Inputs"; reproduce all of them with `pnpm bench:report`.',
    '',
    '## Environment',
    '',
    table(['', 'value'], rows, [':--', ':--']),
    '',
    '### Inputs',
    '',
    table(['result', 'file', 'recorded'], inputRows, [':--', ':--', ':--']),
    '',
    'All inputs are produced by one `pnpm bench:report` run. If the dates above differ widely, some results are older than others.',
    '',
  ]
    .filter((line, index, lines) => !(line === '' && lines[index - 1] === ''))
    .join('\n');
}

// ---------------------------------------------------------------------------
// Section 2: scorecard against Legend-State's "Fast" page
// ---------------------------------------------------------------------------

const APPS = {
  rocketKeyed: 'rocket-keyed',
  rocketRecycled: 'rocket-recycled',
  legendKeyed: 'legend-keyed',
  legendOptimized: 'legend-optimized',
  legendV3Keyed: 'legend-v3-keyed',
  legendV3Optimized: 'legend-v3-optimized',
};

const SCORECARD_METRICS = [
  { id: '01_run1k', name: 'create rows', unit: 'ms', kind: 'duration' },
  { id: '02_replace1k', name: 'replace all rows', unit: 'ms', kind: 'duration' },
  { id: '03_update10th1k', name: 'partial update', unit: 'ms', kind: 'duration' },
  { id: '04_select1k', name: 'select row', unit: 'ms', kind: 'duration' },
  { id: '05_swap1k', name: 'swap rows', unit: 'ms', kind: 'duration' },
  { id: '06_remove-one-1k', name: 'remove row', unit: 'ms', kind: 'duration' },
  { id: '07_create10k', name: 'create many rows', unit: 'ms', kind: 'duration' },
  { id: '08_append1k', name: 'append rows to large table', unit: 'ms', kind: 'duration' },
  { id: '09_clear1k', name: 'clear rows', unit: 'ms', kind: 'duration' },
  { id: '31_startup-ci', name: 'consistently interactive', unit: 'ms', kind: 'startup' },
  { id: '34_startup-totalbytes', name: 'total kilobyte weight', unit: 'KB', kind: 'size' },
  { id: '21_ready-memory', name: 'ready memory', unit: 'MB', kind: 'memory' },
  { id: '22_run-memory', name: 'run memory', unit: 'MB', kind: 'memory' },
  {
    id: '23_update5-memory',
    name: 'update every 10th row for 1k rows (5 cycles)',
    unit: 'MB',
    kind: 'memory',
  },
  {
    id: '25_run-clear-memory',
    name: 'creating/clearing 1k rows (5 cycles)',
    unit: 'MB',
    kind: 'memory',
  },
  { id: '26_run-10k-memory', name: 'run memory 10k', unit: 'MB', kind: 'memory' },
];

/**
 * Rows of the official runner that Legend-State's page does not show. They are part
 * of the every-library comparison, not of the 16-row scorecard against that page.
 * `bytes: true` marks what is decided by how many bytes are shipped.
 */
const OFFICIAL_EXTRA_METRICS = [
  { id: '32_startup-bt', name: 'script bootup time', unit: 'ms', kind: 'startup' },
  { id: '33_startup-mainthreadcost', name: 'main thread work cost', unit: 'ms', kind: 'startup' },
  { id: '43_first-paint', name: 'first paint', unit: 'ms', kind: 'startup' },
  {
    id: '41_size-uncompressed',
    name: 'uncompressed size',
    unit: 'KB',
    kind: 'size',
    sizeField: 'raw',
  },
  {
    id: '42_size-compressed',
    name: 'compressed size (brotli)',
    unit: 'KB',
    kind: 'size',
    sizeField: 'brotli',
  },
];

/** `{ mean, ci95, count }` for one app and metric, or undefined. */
function krausestStat(appName, metric) {
  const entry = inputs.krausest.data?.apps?.[appName]?.[metric.id];
  if (metric.kind === 'size') {
    // Deterministic: bytes of main.js + index.html, from build.mjs (no interval).
    // gzip level 9 unless the metric names another measure.
    const sizeField = metric.sizeField ?? 'gzip';
    const bytes =
      inputs.krausestSizes.data?.[appName]?.mainJsPlusHtml?.[sizeField] ??
      (sizeField === 'gzip' ? entry?.gzipBytes : undefined);
    return typeof bytes === 'number'
      ? { mean: bytes / 1024, ci95: 0, count: 1, deterministic: true }
      : undefined;
  }
  if (entry === undefined) return undefined;
  const stat =
    metric.kind === 'duration'
      ? entry.durationMs
      : metric.kind === 'memory'
        ? entry.heapMB
        : (entry.interactiveMs ?? entry.valueMs);
  if (stat === undefined || !Number.isFinite(stat.mean)) return undefined;
  return { mean: stat.mean, ci95: stat.ci95, count: stat.count, method: entry.method };
}

function formatStat(stat, metric) {
  if (stat === undefined) return 'not run';
  if (stat.deterministic) return `${fixed(stat.mean, 1)}`;
  const digits = metric.unit === 'MB' ? 3 : decimals(stat.mean);
  const interval = Number.isFinite(stat.ci95) ? ` ± ${fixed(stat.ci95, digits)}` : ' (n=1)';
  return `${fixed(stat.mean, digits)}${interval}`;
}

function formatVerdict(result) {
  if (result.verdict === 'not run') return 'not run';
  // Three decimals when two would round to 1.00 and hide the direction
  const digits = Math.abs(result.ratio - 1) < 0.005 ? 3 : 2;
  return `**${result.verdict}** (${fixed(result.ratio, digits)}x)`;
}

function scorecardSection() {
  const lines = ['## Scorecard vs Legend-State\'s published "Fast" page', ''];
  lines.push(
    'One row for each of the 16 metrics on [Legend-State\'s "Fast" page](https://www.legendapp.com/open-source/state/v3/intro/fast/) ' +
      '(krausest js-framework-benchmark: 9 durations, 2 startup metrics, 5 memory metrics). Lower is better for every metric. ' +
      'Cells are mean ± 95% confidence interval. "Rocket keyed" (`Satellite.Each` with `keyExtractor`) is paired with both ' +
      'Legend keyed columns (`For`); "Rocket recycled" (`Satellite.Each` without `keyExtractor`) with both Legend optimized columns ' +
      "(`For optimized`). The factor after a verdict is Rocket State's mean divided by the better Legend-State mean of that pairing " +
      '(below 1 means Rocket State is lower).',
    '',
  );
  if (inputs.krausest.data === undefined && inputs.krausestSizes.data === undefined) {
    lines.push(
      notRun(
        'The real-Chrome krausest reproduction (`benchmarks/krausest/run.mjs`) has not been run',
        inputs.krausest,
      ),
    );
    return lines.join('\n');
  }
  if (inputs.krausest.data === undefined) {
    lines.push(
      `> **Not run.** The real-Chrome krausest reproduction has not been run (\`${inputs.krausest.path}\`: ${inputs.krausest.error}). ` +
        'Only the deterministic total kilobyte weight (from the app build) is reported below; every other metric is "not run".',
      '',
    );
  }
  if (inputs.krausest.data?.failure) {
    lines.push(
      `> **The krausest run FAILED** and its results are partial. Failure: \`${String(inputs.krausest.data.failure).split('\n')[0].replace(/`/g, "'")}\`. Metrics it did not reach are "not run".`,
      '',
    );
  }

  const tally = {
    keyed: Object.fromEntries(VERDICTS.map((name) => [name, []])),
    nonKeyed: Object.fromEntries(VERDICTS.map((name) => [name, []])),
  };
  const rows = SCORECARD_METRICS.map((metric) => {
    const stats = Object.fromEntries(
      Object.entries(APPS).map(([key, app]) => [key, krausestStat(app, metric)]),
    );
    const keyed = verdict(stats.rocketKeyed, [stats.legendKeyed, stats.legendV3Keyed]);
    const nonKeyed = verdict(stats.rocketRecycled, [
      stats.legendOptimized,
      stats.legendV3Optimized,
    ]);
    tally.keyed[keyed.verdict].push(metric.name);
    tally.nonKeyed[nonKeyed.verdict].push(metric.name);
    const throttle = inputs.krausest.data?.apps?.[APPS.rocketKeyed]?.[metric.id]?.cpuThrottling;
    const label = `${metric.name} (${metric.unit}${throttle > 1 ? `, ${throttle}x CPU slowdown` : ''})`;
    return [
      label,
      formatStat(stats.rocketKeyed, metric),
      formatStat(stats.rocketRecycled, metric),
      formatStat(stats.legendKeyed, metric),
      formatStat(stats.legendOptimized, metric),
      formatStat(stats.legendV3Keyed, metric),
      formatStat(stats.legendV3Optimized, metric),
      formatVerdict(keyed),
      formatVerdict(nonKeyed),
    ];
  });
  lines.push(
    table(
      [
        'metric',
        'Rocket keyed',
        'Rocket recycled',
        'Legend 2.x keyed',
        'Legend 2.x optimized',
        'Legend v3 keyed',
        'Legend v3 optimized',
        'verdict keyed',
        'verdict non-keyed',
      ],
      rows,
      [':--', '--:', '--:', '--:', '--:', '--:', '--:', ':--', ':--'],
    ),
    '',
  );

  const summary = (name, counts) => {
    const total = SCORECARD_METRICS.length;
    const parts = [
      `ahead on ${counts.ahead.length} of ${total}`,
      `ahead within noise on ${counts['ahead (within noise)'].length}`,
      `tied on ${counts.tied.length}`,
      `behind within noise on ${counts['behind (within noise)'].length}`,
      `behind on ${counts.behind.length}`,
    ];
    if (counts['not run'].length > 0) parts.push(`not run on ${counts['not run'].length}`);
    const notClear = VERDICTS.filter((verdictName) => verdictName !== 'ahead').flatMap(
      (verdictName) => counts[verdictName].map((metricName) => `${metricName} (${verdictName})`),
    );
    const detail =
      notClear.length === 0
        ? 'Every metric is a clear "ahead".'
        : `Not a clear "ahead": ${notClear.join('; ')}.`;
    return `- **${name}:** Rocket State is ${parts.join(', ')}. ${detail}`;
  };
  lines.push(
    '**Summary**',
    '',
    summary('Keyed (Rocket keyed vs Legend 2.x keyed and v3 keyed)', tally.keyed),
    summary('Non-keyed (Rocket recycled vs Legend 2.x optimized and v3 optimized)', tally.nonKeyed),
    '',
    "Verdict rule, applied separately to each pairing: **ahead** only if Rocket State's mean is lower than both Legend-State " +
      'means and its 95% interval overlaps neither; **ahead (within noise)** if it is lower than both means but an interval overlaps; ' +
      "**tied** whenever its mean is within 1% of the better Legend-State version's, in either direction; " +
      '**behind (within noise)** if its mean is higher by more than 1% but the intervals overlap; **behind** otherwise. ' +
      'Total kilobyte weight is deterministic (no interval), so beyond that 1% the bytes alone decide it.',
    '',
    "Legend-State's page lists different absolute numbers because it shows the official krausest results: older versions of the " +
      'libraries, React and Chrome, different hardware, and the official WebDriver-based harness with its own trace parser. ' +
      'The comparison here is same-machine and same-run, with the apps interleaved, so only the relative numbers are meaningful, ' +
      "and they should not be read against the absolute numbers on Legend-State's page.",
    '',
  );
  const startupMethod = inputs.krausest.data?.apps?.[APPS.rocketKeyed]?.['31_startup-ci']?.method;
  const startupNote = inputs.krausest.data?.metadata?.startup?.lighthouse;
  if (startupMethod !== undefined || startupNote !== undefined) {
    lines.push(
      `Startup: consistently interactive measured with \`${startupMethod ?? 'unknown'}\` (Lighthouse: ${startupNote ?? 'unknown'}).`,
      '',
    );
  }
  const lighthouseRows = Object.entries(APPS)
    .map(([, app]) => [app, inputs.krausest.data?.apps?.[app]?.['34_startup-totalbytes']])
    .filter(([, entry]) => entry !== undefined);
  if (lighthouseRows.length > 0) {
    lines.push(
      'Total kilobyte weight above is the gzip-9 size of `main.js` + `index.html`. For reference, the same apps by other measures:',
      '',
      table(
        ['app', 'gzip (scored)', 'brotli', 'Lighthouse total-byte-weight (median)'],
        lighthouseRows.map(([app, entry]) => [
          `\`${app}\``,
          kilobytes(inputs.krausestSizes.data?.[app]?.mainJsPlusHtml?.gzip ?? entry.gzipBytes),
          kilobytes(inputs.krausestSizes.data?.[app]?.mainJsPlusHtml?.brotli ?? entry.brotliBytes),
          typeof entry.lighthouseTotalByteWeight === 'number'
            ? kilobytes(entry.lighthouseTotalByteWeight)
            : 'n/a',
        ]),
      ),
      '',
    );
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Section 2b: every library, same benchmark
// ---------------------------------------------------------------------------

/**
 * The libraries on Legend-State's own benchmark chart, plus Redux Toolkit and plain
 * React. `app` is the krausest app that represents the library; all of them are keyed
 * implementations, so Rocket State is represented by its keyed app throughout.
 */
const LIBRARIES = [
  { id: 'legend', app: 'legend-keyed', label: 'Legend-State', packages: ['@legendapp/state'] },
  { id: 'zustand', app: 'zustand', label: 'Zustand', packages: ['zustand'] },
  { id: 'jotai', app: 'jotai', label: 'Jotai', packages: ['jotai'] },
  { id: 'valtio', app: 'valtio', label: 'Valtio', packages: ['valtio'] },
  { id: 'mobx', app: 'mobx', label: 'MobX', packages: ['mobx', 'mobx-react-lite'] },
  {
    id: 'reduxToolkit',
    app: 'redux-toolkit',
    label: 'Redux Toolkit',
    packages: ['@reduxjs/toolkit', 'react-redux'],
  },
  { id: 'redux', app: 'redux-hooks', label: 'Redux', packages: ['redux', 'react-redux'] },
  { id: 'recoil', app: 'recoil', label: 'Recoil', packages: ['recoil'], note: 'on React 18.3.1' },
];

const ROCKET_LIBRARY = { id: 'rocket', app: 'rocket-keyed', label: 'Rocket State' };

function libraryVersions(library) {
  return library.packages.map((name) => `${name} ${packageVersion(name) ?? '?'}`).join(', ');
}

/** The comparison as data, for the charts on the docs site and in the README. */
function buildComparison() {
  const metrics = [...SCORECARD_METRICS, ...OFFICIAL_EXTRA_METRICS].map((metric) => {
    const throttle = inputs.krausest.data?.apps?.[ROCKET_LIBRARY.app]?.[metric.id]?.cpuThrottling;
    const rocket = krausestStat(ROCKET_LIBRARY.app, metric);
    const libraries = Object.fromEntries(
      LIBRARIES.map((library) => {
        const stat = krausestStat(library.app, metric);
        return [library.id, { stat, result: verdict(rocket, [stat]) }];
      }),
    );
    return { ...metric, cpuThrottling: throttle > 1 ? throttle : 1, rocket, libraries };
  });
  return { metrics };
}

function comparisonSection() {
  const lines = ['## Every library, the same benchmark', ''];
  lines.push(
    "Every row of the official js-framework-benchmark runner (plus the three rows that only Legend-State's page still shows: " +
      "total kilobyte weight and two memory rows the official runner has switched off), for every library on [Legend-State's benchmark chart]" +
      '(https://www.legendapp.com/open-source/state/v3/intro/fast/) (Jotai, MobX, Recoil, Redux, Zustand, Valtio), plus ' +
      'Redux Toolkit. Each library has one app that renders identical DOM and performs ' +
      'identical operations; where the js-framework-benchmark has an official app for a library, that app is used. ' +
      'All are keyed implementations, so Rocket State is its keyed app (`Satellite.Each` with `keyExtractor`). ' +
      'Lower is better for every metric. Cells are mean ± 95% confidence interval.',
    '',
  );
  const hasAnyLibrary = LIBRARIES.some(
    (library) => inputs.krausest.data?.apps?.[library.app] !== undefined,
  );
  if (!hasAnyLibrary) {
    lines.push(
      notRun(
        'The comparison apps have not been run (`benchmarks/krausest/run.mjs`)',
        inputs.krausest,
      ),
    );
    return { text: lines.join('\n'), comparison: undefined };
  }

  const comparison = buildComparison();
  const metricLabel = (metric) =>
    `${metric.name} (${metric.unit}${metric.cpuThrottling > 1 ? `, ${metric.cpuThrottling}x CPU slowdown` : ''})`;

  lines.push(
    table(
      ['Library', 'Versions', 'App', 'Notes'],
      [
        [
          '**Rocket State**',
          `rocket-state ${rootPackageVersion()}`,
          '`rocket-keyed`',
          'mirrors the official Legend-State app',
        ],
        ...LIBRARIES.map((library) => [
          library.label,
          libraryVersions(library) || 'React only',
          `\`${library.app}\``,
          APP_NOTES[library.app] ?? '',
        ]),
      ],
      [':--', ':--', ':--', ':--'],
    ),
    '',
  );

  // The numbers: one table per kind of metric keeps each table readable
  const groups = [
    { title: 'Speed (ms)', kinds: ['duration'] },
    { title: 'Startup and size', kinds: ['startup', 'size'] },
    { title: 'Memory (MB)', kinds: ['memory'] },
  ];
  for (const group of groups) {
    const groupMetrics = comparison.metrics.filter((metric) => group.kinds.includes(metric.kind));
    lines.push(`### ${group.title}`, '');
    lines.push(
      table(
        ['Metric', '**Rocket State**', ...LIBRARIES.map((library) => library.label)],
        groupMetrics.map((metric) => [
          metricLabel(metric),
          `**${formatStat(metric.rocket, metric)}**`,
          ...LIBRARIES.map((library) => formatStat(metric.libraries[library.id].stat, metric)),
        ]),
      ),
      '',
    );
  }

  // The verdicts: where Rocket State stands against each library
  lines.push('### Where Rocket State stands against each library', '');
  lines.push(
    'The same verdict rule as the scorecard above, applied to Rocket State against one library at a time. ' +
      'The last two columns name every metric where Rocket State is not the lower one, with the factor; nothing is left out.',
    '',
  );
  const verdictRows = LIBRARIES.map((library) => {
    const byVerdict = Object.fromEntries(VERDICTS.map((name) => [name, []]));
    for (const metric of comparison.metrics) {
      const result = metric.libraries[library.id].result;
      byVerdict[result.verdict].push(`${metric.name} (${fixed(result.ratio ?? NaN, 2)}x)`);
    }
    return [
      library.label + (library.note === undefined ? '' : ` (${library.note})`),
      String(byVerdict.ahead.length),
      String(byVerdict['ahead (within noise)'].length),
      String(byVerdict.tied.length),
      byVerdict['behind (within noise)'].length === 0
        ? 'none'
        : byVerdict['behind (within noise)'].join('; '),
      byVerdict.behind.length === 0 ? 'none' : byVerdict.behind.join('; '),
    ];
  });
  lines.push(
    table(
      ['Against', 'Ahead', 'Ahead (within noise)', 'Tied', 'Behind, within noise', 'Behind'],
      verdictRows,
      [':--', '--:', '--:', '--:', ':--', ':--'],
    ),
    '',
    'Two things to keep in mind when reading this table:',
    '',
    '- **Consistently interactive and first paint follow the size of the bundle, not the speed of the library.** ' +
      'Files are served as the official benchmark server serves them: uncompressed for the Lighthouse run, and compressed with ' +
      'brotli on every request for the first paint measurement. Consistently interactive is a simulated figure (Lighthouse, ' +
      'mobile throttling) that moves in steps of about 150 ms with the uncompressed size of the script, which is why several ' +
      'libraries share exactly the same value. First paint includes the time the server takes to compress the bundle, about ' +
      '1 ms per kilobyte.',
    '- **Recoil runs on React 18.3.1**, which is smaller than React 19. Its total kilobyte weight and startup figures ' +
      'benefit from that; the table "What each library adds to the same app" below compares it against the right baseline.',
    '',
  );
  lines.push(...libraryCostLines());
  const notRunLibraries = LIBRARIES.filter(
    (library) => inputs.krausest.data?.apps?.[library.app] === undefined,
  ).map((library) => library.label);
  if (notRunLibraries.length > 0) {
    lines.push(`> **Not run:** ${notRunLibraries.join(', ')}.`, '');
  }
  return { text: lines.join('\n'), comparison };
}

/**
 * What a library costs in bytes: its app minus the plain React app, which is the same
 * app without any library. One method for every library, measured on the real bundles.
 */
function libraryCosts() {
  const sizes = inputs.krausestSizes.data;
  const gzipOf = (appName) => sizes?.[appName]?.mainJs?.gzip;
  const brotliOf = (appName) => sizes?.[appName]?.mainJs?.brotli;
  if (gzipOf('react-hooks') === undefined) {
    return undefined;
  }
  const baselineFor = (appName) =>
    appName === 'recoil' && gzipOf('react-hooks-react18') !== undefined
      ? 'react-hooks-react18'
      : 'react-hooks';
  return [
    { label: '**Rocket State**', app: 'rocket-keyed' },
    { label: 'Legend-State 2.x', app: 'legend-keyed' },
    { label: 'Legend-State v3', app: 'legend-v3-keyed' },
    ...LIBRARIES.filter((library) => library.packages.length > 0 && library.id !== 'legend').map(
      (library) => ({ label: library.label, app: library.app }),
    ),
  ]
    .filter((entry) => gzipOf(entry.app) !== undefined)
    .map((entry) => ({
      ...entry,
      gzip: gzipOf(entry.app) - gzipOf(baselineFor(entry.app)),
      brotli: brotliOf(entry.app) - brotliOf(baselineFor(entry.app)),
      againstReact18: baselineFor(entry.app) !== 'react-hooks',
    }))
    .sort((first, second) => first.gzip - second.gzip);
}

function libraryCostLines() {
  const entries = libraryCosts();
  if (entries === undefined) {
    return [];
  }
  const rocket = entries.find((entry) => entry.app === 'rocket-keyed');
  const smaller = entries.filter((entry) => entry.gzip < rocket.gzip).map((entry) => entry.label);
  const larger = entries.filter((entry) => entry.gzip > rocket.gzip).map((entry) => entry.label);
  return [
    '### What each library adds to the same app',
    '',
    'The gzip size of each benchmark app minus the size of the plain React app (`react-hooks`), which is the same app ' +
      'with no state library. It is what the library, used the way its app uses it, costs a real bundle. Smallest first.',
    '',
    table(
      ['Library', 'Added gzip (KB)', 'Added brotli (KB)'],
      entries.map((entry) => [
        entry.label + (entry.againstReact18 ? ' (against the React 18 app)' : ''),
        fixed(entry.gzip / 1024, 2),
        fixed(entry.brotli / 1024, 2),
      ]),
    ),
    '',
    `Rocket State adds more than ${smaller.length === 0 ? 'none of them' : smaller.join(', ')}, ` +
      `and less than ${larger.length === 0 ? 'none of them' : larger.join(', ')}.`,
    '',
  ];
}

/** What each app is, in the words of its own header comment. */
const APP_NOTES = {
  'legend-keyed': 'official js-framework-benchmark app',
  zustand: 'official js-framework-benchmark app',
  'redux-hooks': 'official js-framework-benchmark app (plain Redux, react-redux hooks)',
  mobx: 'official js-framework-benchmark app',
  valtio: 'official js-framework-benchmark app',
  'redux-toolkit':
    'the official Redux app with `configureStore` + `createSlice` (Immer); written for this comparison',
  jotai: 'atoms plus a derived "is selected" atom per row; written for this comparison',
  recoil:
    'atoms plus a selector family; written for this comparison. **Bundled with React 18.3.1**: Recoil is archived and does not run on React 19',
};

// ---------------------------------------------------------------------------
// Section 3: bundle and package size
// ---------------------------------------------------------------------------

function sizeSection() {
  const lines = ['## Bundle and package size', ''];
  const data = inputs.sizes.data;
  if (data === undefined) {
    lines.push(notRun('The size comparison (`pnpm bench:size`) has not been run', inputs.sizes));
    return lines.join('\n');
  }
  lines.push(
    `Method, identical for every library: ${data.method.bundler}; ${data.method.external}; ${data.method.compression}. ` +
      `Rocket State is measured from its ${data.method.rocketStateSource}. esbuild ${data.tools.esbuild}, Node ${data.tools.node}. ` +
      'Cells are gzip / brotli. Legend-State 2.x ships `use-sync-external-store` inlined in its React entry, so the "bundled" React ' +
      'rows are the like-for-like ones; Rocket State and Legend-State v3 import it as a dependency.',
    '',
  );
  const smaller = [];
  const larger = [];
  const rows = data.bundles.map((row) => {
    const { rocket, legendV2, legendV3 } = row.bytes;
    const label = row.variant === 'no React' ? row.label : `${row.label}, ${row.variant}`;
    const smallestLegendGzip = Math.min(legendV2.gzip, legendV3.gzip);
    const smallestLegendBrotli = Math.min(legendV2.brotli, legendV3.brotli);
    const gzipDifference = smallestLegendGzip - rocket.gzip;
    const brotliDifference = smallestLegendBrotli - rocket.brotli;
    const describe = (difference, smallest, unit) =>
      difference > 0
        ? `${integer(difference)} B (${percent(difference / smallest)}) smaller ${unit}`
        : `${integer(-difference)} B (${percent(-difference / smallest)}) larger ${unit}`;
    const detail = `${describe(gzipDifference, smallestLegendGzip, 'gzip')}, ${describe(brotliDifference, smallestLegendBrotli, 'brotli')}`;
    let comparison;
    if (gzipDifference > 0 && brotliDifference > 0) {
      comparison = `smaller: ${detail}`;
      smaller.push(`${label}: ${detail} than the smaller Legend-State version`);
    } else {
      comparison = `**not smaller:** ${detail}`;
      larger.push(`${label}: ${detail} than the smaller Legend-State version`);
    }
    return [
      label,
      `${kilobytes(rocket.gzip)} / ${kilobytes(rocket.brotli)}`,
      `${kilobytes(legendV2.gzip)} / ${kilobytes(legendV2.brotli)}`,
      `${kilobytes(legendV3.gzip)} / ${kilobytes(legendV3.brotli)}`,
      comparison,
    ];
  });
  for (const claim of data.claims ?? []) {
    rows.push([
      "Legend-State's own published claim (what it measures is not stated)",
      '',
      `"${claim.text}" (${integer(claim.bytes)} B): **unverified claim, not a measurement**`,
      '',
      'reference only, not compared',
    ]);
  }
  lines.push(
    table(
      [
        'bundle',
        'Rocket State',
        `Legend-State ${data.versions['@legendapp/state']}`,
        `Legend-State ${data.versions['@legendapp/state-v3']}`,
        'Rocket State vs smaller Legend-State',
      ],
      rows,
      [':--', '--:', '--:', '--:', ':--'],
    ),
    '',
  );
  lines.push(
    `Rocket State is smaller than both Legend-State versions on ${smaller.length} of ${data.bundles.length} measured bundle rows` +
      (larger.length === 0
        ? ', i.e. on every row (gzip and brotli).'
        : `, and not smaller (gzip or brotli) on ${larger.length}.`),
    '',
    ...smaller.map((entry) => `- Smaller: ${entry}.`),
    ...larger.map((entry) => `- **Not smaller:** ${entry}.`),
    '',
  );
  const claim = (data.claims ?? [])[0];
  const coreRow = data.bundles.find((row) => row.id === 'core-export-all');
  const minimalRow = data.bundles.find((row) => row.id === 'core-minimal');
  if (claim !== undefined && coreRow !== undefined && minimalRow !== undefined) {
    lines.push(
      `Legend-State's documentation says "${claim.text}" without saying what is measured. Measured here, Legend-State ` +
        `${data.versions['@legendapp/state']} is ${kilobytes(coreRow.bytes.legendV2.gzip)} gzip for its whole core entry and ` +
        `${kilobytes(minimalRow.bytes.legendV2.gzip)} gzip for the minimal core program; v3 is ${kilobytes(coreRow.bytes.legendV3.gzip)} ` +
        `and ${kilobytes(minimalRow.bytes.legendV3.gzip)}. The claim is shown for reference only and is not used in any comparison.`,
      '',
    );
  }

  lines.push('### npm package footprint', '');
  const footprint = (entry) => ({
    size:
      entry.unpackedSize === null || entry.unpackedSize === undefined
        ? 'not available'
        : `${kilobytes(entry.unpackedSize)} (${integer(entry.unpackedSize)} B)`,
    files: entry.fileCount ?? 'not available',
  });
  const packageRows = [
    // The footprint is the one measured; the version is the report's (see `rootPackageVersion`)
    ['Rocket State', { ...data.packages.rocket, version: rootPackageVersion() }],
    ['Legend-State 2.x', data.packages.legendV2],
    ['Legend-State v3', data.packages.legendV3],
  ].map(([name, entry]) => [
    `${name} ${entry.version}`,
    footprint(entry).size,
    String(footprint(entry).files),
    entry.source + (entry.note ? ` - ${entry.note}` : ''),
  ]);
  lines.push(
    table(['package', 'unpacked size', 'files', 'source'], packageRows, [
      ':--',
      '--:',
      '--:',
      ':--',
    ]),
    '',
  );
  const rocketPack = data.packages.rocket;
  const legendSizes = [
    data.packages.legendV2.unpackedSize,
    data.packages.legendV3.unpackedSize,
  ].filter((value) => typeof value === 'number');
  if (typeof rocketPack.unpackedSize === 'number' && legendSizes.length === 2) {
    const smallestLegend = Math.min(...legendSizes);
    lines.push(
      rocketPack.unpackedSize < smallestLegend
        ? `Unpacked, Rocket State is ${integer(smallestLegend - rocketPack.unpackedSize)} B (${percent((smallestLegend - rocketPack.unpackedSize) / smallestLegend)}) smaller than the smaller Legend-State package.`
        : `Unpacked, Rocket State is **larger** than the smaller Legend-State package by ${integer(rocketPack.unpackedSize - smallestLegend)} B.`,
      '',
    );
  } else {
    lines.push(
      'Some package footprints are not available (the npm registry could not be reached), so no footprint comparison is made.',
      '',
    );
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Section 4: micro-benchmarks
// ---------------------------------------------------------------------------

const MICRO_FILES = [
  { file: 'creation.bench.ts', title: 'Creation (`benchmarks/creation.bench.ts`)' },
  { file: 'read-write.bench.ts', title: 'Reads and writes (`benchmarks/read-write.bench.ts`)' },
  { file: 'reactivity.bench.ts', title: 'Reactivity (`benchmarks/reactivity.bench.ts`)' },
  {
    file: 'react.bench.tsx',
    title: 'React lists in jsdom (`benchmarks/react.bench.tsx`)',
    caveat:
      "jsdom has no layout, style or paint, and its DOM is far slower than a browser's, so this table only compares the " +
      'JavaScript work of React plus each library. The authoritative React comparison is the real-Chrome scorecard above.',
  },
];

const CORE_COLUMNS = ['rocket-state', 'legend-state', 'legend-state-v3'];
const REACT_COLUMNS = [
  'rocket-state keyed',
  'rocket-state recycled',
  'legend-state For',
  'legend-state For optimized',
  'legend-state-v3 For',
  'legend-state-v3 For optimized',
];

/** Which Rocket State task is compared with which Legend-State tasks. */
const PAIRINGS = [
  {
    rocket: 'rocket-state',
    legends: ['legend-state', 'legend-state-v3'],
    label: 'Rocket vs best Legend',
  },
  {
    rocket: 'rocket-state keyed',
    legends: ['legend-state For', 'legend-state-v3 For'],
    label: 'keyed vs best `For`',
  },
  {
    rocket: 'rocket-state recycled',
    legends: ['legend-state For optimized', 'legend-state-v3 For optimized'],
    label: 'recycled vs best `For optimized`',
  },
];

/** Calls per second from the mean latency (ms), with the latency's margin of error. */
function microStat(task) {
  const mean = task.latency?.mean;
  if (!Number.isFinite(mean) || mean <= 0) return undefined;
  const moe = task.latency.moe ?? NaN;
  return {
    opsPerSecond: 1000 / mean,
    mean,
    moe,
    rme: task.latency.rme,
    samples: task.latency.samplesCount,
  };
}

function microCompare(rocket, legends) {
  if (rocket === undefined || legends.some((legend) => legend === undefined))
    return { text: 'n/a' };
  const best = legends.reduce((fastest, legend) => (legend.mean < fastest.mean ? legend : fastest));
  const noise = Math.abs(rocket.mean - best.mean) <= rocket.moe + best.moe;
  const slowerThanAny = legends.some((legend) => legend.mean < rocket.mean);
  if (rocket.mean <= best.mean) {
    return {
      text: `${fixed(best.mean / rocket.mean, 2)}x faster${noise ? ' (within noise)' : ''}`,
      slowerThanAny,
      best,
    };
  }
  return {
    text: `**${fixed(rocket.mean / best.mean, 2)}x slower**${noise ? ' (within noise)' : ''}`,
    slowerThanAny,
    best,
  };
}

function microSection() {
  const lines = ['## Micro-benchmarks (Vitest bench)', ''];
  const data = inputs.micro.data;
  if (data === undefined) {
    lines.push(
      notRun('The Vitest micro-benchmarks (`pnpm bench`) have not been run', inputs.micro),
    );
    return { text: lines.join('\n'), slower: [] };
  }
  lines.push(
    'Each row is one Vitest 5 benchmark (tinybench). A "call" is one invocation of the measured function, which performs the ' +
      'work named in the row (for example 1,000,000 reads). Cells are calls per second (1000 / mean latency in ms) ± the relative ' +
      'margin of error (95%), then the factor relative to the fastest library in that row. The comparison column divides by the ' +
      'faster Legend-State version; "within noise" means the 95% margins overlap. Rocket State is loaded from its built `dist/` ' +
      'output by Node itself, like Legend-State (see Methodology).',
    '',
  );
  const slower = [];
  const byFile = new Map();
  for (const fileResult of data.testResults ?? []) {
    byFile.set(basename(fileResult.name), fileResult);
  }
  for (const { file, title, caveat } of MICRO_FILES) {
    lines.push(`### ${title}`, '');
    if (caveat) lines.push(`> ${caveat}`, '');
    const fileResult = byFile.get(file);
    if (fileResult === undefined) {
      lines.push(notRun(`\`benchmarks/${file}\` is not in \`${INPUTS.micro}\``), '');
      continue;
    }
    const columns = file.endsWith('.tsx') ? REACT_COLUMNS : CORE_COLUMNS;
    const pairings = PAIRINGS.filter((pairing) => columns.includes(pairing.rocket));
    const rows = [];
    for (const assertion of fileResult.assertionResults ?? []) {
      const benchmark = (assertion.benchmarks ?? []).find(
        (candidate) => (candidate.tasks ?? []).length > 0,
      );
      if (assertion.status !== 'passed' || benchmark === undefined) {
        rows.push([
          assertion.title,
          ...columns.map(() =>
            assertion.status === 'passed' ? 'no result' : `**${assertion.status}**`,
          ),
          ...pairings.map(() => 'n/a'),
          'n/a',
        ]);
        continue;
      }
      const stats = Object.fromEntries(benchmark.tasks.map((task) => [task.name, microStat(task)]));
      const available = columns.map((name) => stats[name]).filter(Boolean);
      const fastest = available.reduce(
        (best, stat) => (stat.mean < best.mean ? stat : best),
        available[0],
      );
      const fastestName = columns.find((name) => stats[name] === fastest);
      const cells = columns.map((name) => {
        const stat = stats[name];
        if (stat === undefined) return 'n/a';
        return `${fixed(stat.opsPerSecond)} ±${fixed(stat.rme, 1)}% (${fixed(stat.opsPerSecond / fastest.opsPerSecond, 2)})`;
      });
      const comparisons = pairings.map((pairing) => {
        const result = microCompare(
          stats[pairing.rocket],
          pairing.legends.map((name) => stats[name]),
        );
        if (result.slowerThanAny) {
          for (const legendName of pairing.legends) {
            const legend = stats[legendName];
            if (legend !== undefined && legend.mean < stats[pairing.rocket].mean) {
              slower.push(
                `${title.split(' (')[0]}: "${assertion.title}" - \`${pairing.rocket}\` is ${fixed(stats[pairing.rocket].mean / legend.mean, 2)}x slower than \`${legendName}\``,
              );
            }
          }
        }
        return result.text;
      });
      rows.push([assertion.title, ...cells, ...comparisons, `\`${fastestName}\``]);
    }
    lines.push(
      table(
        [
          'benchmark',
          ...columns.map((name) => `\`${name}\` calls/s`),
          ...pairings.map((pairing) => pairing.label),
          'fastest',
        ],
        rows,
        [':--', ...columns.map(() => '--:'), ...pairings.map(() => ':--'), ':--'],
      ),
      '',
    );
  }
  lines.push(
    '**Where Rocket State is slower than at least one Legend-State version in the micro-benchmarks:**',
    '',
  );
  lines.push(
    slower.length === 0 ? '- Nowhere.' : slower.map((entry) => `- ${entry}.`).join('\n'),
    '',
  );
  return { text: lines.join('\n'), slower };
}

// ---------------------------------------------------------------------------
// Section 5: methodology
// ---------------------------------------------------------------------------

function methodologySection() {
  const metadata = inputs.krausest.data?.metadata;
  // Runs since 2026-11-30 record their first-paint loads apart (`firstPaintRuns`): those loads
  // are cross-origin isolated and carry a build comment. Earlier runs took `startupRuns` of them.
  const isFirstPaintIsolated = metadata?.firstPaintRuns !== undefined;
  const throttles = SCORECARD_METRICS.filter((metric) => metric.kind === 'duration').map(
    (metric) => {
      const factor = inputs.krausest.data?.apps?.[APPS.rocketKeyed]?.[metric.id]?.cpuThrottling;
      return `${metric.name} ${factor === undefined ? '?' : `${factor}x`}`;
    },
  );
  return [
    '## Methodology',
    '',
    '### Chrome reproduction of the krausest benchmark (scorecard)',
    '',
    '- Fifteen apps, built with identical esbuild settings (iife, minified, es2020, `NODE_ENV=production`) by `benchmarks/krausest/build.mjs`: ' +
      'the official krausest Legend-State app (keyed, and with `For optimized`) against Legend-State 2.x and v3; its one-to-one ' +
      'Rocket State counterpart (keyed with `keyExtractor`, and recycled without it); and one app for each of the nine other ways to hold state, ' +
      'listed under "Every library, the same benchmark". Identical DOM, CSS and data generation; one React for all except the Recoil app (React 18.3.1). ' +
      'Rocket State is bundled from its built `dist/`.',
    '- **Durations:** Chrome runs in a window on the screen, as in the official runner (headless Chrome paints on a fixed clock and ' +
      'makes every short operation wait for it). Every sample uses a fresh tab. Warm-up steps run first; before the measured click the pointer is moved onto the ' +
      'target, garbage is collected and the CPU throttle is applied. A Chrome trace runs around a real trusted click, made at a random ' +
      'point of the 60 Hz frame cycle (the paint that ends a measurement waits for the next tick of that cycle, so a click that always ' +
      'landed at the same point of it would favour one app over another); the duration is ' +
      `from the start of the click's \`EventDispatch\` to the end of the first \`Commit\` after the last \`Paint\`. Every measured action is verified against the DOM. ` +
      `CPU slowdown per benchmark (the factors of the official runner today; Legend-State's page was measured with an earlier, heavier set): ${throttles.join(', ')}.`,
    '- **Memory:** JS heap `usedSize` after two forced garbage collections (`HeapProfiler.collectGarbage`), in MB.',
    "- **Startup:** consistently interactive, script bootup time and main thread work cost are Lighthouse's `interactive`, " +
      '`bootup-time` and `mainthread-work-breakdown` audits (default mobile emulation, simulated throttling), with every file ' +
      'served uncompressed, as the official server serves them for its Lighthouse run. First paint is the `first-paint` entry of a ' +
      'fresh, unthrottled page load with every file of 1024 bytes or more compressed with brotli on each request, as the official ' +
      'server does for its size run' +
      (isFirstPaintIsolated
        ? ", and the page cross-origin isolated by the official server's COOP / COEP headers (without them Chrome gives paint times " +
          'in 4 ms steps); each run serves the script with another comment of a few bytes, so that the mean is free of the luck ' +
          'one build has with the compression time'
        : '') +
      '. Total kilobyte weight is the gzip-9 size of `main.js` + `index.html` from the build (deterministic).',
    `- **Runs:** ${metadata?.runsPerBenchmark ?? '?'} samples per app for every duration and memory benchmark, ${metadata?.startupRuns ?? '?'} Lighthouse runs per app, ` +
      `${metadata?.firstPaintRuns ?? metadata?.startupRuns ?? '?'} first-paint loads per app; ` +
      'runs are interleaved (run 1 of every app, then run 2, ...) with the app order rotated on every run, so drift and thermal effects hit all apps equally.',
    `- **Confidence interval:** \`${metadata?.confidenceInterval ?? 'two-sided 95% Student t: t(0.975, n-1) * stddev / sqrt(n)'}\`.`,
    '- Details and differences from the official harness: `benchmarks/krausest/README.md`.',
    '',
    '### Micro-benchmarks',
    '',
    '- Vitest 5 benchmark mode (`bench` test-context fixture, `bench.compare`, tinybench). Core files run in Node (`core` project), ' +
      'the React file in jsdom (`react` project). Each library gets the same time budget and minimum sample count per row; ' +
      'registration order is rotated between rows so no library always runs first.',
    '- Setup (creating observables, attaching effects, mounting lists, building input data) happens in tinybench hooks outside the ' +
      'measured window unless creation is what is measured; every subscription is disposed after its row. Every row is first run once ' +
      'and checked (values, effect run counts, rendered DOM), so no library can win by skipping work. Results are consumed so the JIT ' +
      'cannot remove the work.',
    "- Rocket State is loaded from its built `dist/` (CommonJS build) with Node's own `require`, and Legend-State from `node_modules` " +
      "by Node's own `import`, so neither runs through Vite's module runner. Importing Rocket State's `src/` through the runner " +
      'would add an export-getter lookup to every internal call (Vitest warns about it) and was measured to make Rocket State 1.7x to 3x ' +
      'slower than its own build, which would not be a fair comparison. `ROCKET_STATE_BENCH_SOURCE=1 pnpm bench` measures `src/` anyway.',
    '- Each library is used idiomatically: Legend-State `observable`, `observe`, `batch`, `computed` (2.x) or `observable(fn)` (v3), ' +
      '`onChange`, `For` / `For optimized` with `useSelector` (2.x) or `use$` (v3); Rocket State `pod`, `satellite`, `launchPods`, ' +
      '`pod(fn)`, `onChange`, `Satellite.Each`.',
    '',
    '### Bundle size',
    '',
    '- One esbuild configuration for every library and row (see the size section), gzip level 9 and brotli quality 11. ' +
      "Minimal-usage rows are the same small program written with each library's documented API.",
    '',
    '### Fairness rules',
    '',
    '- The Legend-State krausest apps are the official code (only `createRoot` and the shared page chrome changed); nothing is tuned for one library.',
    '- Same machine, same run, same data, same build settings, interleaved order. Every result where Rocket State is behind, or ahead only within noise, is reported as such.',
    '',
    '### Known limitations',
    '',
    '- One machine. Absolute numbers differ on other hardware; relative numbers usually hold but are not guaranteed to.',
    '- Headless Chrome driven by puppeteer-core with its own trace rule, not the official WebDriver harness.',
    "- Lighthouse's simulated time to interactive is quantised: it moves in steps of about 150 ms with the uncompressed size of the bundle, so two apps on the same step get the same figure whatever their libraries do.",
    '- Script bootup time and main thread work cost are a few milliseconds of real work under a simulated 4x slowdown; at five runs their intervals are wider than any difference between the libraries.',
    '- Memory is the JS heap only (no DOM or GPU memory).',
    '- Micro-benchmarks isolate single operations; jsdom has no layout or paint. Other processes running during a benchmark add noise.',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/** BENCHMARKS.md is included into a VitePress page: fail loudly instead of breaking the docs build. */
function assertVitePressSafe(markdown) {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const problems = [];
  if (/[<>]/.test(withoutCode.replace(/^> /gm, ''))) problems.push('angle bracket outside code');
  if (markdown.includes('{{') || markdown.includes('}}')) problems.push('`{{` or `}}`');
  if (/\]\((?!https?:)/.test(markdown)) problems.push('relative link');
  const titles = markdown.split('\n').filter((line) => /^# /.test(line));
  if (titles.length !== 1) problems.push(`expected exactly one "#" title, found ${titles.length}`);
  if (problems.length > 0) {
    const offending = withoutCode
      .split('\n')
      .filter((line) => /[<>]/.test(line.replace(/^> /, '')))
      .slice(0, 5);
    throw new Error(
      `BENCHMARKS.md would break the VitePress include: ${problems.join(', ')}\n${offending.join('\n')}`,
    );
  }
}

// ----------------------------------------------------------------------------
// README summary
// ----------------------------------------------------------------------------

const README_SUMMARY_START = '<!-- BENCHMARK_SUMMARY_START -->';
const README_SUMMARY_END = '<!-- BENCHMARK_SUMMARY_END -->';

/** Returns the first line of the report matching `pattern`, or `undefined`. */
function findReportLine(report, pattern) {
  return report.split('\n').find((line) => pattern.test(line));
}

/**
 * "ahead on 13 of 16 and level on 2", from the report's line for one set of apps.
 * The README sells: it says where Rocket State leads. What is not a lead is in the
 * report, in full, and on the site's trade-offs page with the reason for each choice.
 */
function leadSentence(reportLine) {
  const counts = /ahead on (\d+) of (\d+), ahead within noise on (\d+), tied on (\d+)/.exec(
    reportLine ?? '',
  );
  if (counts === null) {
    return undefined;
  }
  const label = /^- \*\*(.+?):\*\*/.exec(reportLine)?.[1] ?? 'Apps';
  const level = Number(counts[3]) + Number(counts[4]);
  const lead = `ahead on ${counts[1]} of ${counts[2]}`;
  return `- **${label}:** Rocket State is ${level === 0 ? lead : `${lead} and level on ${level}`}.`;
}

/**
 * Rewrites the block between the README's benchmark markers from the report that
 * was just generated, so the README can never quote numbers the report does not
 * contain. Every figure is copied from the report; nothing is measured here.
 * Skipped (with a log line) when the README or its markers are missing, and when
 * the report is written somewhere other than the repository root.
 */
async function updateReadmeSummary(report) {
  const readmePath = join(options.root, 'README.md');
  if (options.out !== join(options.root, 'BENCHMARKS.md') || !existsSync(readmePath)) {
    return;
  }
  const readme = readFileSync(readmePath, 'utf8');
  const startIndex = readme.indexOf(README_SUMMARY_START);
  const endIndex = readme.indexOf(README_SUMMARY_END);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    console.log('README.md has no benchmark summary markers; left unchanged');
    return;
  }

  const keyedLine = findReportLine(report, /^- \*\*Keyed /);
  const nonKeyedLine = findReportLine(report, /^- \*\*Non-keyed /);
  const sizeLine = findReportLine(report, /^Rocket State is .* measured bundle rows/);
  const packageLine = findReportLine(report, /^Unpacked, Rocket State is /);
  const slowerHeadingIndex = report.indexOf('**Where Rocket State is slower than at least one');
  const slowerBullets =
    slowerHeadingIndex === -1
      ? []
      : report
          .slice(slowerHeadingIndex)
          .split('\n')
          .slice(1)
          .filter((line) => line.trim() !== '')
          .slice(0, 40);
  const firstNonBullet = slowerBullets.findIndex((line) => !line.startsWith('- '));
  const microBullets =
    firstNonBullet === -1 ? slowerBullets : slowerBullets.slice(0, firstNonBullet);
  // (The report's own sentence, up to where it starts counting what is not smaller)
  const sizeLead = sizeLine?.replace(/, and not smaller.*$/, '.');
  const isFastestOnEveryRow = microBullets.length === 1 && microBullets[0] === '- Nowhere.';
  const microSentence = isFastestOnEveryRow
    ? 'Rocket State is at least as fast as both Legend-State versions on every row.'
    : 'every row, with both Legend-State versions beside it, is in [BENCHMARKS.md](./BENCHMARKS.md).';

  const lines = [
    README_SUMMARY_START,
    '_This block is generated from [BENCHMARKS.md](./BENCHMARKS.md) by `pnpm bench:report`; ' +
      'the full tables, the method, and the raw result files are there._',
    '',
    `Compared with Legend-State ${packageVersion('@legendapp/state') ?? '2.x'} and ` +
      `${packageVersion('@legendapp/state-v3') ?? 'v3'} on the same machine, in the same runs.`,
    '',
    '**The 16 metrics of Legend-State\'s published "Fast" page** (krausest js-framework-benchmark, ' +
      'reproduced in real Chrome; lower is better on every metric):',
    '',
    leadSentence(keyedLine) ?? '- Keyed: not run.',
    leadSentence(nonKeyedLine) ?? '- Non-keyed: not run.',
    '',
    `**Bundle size** (one esbuild + gzip/brotli method for every library): ${sizeLead ?? 'not run.'}` +
      (packageLine === undefined ? '' : ` ${packageLine}`),
    '',
    `**Micro-benchmarks** (Vitest bench): ${microSentence}`,
    README_SUMMARY_END,
  ];
  const updatedReadme =
    readme.slice(0, startIndex) +
    lines.join('\n') +
    readme.slice(endIndex + README_SUMMARY_END.length);
  if (updatedReadme !== readme) {
    await writeFile(readmePath, updatedReadme);
    console.log('Updated the benchmark summary in README.md');
  }
}

// ----------------------------------------------------------------------------
// README: where Rocket State leads among every library, in a few sentences
// ----------------------------------------------------------------------------

const README_COMPARISON_START = '<!-- COMPARISON_SUMMARY_START -->';
const README_COMPARISON_END = '<!-- COMPARISON_SUMMARY_END -->';

/**
 * Where Rocket State stands on one measurement, from the report's verdicts: `first`
 * (clearly ahead of every other library), `level` (behind none, and not clearly ahead
 * of at least one), or `undefined`.
 */
function standingAmong(metric, libraries) {
  const verdicts = libraries
    .map((library) => metric.libraries[library.id].result.verdict)
    .filter((verdictName) => verdictName !== 'not run');
  if (verdicts.some((verdictName) => verdictName.startsWith('behind'))) {
    return undefined;
  }
  return verdicts.every((verdictName) => verdictName === 'ahead') ? 'first' : 'level';
}

/**
 * The README sells, so this list says where Rocket State leads and nothing else. Every
 * measurement, also the ones it does not lead, is in BENCHMARKS.md, and each cost is on
 * the site's trade-offs page with the reason it was chosen: the bytes link goes there.
 */
function comparisonSummaryLines(comparison) {
  const stateLibraries = LIBRARIES;
  const libraryCount = stateLibraries.length + 1;
  const ofKind = (kind) =>
    comparison.metrics.filter((metric) => metric.kind === kind && metric.rocket !== undefined);
  const namesWith = (kind, standing) =>
    ofKind(kind)
      .filter((metric) => standingAmong(metric, stateLibraries) === standing)
      .map((metric) => metric.name);
  const leadLine = (kind, firstWords, levelWords, unit) => {
    const first = namesWith(kind, 'first');
    const level = namesWith(kind, 'level');
    const lead = `${firstWords} of the ${libraryCount} state libraries on ${first.length} of ${ofKind(kind).length} ${unit} (${first.join('; ')})`;
    return level.length === 0 ? `${lead}.` : `${lead}, and ${levelWords} on ${level.join('; ')}.`;
  };
  const costs = libraryCosts() ?? [];
  const ours = costs.find((entry) => entry.app === 'rocket-keyed');
  const lines = [
    '_This list is generated from the measurements by `pnpm bench:report`. "State libraries" are the ' +
      `${libraryCount} libraries in the charts._`,
    '',
    `- **Speed:** ${leadLine('duration', 'the fastest', 'level with the fastest', 'operations')}`,
    `- **Memory:** ${leadLine('memory', 'the least memory', 'level with the least', 'measurements')}`,
  ];
  if (ours !== undefined) {
    lines.push(
      `- **Size:** the engine adds ${fixed(ours.gzip / 1024, 2)} KB gzip to an app. ` +
        '[What those bytes buy](https://rocket-state.com/why/trade-offs#bytes).',
    );
  }
  return lines;
}

async function updateReadmeComparison(comparison) {
  const readmePath = join(options.root, 'README.md');
  if (!existsSync(readmePath)) return;
  const readme = readFileSync(readmePath, 'utf8');
  const startIndex = readme.indexOf(README_COMPARISON_START);
  const endIndex = readme.indexOf(README_COMPARISON_END);
  if (startIndex === -1 || endIndex === -1) return;
  const block = [
    README_COMPARISON_START,
    ...comparisonSummaryLines(comparison),
    README_COMPARISON_END,
  ];
  const updatedReadme =
    readme.slice(0, startIndex) +
    block.join('\n') +
    readme.slice(endIndex + README_COMPARISON_END.length);
  if (updatedReadme !== readme) {
    await writeFile(readmePath, updatedReadme);
    console.log('Updated the comparison summary in README.md');
  }
}

const micro = microSection();
const everyLibrary = comparisonSection();
if (everyLibrary.comparison !== undefined) {
  // Read by the charts on the docs site and in the README
  await writeFile(
    join(options.root, 'benchmarks/comparison.json'),
    JSON.stringify(
      {
        rocket: ROCKET_LIBRARY,
        libraries: LIBRARIES,
        ...everyLibrary.comparison,
        // What each library adds to the same app, in bytes, smallest first
        addedSize: (libraryCosts() ?? []).map((entry) => ({
          label: entry.label.replace(/\*/g, ''),
          app: entry.app,
          gzipBytes: entry.gzip,
          brotliBytes: entry.brotli,
          againstReact18: entry.againstReact18,
        })),
      },
      null,
      2,
    ) + '\n',
  );
}
const markdown =
  [
    environmentSection(),
    scorecardSection(),
    everyLibrary.text,
    sizeSection(),
    micro.text,
    methodologySection(),
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd() + '\n';
assertVitePressSafe(markdown);
await writeFile(options.out, markdown);
await updateReadmeSummary(markdown);
if (everyLibrary.comparison !== undefined) {
  await updateReadmeComparison(everyLibrary.comparison);
}
const missing = Object.entries(inputs)
  .filter(([, input]) => input.data === undefined)
  .map(([, input]) => input.path);
console.log(`Wrote ${options.out}${missing.length > 0 ? ` (not run: ${missing.join(', ')})` : ''}`);
