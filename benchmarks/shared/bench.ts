/**
 * Shared settings and helpers for the Vitest 5 micro-benchmarks.
 *
 * Every benchmark registers the three libraries under the same three names, so the
 * report generator can line them up: `rocket-state`, `legend-state` (2.x) and
 * `legend-state-v3`. The order of registration is rotated by `rotate()` per test, so no
 * library always runs first (on a cold JIT) or last.
 */
import type { Bench, BenchFn, BenchFnOptions, BenchRegistration, BenchRunOptions } from 'vitest';

export const LIBRARY_NAMES = ['rocket-state', 'legend-state', 'legend-state-v3'] as const;
export type LibraryName = (typeof LIBRARY_NAMES)[number];

/**
 * Run options for cheap, CPU-bound cases. `time` is the measuring budget per library in
 * ms; `iterations` the minimum number of samples.
 */
export const FAST_RUN = { time: 400, iterations: 16, warmupTime: 150, warmupIterations: 8 };

/** Run options for expensive cases (each call takes several milliseconds). */
export const SLOW_RUN = { time: 600, iterations: 10, warmupTime: 200, warmupIterations: 4 };

/**
 * Run options for cases where one library needs 100+ ms per call: fewer minimum
 * samples (the same for every library) keep the suite's wall-clock time in check.
 */
export const HEAVY_CALL_RUN = { time: 300, iterations: 6, warmupTime: 100, warmupIterations: 2 };

/**
 * Run options for cases whose untimed `beforeEach` (re-mounting or restoring a list)
 * costs much more than the measured action. tinybench keeps sampling until the
 * measured time reaches `time`, so a long budget would mostly be spent in hooks.
 */
export const HOOK_HEAVY_RUN = { time: 120, iterations: 30, warmupTime: 40, warmupIterations: 5 };

/**
 * Keeps results alive so the JIT cannot eliminate the measured work as dead code.
 * The value is written to a module-level variable that is read in `consumed()`.
 */
let sinkValue: unknown = undefined;
let sinkCount = 0;

export function consume(value: unknown): void {
  sinkValue = value;
  sinkCount += 1;
}

/** Exposed so the sink is observable from outside this module (and cannot be removed). */
export function consumed(): { value: unknown; count: number } {
  return { value: sinkValue, count: sinkCount };
}

/**
 * Rotates a list of registrations by `seed`, so the starting library differs between
 * tests in a file while staying deterministic between runs.
 */
export function rotate<Item>(items: Item[], seed: number): Item[] {
  const offset = seed % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

export interface LibraryCase {
  name: string;
  fn: BenchFn;
  /** tinybench hooks; they run outside the measured window */
  options?: BenchFnOptions;
}

/**
 * Registers every case with `bench()` (in rotated order) and runs them with
 * `bench.compare()`, which reports one comparison table per test.
 */
export async function compareLibraries(
  bench: Bench,
  cases: LibraryCase[],
  runOptions: BenchRunOptions,
  seed: number,
): Promise<void> {
  const registrations: BenchRegistration<string>[] = rotate(cases, seed).map((libraryCase) =>
    libraryCase.options === undefined
      ? bench(libraryCase.name, libraryCase.fn)
      : bench(libraryCase.name, libraryCase.options, libraryCase.fn),
  );
  await bench.compare(...registrations, runOptions);
}

/** Throws (failing the test) when a library did not do the work the benchmark measures. */
export function assertEqual(actual: unknown, expected: unknown, description: string): void {
  if (!Object.is(actual, expected)) {
    throw new Error(`${description}: expected ${String(expected)}, got ${String(actual)}`);
  }
}
