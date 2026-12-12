import comparison from '../../../../../../benchmarks/comparison.json' with { type: 'json' };
import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture } from '../capture.ts';

/**
 * The story of "Benchmarking React State Management", as the repository's stored run tells it:
 * the means, intervals and verdicts of `benchmarks/comparison.json` (which the site's races read
 * too), and what `read-results.mjs` printed from the files beside it (every sample of one row,
 * each speed row's spread, the machine, the versions, an earlier session and the micro-benchmarks).
 * No benchmark runs for the article; every figure it shows is read here.
 */
export const CAPTURE = capture as unknown as Capture;

export type Verdict = 'ahead' | 'ahead (within noise)' | 'tied' | 'behind (within noise)' | 'behind';

/**
 * A verdict in the words a reader sees. The report's "behind" is said as whose mean is lower:
 * `another library lower`, or the library's own name where the drawing gives it.
 */
export function verdictWords(verdict: Verdict, library = 'another library'): string {
  if (verdict === 'behind') return `${library} lower`;
  if (verdict === 'behind (within noise)') return `${library} lower, within noise`;
  if (verdict === 'ahead (within noise)') return 'ahead, within noise';
  return verdict;
}

interface Stat {
  mean: number;
  ci95: number;
  count: number;
}

export interface Metric {
  id: string;
  name: string;
  unit: string;
  kind: string;
  rocket: Stat;
  libraries: Record<string, { stat: Stat; result: { verdict: Verdict; ratio: number } }>;
}

export interface Library {
  id: string;
  app: string;
  label: string;
}

export const METRICS = comparison.metrics as unknown as Metric[];
export const LIBRARIES = comparison.libraries as unknown as Library[];
export const ADDED = comparison.addedSize as Array<{ label: string; app: string; gzipBytes: number }>;
export const ROCKET_APP = comparison.rocket.app;

export function metricOf(id: string): Metric {
  const found = METRICS.find((metric) => metric.id === id);
  if (found === undefined) throw new Error(`comparison.json has no metric "${id}"`);
  return found;
}

export const labelOf = (id: string) => LIBRARIES.find((library) => library.id === id)?.label ?? id;
export const labelOfApp = (app: string) =>
  app === ROCKET_APP ? 'Rocket State' : (LIBRARIES.find((library) => library.app === app)?.label ?? app);

// ---- What read-results.mjs printed ------------------------------------------------------------

interface Spread {
  count: number;
  mean: number;
  median: number;
  stddev: number;
  min: number;
  max: number;
  ci95: number;
}

interface Printed {
  environment?: {
    cpu: string;
    cores: number;
    memoryGB: number;
    os: string;
    processorInUseAtStart: number;
    powerSources: string[];
    framesPerSecond: number[];
    headless: boolean;
    chrome: string;
    wallClockSeconds: number;
    startupRuns: number;
    firstPaintRuns: number;
    memoryRuns: number;
  };
  versions?: Record<string, string>;
  apps?: string[];
  row?: string;
  name?: string;
  byApp?: Record<string, Spread>;
  samplesOf?: string;
  strip?: Record<string, number[]>;
  earlierSession?: { app: string; column: string; means: Record<string, number> };
  microLeads?: number[];
}

const PRINTED: Printed[] = CAPTURE.runs['stored-results'].screen.map((line) => JSON.parse(line) as Printed);
const printedWith = <Key extends keyof Printed>(key: Key): NonNullable<Printed[Key]> => {
  const found = PRINTED.find((line) => line[key] !== undefined)?.[key];
  if (found === undefined) throw new Error(`read-results.mjs printed no "${key}"`);
  return found as NonNullable<Printed[Key]>;
};

export const ENVIRONMENT = printedWith('environment');
export const VERSIONS = printedWith('versions');
export const APPS = printedWith('apps');
export const STRIP_ROW = printedWith('samplesOf');
export const STRIP = printedWith('strip');
export const EARLIER = printedWith('earlierSession');
export const MICRO_LEADS = printedWith('microLeads');

/** Each speed row's spread, by row id and app. */
export const SPREADS: Record<string, Record<string, Spread>> = Object.fromEntries(
  PRINTED.filter((line) => line.row !== undefined).map((line) => [line.row as string, line.byApp as Record<string, Spread>]),
);

// ---- Readings the text makes ----------------------------------------------------------------------

export const SPEED_METRICS = METRICS.filter((metric) => metric.kind === 'duration');

/** The library with the lowest mean of a row other than Rocket State, and its mean. */
export function nextLowest(metric: Metric): { id: string; mean: number } {
  const [id, entry] = Object.entries(metric.libraries).reduce((best, current) =>
    current[1].stat.mean < best[1].stat.mean ? current : best,
  );
  return { id, mean: entry.stat.mean };
}

const percent = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`;
const gapOf = (metric: Metric, id: string) => metric.libraries[id].stat.mean / metric.rocket.mean - 1;

const create10k = metricOf('07_create10k');
const runMemory = metricOf('22_run-memory');
const select = metricOf('04_select1k');
const readyMemory = metricOf('21_ready-memory');

/** The four rows whose closest library is nearest, and how near. */
export const NARROW_ROWS = ['05_swap1k', '06_remove-one-1k', '03_update10th1k', '09_clear1k'].map((id) => {
  const metric = metricOf(id);
  const closest = nextLowest(metric);
  return { metric, closest: closest.id, gap: closest.mean / metric.rocket.mean - 1 };
});

/**
 * How many tests of a kind Rocket State leads, of how many: its mean the lowest, or level with the
 * lowest, of every library. The rule of the home page's headline (`components/benchHeadline.ts`),
 * which the article's sentences read through `bench.led.*`.
 */
export function ledOf(kind: string): string {
  const ofKind = METRICS.filter((metric) => metric.kind === kind);
  const led = ofKind.filter((metric) => Object.values(metric.libraries).every((entry) => metric.rocket.mean <= entry.stat.mean));
  return `${led.length} of ${ofKind.length}`;
}

/** Whether every speed row is ahead of or tied with every library. */
export const SPEED_AHEAD_OR_TIED = SPEED_METRICS.every((metric) =>
  Object.values(metric.libraries).every((entry) => entry.result.verdict === 'ahead' || entry.result.verdict === 'tied'),
);

/** The verdicts of every row against every library. */
export const PAIRINGS = METRICS.flatMap((metric) => Object.values(metric.libraries).map((entry) => entry.result.verdict));

const rocketStrip = STRIP[ROCKET_APP];
const otherFastest = Object.entries(STRIP)
  .filter(([app]) => app !== ROCKET_APP)
  .map(([app, samples]) => ({ app, fastest: Math.min(...samples) }))
  .reduce((best, current) => (current.fastest < best.fastest ? current : best));

/** Zustand's means now against an earlier session the harness's README records. */
export const BETWEEN = Object.entries(EARLIER.means).map(([name, earlier]) => {
  const metric = SPEED_METRICS.find((candidate) => candidate.name.startsWith(name));
  if (metric === undefined) throw new Error(`No speed row is called "${name}"`);
  const stored = metric.libraries.zustand.stat;
  return { name, change: Math.abs(stored.mean / earlier - 1), interval: stored.ci95 / stored.mean };
});
const betweenSteady = BETWEEN.filter((row) => row.name !== 'select row' && row.name !== 'remove row');
const betweenOf = (name: string) => BETWEEN.find((row) => row.name === name)?.change ?? Number.NaN;

const addedSorted = [...ADDED].sort((first, second) => first.gzipBytes - second.gzipBytes);
const addedRocket = ADDED.find((entry) => entry.app === ROCKET_APP);
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const ms = (value: number) => value.toFixed(0);
const twoPlaces = (value: number) => value.toFixed(2);

/** The figures the article's sentences read (`<Fact name="benchmark.create10kRocket" />`). */
export const FACTS: Record<string, string> = {
  libraryCount: String(LIBRARIES.length + 1),
  appCount: String(APPS.length),
  rocketVersion: VERSIONS['rocket-state'],
  legendVersion: VERSIONS['@legendapp/state'],
  legendV3Version: VERSIONS['@legendapp/state-v3'],
  zustandVersion: VERSIONS.zustand,
  jotaiVersion: VERSIONS.jotai,
  valtioVersion: VERSIONS.valtio,
  mobxVersion: VERSIONS.mobx,
  mobxReactLiteVersion: VERSIONS['mobx-react-lite'],
  reduxToolkitVersion: VERSIONS['@reduxjs/toolkit'],
  reactReduxVersion: VERSIONS['react-redux'],
  reduxVersion: VERSIONS.redux,
  recoilVersion: VERSIONS.recoil,
  reactVersion: VERSIONS.react,
  react18Version: VERSIONS['react-18 (recoil app only)'],
  chromeVersion: ENVIRONMENT.chrome,
  nodeVersion: VERSIONS.node.replace(/^v/, ''),
  cpu: ENVIRONMENT.cpu,
  cores: String(ENVIRONMENT.cores),
  memoryGB: String(ENVIRONMENT.memoryGB),
  os: ENVIRONMENT.os,
  power: ENVIRONMENT.powerSources.join(', '),
  processorAtStart: `${ENVIRONMENT.processorInUseAtStart}%`,
  framesPerSecond: ENVIRONMENT.framesPerSecond.join(', '),
  wallClock: inWords(ENVIRONMENT.wallClockSeconds),
  speedRuns: String(create10k.rocket.count),
  selectRuns: String(select.rocket.count),
  memoryRuns: String(ENVIRONMENT.memoryRuns),
  startupRuns: String(ENVIRONMENT.startupRuns),
  firstPaintRuns: String(ENVIRONMENT.firstPaintRuns),
  create10kRocket: ms(create10k.rocket.mean),
  create10kNext: ms(nextLowest(create10k).mean),
  create10kNextName: labelOf(nextLowest(create10k).id),
  runMemoryRocket: runMemory.rocket.mean.toFixed(3),
  runMemoryNext: nextLowest(runMemory).mean.toFixed(3),
  runMemoryNextName: labelOf(nextLowest(runMemory).id),
  selectJotaiRatio: (select.libraries.jotai.stat.mean / select.rocket.mean).toFixed(1),
  selectValtioRatio: (select.libraries.valtio.stat.mean / select.rocket.mean).toFixed(1),
  narrowGapMin: percent(Math.min(...NARROW_ROWS.map((row) => row.gap))),
  narrowGapMax: percent(Math.max(...NARROW_ROWS.map((row) => row.gap))),
  readyMemoryZustand: percent(-gapOf(readyMemory, 'zustand')),
  addedBytes: inWords(addedRocket?.gzipBytes ?? 0),
  addedRank: ORDINALS[addedSorted.findIndex((entry) => entry.app === ROCKET_APP)],
  addedEntries: NUMBER_WORDS[ADDED.length] ?? String(ADDED.length),
  zustandAdded: inWords(ADDED.find((entry) => entry.app === 'zustand')?.gzipBytes ?? 0),
  selectStddev: twoPlaces(SPREADS['04_select1k'][ROCKET_APP].stddev),
  selectMean: twoPlaces(select.rocket.mean),
  slowestRocket: twoPlaces(Math.max(...rocketStrip)),
  fastestOther: twoPlaces(otherFastest.fastest),
  fastestOtherName: labelOfApp(otherFastest.app),
  betweenSteadyMin: percent(Math.min(...betweenSteady.map((row) => row.change)), 1),
  betweenSteadyMax: percent(Math.max(...betweenSteady.map((row) => row.change)), 1),
  betweenSelect: percent(betweenOf('select row'), 1),
  betweenRemove: percent(betweenOf('remove row'), 1),
  betweenInterval: percent(Math.ceil(Math.max(...BETWEEN.map((row) => row.interval)) * 100) / 100),
  ties: String(PAIRINGS.filter((verdict) => verdict === 'tied').length),
  pairings: String(PAIRINGS.length),
  microMin: `${Math.min(...MICRO_LEADS).toFixed(2)}x`,
  microMax: `${Math.max(...MICRO_LEADS).toFixed(2)}x`,
  metricCount: String(METRICS.length),
};
