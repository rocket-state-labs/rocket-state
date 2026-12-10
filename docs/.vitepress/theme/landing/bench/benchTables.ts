/**
 * The tables of the home page's benchmark section, built from the file the
 * benchmark report writes (`benchmarks/comparison.json`). No number here is
 * typed: every value, and whether a benchmark is shown at all, comes from what
 * was measured.
 *
 * The section shows where Rocket State leads, so a benchmark gets a table only
 * if Rocket State is ahead of, or level with, every library it was measured
 * against. A later run that changes that takes the table off the page by itself.
 * Every other row is on the page the section links to.
 */
import comparison from '@benchmarks/comparison.json';

export interface Contender {
  id: string;
  name: string;
  /** The library's own logo, from `docs/public/libraries/`. Rocket State draws its mark instead. */
  logo?: string;
  isRocket: boolean;
  value: number;
  /** How much more time or memory than Rocket State, as a share (0.1 is 10% more). */
  extra: number;
  /**
   * The benchmark report calls this library level with Rocket State (its verdict is
   * `tied`: 1% apart or less). Read from the report, never worked out from the figures.
   */
  isTied: boolean;
}

/** One slide of the section: a few benchmarks of a kind, side by side. */
export interface BenchPage {
  title: string;
  tables: BenchTable[];
}

export interface BenchTable {
  id: string;
  title: string;
  unit: string;
  /** What "less" means here, in one word, for the one that used least. Empty where Rocket State is not that one. */
  bestWord: string;
  /** Some library is level with Rocket State here: Rocket State's row is then one of the tied rows. */
  hasTie: boolean;
  /** The official runner slows the processor for the short benchmarks; 1 is not slowed. */
  cpuSlowdown: number;
  /** Fastest first. */
  contenders: Contender[];
  /** The largest value in the table: the full length of a bar. */
  longest: number;
}

interface Measured {
  mean: number;
}

interface Metric {
  id: string;
  unit: string;
  kind: string;
  cpuThrottling: number;
  rocket: Measured;
  libraries: Record<string, { stat: Measured; result: { verdict: string } }>;
}

/**
 * The official logos, with transparent backgrounds, as each project publishes them:
 *  - Zustand: `docs/favicon.ico` in pmndrs/zustand (a PNG of the bear)
 *  - Jotai: `img/jotai-mascot.png` in pmndrs/jotai
 *  - Valtio: `website/public/favicon.ico` in pmndrs/valtio
 *  - MobX: `docs/assets/mobx.png` in mobxjs/mobx
 *  - Redux and Redux Toolkit: `logo/logo.svg` in reduxjs/redux
 *  - Recoil: `docs/static/img/logo-symbol.svg` on the docs branch of facebookexperimental/Recoil
 *  - Legend-State: `docs/public/assets/logo.png` in LegendApp/legend-docs
 * The PNGs were made smaller (128 px at most); nothing else was changed.
 */
export const LOGOS: Record<string, string> = {
  legend: '/libraries/legend-state.png',
  zustand: '/libraries/zustand.png',
  jotai: '/libraries/jotai.png',
  valtio: '/libraries/valtio.png',
  mobx: '/libraries/mobx.png',
  reduxToolkit: '/libraries/redux.svg',
  redux: '/libraries/redux.svg',
  recoil: '/libraries/recoil.svg',
};

/** The slides in the order the section shows them, and each benchmark's name in plain words. */
const PAGES: Array<{ title: string; benchmarks: Array<[metricId: string, title: string]> }> = [
  {
    title: 'Create',
    benchmarks: [
      ['01_run1k', 'Create 1,000 rows'],
      ['07_create10k', 'Create 10,000 rows'],
      ['02_replace1k', 'Replace 1,000 rows'],
    ],
  },
  {
    title: 'Memory',
    benchmarks: [
      ['22_run-memory', 'Memory with 1,000 rows'],
      ['26_run-10k-memory', 'Memory with 10,000 rows'],
      ['25_run-clear-memory', 'Memory after 5 create and clear cycles'],
    ],
  },
  {
    title: 'Update',
    benchmarks: [
      ['04_select1k', 'Select a row'],
      ['03_update10th1k', 'Update every 10th row'],
      ['05_swap1k', 'Swap two rows'],
    ],
  },
  {
    title: 'Add and remove',
    benchmarks: [
      ['08_append1k', 'Append 1,000 rows'],
      ['06_remove-one-1k', 'Remove a row'],
      ['09_clear1k', 'Clear 1,000 rows'],
    ],
  },
];

const LEADING_VERDICTS = new Set(['ahead', 'tied']);

function buildTable(metric: Metric, title: string): BenchTable | undefined {
  const results = Object.values(metric.libraries);
  if (!results.every((library) => LEADING_VERDICTS.has(library.result.verdict))) {
    return undefined;
  }
  const rocketValue = metric.rocket.mean;
  const contenders: Contender[] = comparison.libraries.map((library) => {
    const value = metric.libraries[library.id].stat.mean;
    return {
      id: library.id,
      name: library.label,
      logo: LOGOS[library.id],
      isRocket: false,
      value,
      extra: value / rocketValue - 1,
      isTied: metric.libraries[library.id].result.verdict === 'tied',
    };
  });
  contenders.sort((one, other) => one.value - other.value);
  contenders.unshift({
    id: comparison.rocket.id,
    name: comparison.rocket.label,
    isRocket: true,
    value: rocketValue,
    extra: 0,
    isTied: false,
  });
  return {
    id: metric.id,
    title,
    unit: metric.unit,
    bestWord: metric.kind === 'memory' ? 'lightest' : 'fastest',
    hasTie: contenders.some((contender) => contender.isTied),
    cpuSlowdown: metric.cpuThrottling,
    contenders,
    longest: Math.max(...contenders.map((contender) => contender.value)),
  };
}

export const BENCH_PAGES: BenchPage[] = PAGES.map((page) => ({
  title: page.title,
  tables: page.benchmarks.flatMap(([metricId, title]) => {
    const metric = (comparison.metrics as unknown as Metric[]).find((other) => other.id === metricId);
    const table = metric === undefined ? undefined : buildTable(metric, title);
    return table === undefined ? [] : [table];
  }),
})).filter((page) => page.tables.length > 0);

/** A measurement as the tables print it: three figures or so, never more than was measured. */
export function formatValue(value: number): string {
  if (value < 10) {
    return value.toFixed(2);
  }
  if (value < 100) {
    return value.toFixed(1);
  }
  return value.toFixed(0);
}

/**
 * A difference as a percentage, without its sign. Under 2% it keeps one decimal:
 * the page counts 1% or less as a tie, so a lead of 1.4% must not read "1%". From
 * 2% up a whole number says enough, and a figure that rounds to 2.0 is written "2".
 */
function formatPercent(share: number): string {
  const percent = share * 100;
  const toTenths = Math.round(percent * 10) / 10;
  if (toTenths < 2) {
    // A difference the report measured is never printed as none
    return Math.max(0.1, toTenths).toFixed(1);
  }
  return Math.round(percent).toString();
}

/** "+1.4%" and "+12%" up to double, "2.6×" beyond it; "-8%" for one that took less than Rocket State. */
export function formatExtra(extra: number): string {
  if (extra >= 1) {
    return `${(extra + 1).toFixed(1)}×`;
  }
  if (extra < 0) {
    return `-${formatPercent(-extra)}%`;
  }
  return `+${formatPercent(extra)}%`;
}
