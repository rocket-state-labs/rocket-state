/**
 * The three figures of the turn to the engine, each read from the repository when the site
 * is built: the benchmark rows Rocket State leads (the report's own verdicts, by the rule of
 * the benchmark section, `bench/benchTables.ts`), the size the core is held to (the size gate,
 * through `era/eraData.ts`), and the Reacts it runs on (the daily checks' record, through
 * `components/compatibilityData.ts`).
 */
import comparison from '@benchmarks/comparison.json';
import { LINE_SUMMARIES } from '../../components/compatibilityData';
import { CORE_SIZE_LIMIT } from '../era/eraData';

interface Metric {
  libraries: Record<string, { result: { verdict: string } }>;
}

/** Ahead of every library measured, or level with it (1% apart or less, as the report calls it). */
const LEADING_VERDICTS = new Set(['ahead', 'tied']);

export const MEASURED_LIBRARY_COUNT = comparison.libraries.length;

export const LEADING_ROW_COUNT = (comparison.metrics as unknown as Metric[]).filter((metric) =>
  Object.values(metric.libraries).every((library) => LEADING_VERDICTS.has(library.result.verdict)),
).length;

export { CORE_SIZE_LIMIT };

const reactReleases = LINE_SUMMARIES.find((line) => line.id === 'react')?.series.flatMap(
  (series) => series.releases,
);

/** "16.8 to 19": the oldest React by its minor version, the newest by its major. */
export const REACT_RANGE = (() => {
  const oldest = reactReleases?.[0]?.version;
  const newest = reactReleases?.[reactReleases.length - 1]?.version;
  if (oldest === undefined || newest === undefined) {
    return '';
  }
  const [oldestMajor, oldestMinor] = oldest.split('.');
  return `${oldestMajor}.${oldestMinor} to ${newest.split('.')[0]}`;
})();
