import comparison from '@benchmarks/comparison.json';

/**
 * The benchmark headline's rule, read from the file the benchmark report writes: a test is one
 * Rocket State leads when its mean is the lowest, or level with the lowest, of every library
 * measured. The headline (`BenchHeadline.vue`) and a figure in an article's sentence
 * (`blog/facts.ts`) count with this one rule, so the two can never disagree.
 */
interface Stat {
  mean: number;
  count?: number;
}

interface Metric {
  id: string;
  kind: string;
  rocket?: Stat;
  libraries: Record<string, { stat?: Stat }>;
}

export const BENCH_METRICS = comparison.metrics as unknown as Metric[];
export const BENCH_LIBRARY_IDS = (comparison.libraries as Array<{ id: string }>).map((library) => library.id);

/** How many tests of a kind (`duration`, `memory`) Rocket State leads, of how many. */
export function countLed(kind: string): { led: number; total: number } {
  const ofKind = BENCH_METRICS.filter((metric) => metric.kind === kind && metric.rocket !== undefined);
  const led = ofKind.filter((metric) =>
    BENCH_LIBRARY_IDS.every((id) => {
      const stat = metric.libraries[id]?.stat;
      return stat === undefined || (metric.rocket as Stat).mean <= stat.mean;
    }),
  );
  return { led: led.length, total: ofKind.length };
}

/** How Rocket State stands against the best of the others on one test: their figure over ours. */
export function againstTheNextBest(metricId: string): number | undefined {
  const metric = BENCH_METRICS.find((other) => other.id === metricId);
  const ours = metric?.rocket?.mean;
  if (metric === undefined || ours === undefined) {
    return undefined;
  }
  const others = BENCH_LIBRARY_IDS.flatMap((id) => {
    const mean = metric.libraries[id]?.stat?.mean;
    return mean === undefined ? [] : [mean];
  });
  return others.length === 0 ? undefined : Math.min(...others) / ours;
}

/** How many measured runs are behind every speed bar. */
export function samplesPerTest(): number | undefined {
  return BENCH_METRICS.find((metric) => metric.kind === 'duration')?.rocket?.count;
}
