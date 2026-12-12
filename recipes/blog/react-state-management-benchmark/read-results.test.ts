import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Benchmarking React State Management" says of the stored run holds: the reader prints
 * what the capture says it printed, the verdicts the text names are the report's, and the rule's
 * excerpt the article shows is the code in benchmarks/generate-report.mjs, line for line.
 */
type Verdict = 'ahead' | 'ahead (within noise)' | 'tied' | 'behind (within noise)' | 'behind';

interface Metric {
  id: string;
  kind: string;
  rocket: { mean: number };
  libraries: Record<string, { stat: { mean: number }; result: { verdict: Verdict } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/react-state-management-benchmark/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, { screen: string[] }> };
const comparison = JSON.parse(readHere('../../../benchmarks/comparison.json')) as {
  metrics: Metric[];
  libraries: Array<{ id: string; label: string }>;
};
const metricOf = (id: string) => comparison.metrics.find((metric) => metric.id === id) as Metric;
const verdictsOf = (id: string) =>
  Object.fromEntries(
    comparison.libraries.map((library) => [
      library.label,
      metricOf(id).libraries[library.id].result.verdict,
    ]),
  );

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('is what the reader prints from the stored files today', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    await import('./read-results.mjs');
    expect(printed).toEqual(capture.runs['stored-results'].screen);
  });
});

describe('the stored run, as the article reads it', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has the lowest mean on every speed row, ahead or tied, the ties on swap rows alone', () => {
    for (const metric of comparison.metrics.filter((candidate) => candidate.kind === 'duration')) {
      for (const entry of Object.values(metric.libraries)) {
        expect(metric.rocket.mean, metric.id).toBeLessThan(entry.stat.mean);
        expect(['ahead', 'tied'], metric.id).toContain(entry.result.verdict);
        if (metric.id !== '05_swap1k') expect(entry.result.verdict, metric.id).toBe('ahead');
      }
    }
    const swap = verdictsOf('05_swap1k');
    expect(Object.keys(swap).filter((label) => swap[label] === 'tied')).toEqual([
      'Jotai',
      'Redux',
      'Recoil',
    ]);
  });

  it('is behind on bytes as the text says: heavier than six, lighter than MobX, level with Redux Toolkit', () => {
    const bytes = verdictsOf('34_startup-totalbytes');
    expect(Object.keys(bytes).filter((label) => bytes[label] === 'behind')).toEqual([
      'Legend-State',
      'Zustand',
      'Jotai',
      'Valtio',
      'Redux',
      'Recoil',
    ]);
    expect(bytes.MobX).toBe('ahead');
    expect(bytes['Redux Toolkit']).toBe('tied');
  });

  it('ties Legend-State and Jotai on ready memory, and is behind Zustand there', () => {
    const ready = verdictsOf('21_ready-memory');
    expect([ready['Legend-State'], ready.Jotai, ready.Zustand]).toEqual(['tied', 'tied', 'behind']);
  });

  it('holds the trade-off the takeaway states: more gzip and a later first paint than most', () => {
    const comparisonWithSizes = comparison as unknown as {
      addedSize: Array<{ app: string; gzipBytes: number }>;
    };
    const ours = comparisonWithSizes.addedSize.find((entry) => entry.app === 'rocket-keyed');
    const others = comparisonWithSizes.addedSize.filter((entry) => entry.app !== 'rocket-keyed');
    const smaller = others.filter((entry) => entry.gzipBytes < (ours?.gzipBytes ?? 0));
    expect(smaller.length * 2).toBeGreaterThan(others.length);
    const firstPaint = Object.values(verdictsOf('43_first-paint'));
    expect(firstPaint.filter((verdict) => verdict.startsWith('behind')).length * 2).toBeGreaterThan(
      firstPaint.length,
    );
  });

  it('leads every speed row and most memory rows, by the headline rule', () => {
    const led = (kind: string) =>
      comparison.metrics
        .filter((metric) => metric.kind === kind)
        .map((metric) =>
          Object.values(metric.libraries).every((entry) => metric.rocket.mean <= entry.stat.mean),
        );
    expect(led('duration').every(Boolean)).toBe(true);
    const memory = led('memory');
    expect(memory.filter(Boolean).length * 2).toBeGreaterThan(memory.length);
  });

  it('shows the rule as generate-report.mjs writes it', () => {
    const article = readHere('../../../docs/blog/react-state-management-benchmark.md');
    const excerpt =
      /```js\n\/\/ benchmarks\/generate-report\.mjs \(excerpt\)\n([\s\S]*?)```/.exec(
        article,
      )?.[1] ?? '';
    const source = readHere('../../../benchmarks/generate-report.mjs')
      .split('\n')
      .map((line) => line.trim());
    const lines = excerpt.split('\n').filter((line) => line.trim() !== '');
    expect(lines.length).toBeGreaterThan(5);
    for (const line of lines) expect(source, line).toContain(line.trim());
  });
});
