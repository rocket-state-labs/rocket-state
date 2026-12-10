/**
 * Benchmark tables for doc pages, in the shape the home page's race chart draws
 * (`landing/bench/BenchRace.vue`). The home page shows only the tests Rocket
 * State leads; a doc page shows any test, so here Rocket State takes whatever
 * place its figure gives it, and each library says how it stands against it.
 * Every figure is read from the file the benchmark report writes.
 */
import comparison from '@benchmarks/comparison.json';
import { LOGOS } from '../landing/bench/benchTables';
import type { BenchTable, Contender } from '../landing/bench/benchTables';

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

interface AddedSize {
  label: string;
  app: string;
  gzipBytes: number;
}

/** Sorted, with Rocket State in its place, and the word for first place only when it has it. */
function finishTable(
  table: Omit<BenchTable, 'contenders' | 'longest' | 'bestWord' | 'hasTie'>,
  contenders: Contender[],
  bestWord: string,
): BenchTable {
  // On equal figures Rocket State is listed first: it is the row the reader is looking for
  contenders.sort(
    (one, other) => one.value - other.value || Number(other.isRocket) - Number(one.isRocket),
  );
  return {
    ...table,
    contenders,
    longest: Math.max(...contenders.map((contender) => contender.value)),
    bestWord: contenders[0]?.isRocket ? bestWord : '',
    hasTie: contenders.some((contender) => contender.isTied),
  };
}

/** One test of the benchmark, every library on it. */
export function buildRaceTable(metricId: string, title: string): BenchTable | undefined {
  const metric = (comparison.metrics as unknown as Metric[]).find((other) => other.id === metricId);
  if (metric === undefined) {
    return undefined;
  }
  const ours = metric.rocket.mean;
  const contenders: Contender[] = comparison.libraries.flatMap((library) => {
    const measured = metric.libraries[library.id];
    if (measured === undefined) {
      return [];
    }
    const value = measured.stat.mean;
    return [
      {
        id: library.id,
        name: library.label,
        logo: LOGOS[library.id],
        isRocket: false,
        value,
        extra: value / ours - 1,
        isTied: measured.result.verdict === 'tied',
      },
    ];
  });
  contenders.push({
    id: comparison.rocket.id,
    name: comparison.rocket.label,
    isRocket: true,
    value: ours,
    extra: 0,
    isTied: false,
  });
  const isMemory = metric.kind === 'memory';
  const bestWord = isMemory || metric.kind === 'size' ? 'lightest' : 'fastest';
  return finishTable(
    { id: metric.id, title, unit: metric.unit, cpuSlowdown: metric.cpuThrottling },
    contenders,
    bestWord,
  );
}

const LOGO_OF_APP: Record<string, string | undefined> = {
  zustand: LOGOS.zustand,
  'redux-hooks': LOGOS.redux,
  valtio: LOGOS.valtio,
  jotai: LOGOS.jotai,
  'legend-keyed': LOGOS.legend,
  'legend-v3-keyed': LOGOS.legend,
  'redux-toolkit': LOGOS.reduxToolkit,
  mobx: LOGOS.mobx,
  recoil: LOGOS.recoil,
};

/** What each library adds to the same app, in gzip kilobytes. */
export function buildAddedSizeTable(title: string): BenchTable {
  const added = ((comparison as { addedSize?: AddedSize[] }).addedSize ?? []) as AddedSize[];
  const ours = added.find((entry) => entry.app === 'rocket-keyed')?.gzipBytes ?? 1;
  const contenders: Contender[] = added.map((entry) => ({
    id: entry.app,
    name: entry.label,
    logo: LOGO_OF_APP[entry.app],
    isRocket: entry.app === 'rocket-keyed',
    value: entry.gzipBytes / 1024,
    extra: entry.gzipBytes / ours - 1,
    // Sizes are counted, not sampled: the report gives them no verdict, so no tie
    isTied: false,
  }));
  return finishTable({ id: 'added-size', title, unit: 'KB gzip', cpuSlowdown: 1 }, contenders, 'lightest');
}
