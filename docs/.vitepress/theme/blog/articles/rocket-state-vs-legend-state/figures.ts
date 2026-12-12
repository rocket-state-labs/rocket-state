import comparison from '../../../../../../benchmarks/comparison.json' with { type: 'json' };
import sizes from '../../../../../../benchmarks/size-comparison.json' with { type: 'json' };
import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import { BENCH_MACHINE, BENCH_ROWS } from './story.ts';

/**
 * The figures of "Rocket State vs. Legend-State" that the repository holds: the stored benchmark's
 * rows for Rocket State and both lines of Legend-State (read from the benchmark's own result file
 * by the capture), where Rocket State is behind Legend-State (`benchmarks/comparison.json`), the
 * bundle sizes (`benchmarks/size-comparison.json`) and the releases the adapter was run against.
 * Nothing here is typed: a new benchmark report changes the sentences.
 */
interface Metric {
  id: string;
  name: string;
  libraries: Record<string, { result: { verdict: string; ratio: number } }>;
}

/** A mean as the report prints it: three figures for time, three decimals for memory. */
function meanOf(value: number, unit: string): string {
  if (unit === 'MB') return value.toFixed(3);
  if (value >= 100) return Math.round(value).toLocaleString('en-US');
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

/** A row's three means, as the article's table writes them: `24.3 / 27.1 / 28.1`. */
const cellOf = (id: string) => {
  const row = BENCH_ROWS.find((candidate) => candidate.id === id);
  return row === undefined ? '' : row.means.map((mean) => meanOf(mean, row.unit)).join(' / ');
};

/** The rows where Legend-State 2 has the lower mean, within noise and not, with the factor (Rocket State's mean over its mean). */
function behindRows(): string {
  const rows = (comparison.metrics as unknown as Metric[]).map((metric) => ({ name: metric.name, ...metric.libraries.legend.result }));
  const listed = (verdict: string) =>
    rows.filter((row) => row.verdict === verdict).map((row) => `${row.name} (${row.ratio.toFixed(2)}x)`);
  const inWords = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
  const parts = [];
  if (listed('behind (within noise)').length > 0) parts.push(`within noise on ${inWords(listed('behind (within noise)'))}`);
  if (listed('behind').length > 0) parts.push(`outside noise on ${inWords(listed('behind'))}`);
  return `${parts.join(', and ')} (each factor is Rocket State's mean over Legend-State 2's)`;
}

interface Bundle {
  id: string;
  bytes: Record<'rocket' | 'legendV2' | 'legendV3', { gzip: number }>;
}
const bundleOf = (id: string) => {
  const bundle = (sizes.bundles as unknown as Bundle[]).find((candidate) => candidate.id === id);
  if (bundle === undefined) return '';
  const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(2)} KB`;
  return [bundle.bytes.rocket, bundle.bytes.legendV2, bundle.bytes.legendV3].map((entry) => kilobytes(entry.gzip)).join(' / ');
};

interface Added {
  app: string;
  label: string;
  gzipBytes: number;
}
const added = (app: string) => {
  const entry = (comparison.addedSize as Added[]).find((candidate) => candidate.app === app);
  return entry === undefined ? '' : `${entry.label} ${(entry.gzipBytes / 1024).toFixed(2)} KB`;
};

const rangeOf = (id: string) => LINE_SUMMARIES.find((line) => line.id === id)?.range ?? '';

/** The figures the article's sentences read (`<Fact name="legend.run1k" />`). */
export const FACTS: Record<string, string> = {
  machine: BENCH_MACHINE,
  run1k: cellOf('01_run1k'),
  partial: cellOf('03_update10th1k'),
  select: cellOf('04_select1k'),
  remove: cellOf('06_remove-one-1k'),
  create10k: cellOf('07_create10k'),
  memory10k: cellOf('26_run-10k-memory'),
  behindRows: behindRows(),
  coreMinimal: bundleOf('core-minimal'),
  persistMinimal: bundleOf('persist-minimal'),
  reactBundled: bundleOf('react-export-all-shimBundled'),
  addedToApp: [added('rocket-keyed'), added('legend-keyed'), added('legend-v3-keyed')].join(', '),
  range2: rangeOf('legend-state-2'),
  range3: rangeOf('legend-state-3'),
};
