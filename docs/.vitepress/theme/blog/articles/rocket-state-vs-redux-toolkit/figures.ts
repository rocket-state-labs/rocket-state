import comparison from '../../../../../../benchmarks/comparison.json' with { type: 'json' };
import { CAPTURE, COUNTS, SETTING } from './story.ts';

/**
 * The figures of "Rocket State vs. Redux Toolkit" that the repository holds: every stored
 * benchmark row of Rocket State against Redux Toolkit (`benchmarks/comparison.json`, which
 * `pnpm bench:report` writes) and what each library adds to the same app. Nothing here is typed: a
 * new benchmark report changes the sentences.
 */
interface Stat {
  mean: number;
}

interface Metric {
  id: string;
  name: string;
  unit: string;
  rocket: Stat;
  libraries: Record<string, { stat: Stat; result: { verdict: string; ratio: number } }>;
}

const METRICS = comparison.metrics as unknown as Metric[];
const againstToolkit = METRICS.map((metric) => ({ metric, ...metric.libraries.reduxToolkit.result }));
const countOf = (verdict: string) => againstToolkit.filter((row) => row.verdict === verdict).length;
const ratioOf = (id: string) => `${(againstToolkit.find((row) => row.metric.id === id)?.ratio ?? 0).toFixed(2)}x`;

/** A mean as the report prints it: three figures, `14.2`, `4.37`. */
function meanOf(value: number): string {
  if (value >= 100) return Math.round(value).toLocaleString('en-US');
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}
const partial = METRICS.find((metric) => metric.id === '03_update10th1k');

interface Added {
  app: string;
  gzipBytes: number;
}
const addedBy = (app: string) =>
  `${(((comparison.addedSize as Added[]).find((entry) => entry.app === app)?.gzipBytes ?? 0) / 1024).toFixed(2)} KB`;

/** The figures the article's sentences read (`<Fact name="rtk.ahead" />`). */
export const FACTS: Record<string, string> = {
  results: String(againstToolkit.length),
  ahead: String(countOf('ahead')),
  tied: String(countOf('tied')),
  behindNoise: String(countOf('behind (within noise)')),
  bootupRatio: ratioOf('32_startup-bt'),
  mainThreadRatio: ratioOf('33_startup-mainthreadcost'),
  partialRocket: `${meanOf(partial?.rocket.mean ?? 0)} ms`,
  partialToolkit: `${meanOf(partial?.libraries.reduxToolkit.stat.mean ?? 0)} ms`,
  addedRocket: addedBy('rocket-keyed'),
  addedToolkit: addedBy('redux-toolkit'),
  addedRedux: addedBy('redux-hooks'),
  machine: SETTING.machine ?? '',
  benchToolkit: SETTING['@reduxjs/toolkit'] ?? '',
  benchReactRedux: SETTING['react-redux'] ?? '',
  toolkit: CAPTURE.capturedWith.libraries['@reduxjs/toolkit'],
  typescript: CAPTURE.capturedWith.libraries.typescript,
  fieldReadsRedux: String(COUNTS[0]?.fieldReads ?? ''),
  fieldRendersRedux: String(COUNTS[0]?.fieldRenders ?? ''),
  countRendersRedux: String(COUNTS[0]?.countRenders ?? ''),
  fieldReadsPods: String(COUNTS[1]?.fieldReads ?? ''),
  fieldRendersPods: String(COUNTS[1]?.fieldRenders ?? ''),
  countRendersPods: String(COUNTS[1]?.countRenders ?? ''),
};
