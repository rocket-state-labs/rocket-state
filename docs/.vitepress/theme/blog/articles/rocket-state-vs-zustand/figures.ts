import comparison from '../../../../../../benchmarks/comparison.json' with { type: 'json' };
import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import { CAPTURE } from './story.ts';

/**
 * The figures of "Rocket State vs. Zustand" that the repository holds: every stored benchmark row
 * of Rocket State against Zustand (`benchmarks/comparison.json`, which `pnpm bench:report`
 * writes), what each adds to the same app, and the releases of Zustand the adapter was run
 * against. Nothing here is typed: a new benchmark report changes the sentences and the chart.
 */
interface Stat {
  mean: number;
  ci95: number;
}

interface Metric {
  id: string;
  name: string;
  unit: string;
  kind: 'duration' | 'memory' | 'startup' | 'size';
  rocket: Stat;
  libraries: Record<string, { stat: Stat; result: { verdict: string; ratio: number } }>;
}

export interface BenchRow {
  id: string;
  name: string;
  unit: string;
  kind: Metric['kind'];
  rocket: number;
  zustand: number;
  /** As the report words it against Zustand: `ahead`, `behind`, `behind (within noise)`, `tie`. */
  verdict: string;
}

const METRICS = comparison.metrics as unknown as Metric[];

export const ROWS: BenchRow[] = METRICS.map((metric) => ({
  id: metric.id,
  name: metric.name,
  unit: metric.unit,
  kind: metric.kind,
  rocket: metric.rocket.mean,
  zustand: metric.libraries.zustand.stat.mean,
  verdict: metric.libraries.zustand.result.verdict,
}));

function rowOf(id: string): BenchRow {
  const row = ROWS.find((candidate) => candidate.id === id);
  if (row === undefined) throw new Error(`benchmarks/comparison.json has no row ${id}`);
  return row;
}

/** A mean as the report prints it: three figures, `199`, `24.3`, `4.37`. */
export function meanOf(value: number): string {
  if (value >= 100) return Math.round(value).toLocaleString('en-US');
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

const withUnit = (value: number, unit: string) => `${meanOf(value)} ${unit}`;
/** Zustand's mean over Rocket State's: `1.07x`. */
const zustandOver = (id: string) => `${(rowOf(id).zustand / rowOf(id).rocket).toFixed(2)}x`;
/** Rocket State's mean over Zustand's: `1.03x`, `0.990`. */
const rocketOver = (id: string) => rowOf(id).rocket / rowOf(id).zustand;

interface Added {
  app: string;
  gzipBytes: number;
}
const ADDED = comparison.addedSize as Added[];
const addedBy = (app: string) => `${(ADDED.find((entry) => entry.app === app)?.gzipBytes ?? 0).toLocaleString('en-US')} B`;
export const ADDED_GZIP = {
  rocket: ADDED.find((entry) => entry.app === 'rocket-keyed')?.gzipBytes ?? 0,
  zustand: ADDED.find((entry) => entry.app === 'zustand')?.gzipBytes ?? 0,
};

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (count: number) => NUMBER_WORDS[count] ?? String(count);

/** How many rows of a kind the report calls "ahead" against Zustand: `all nine`, `four of five`. */
function aheadOf(kind: BenchRow['kind']): string {
  const rows = ROWS.filter((row) => row.kind === kind);
  const ahead = rows.filter((row) => row.verdict === 'ahead').length;
  return ahead === rows.length ? `all ${inWords(rows.length)}` : `${inWords(ahead)} of ${inWords(rows.length)}`;
}

const zustandLine = LINE_SUMMARIES.find((line) => line.id === 'zustand');

/** The figures the article's sentences read (`<Fact name="zustand.create10kRocket" />`). */
export const FACTS: Record<string, string> = {
  create10kRocket: withUnit(rowOf('07_create10k').rocket, 'ms'),
  create10kZustand: withUnit(rowOf('07_create10k').zustand, 'ms'),
  swapRatio: rocketOver('05_swap1k').toFixed(3),
  partialOver: zustandOver('03_update10th1k'),
  selectOver: zustandOver('04_select1k'),
  clearOver: zustandOver('09_clear1k'),
  runMemoryRocket: withUnit(rowOf('22_run-memory').rocket, 'MB'),
  runMemoryZustand: withUnit(rowOf('22_run-memory').zustand, 'MB'),
  readyMemoryRatio: `${rocketOver('21_ready-memory').toFixed(2)}x`,
  addedZustand: addedBy('zustand'),
  addedRocket: addedBy('rocket-keyed'),
  zustandRange: zustandLine?.range ?? '',
  speedAhead: aheadOf('duration'),
  memoryAhead: aheadOf('memory'),
  react: CAPTURE.capturedWith.libraries.react,
  zustand: CAPTURE.capturedWith.libraries.zustand,
};
