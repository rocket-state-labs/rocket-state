import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LINES } from '../../../.github/scripts/compatibility/lines.ts';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How We Test Rocket State Against Over 1,100 State Library Releases" says holds: the
 * reader prints what the capture says it printed, the releases the article's table leaves out are
 * the engine's own exclusions, the replay's pinned rows are the pinned releases, and the planner
 * recorded beside the article counted as many releases in series as the record holds.
 */
const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/how-we-test-every-state-library-release/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, { screen: string[] }> };
const printed = capture.runs.engine.screen.map(
  (line) => JSON.parse(line) as Record<string, unknown>,
);
const printedWith = <Value>(key: string) => printed.find((line) => key in line)?.[key] as Value;

describe('the capture the article reads', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('is what the reader prints from the engine and the record today', async () => {
    const lines: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => lines.push(line));
    await import('./read-engine.mjs');
    expect(lines).toEqual(capture.runs.engine.screen);
  });
});

describe('the engine, as the article describes it', () => {
  it('leaves out the releases the article lists, and no others', () => {
    const excluded = LINES.flatMap((line) =>
      Object.keys(line.excluded).map((version) => `${line.id} ${version}`),
    );
    expect(excluded.sort()).toEqual(
      [
        'tanstack-query 4.39.0',
        'tanstack-query 5.94.4',
        'valtio 1.1.1',
        'valtio 1.1.2',
        'valtio 1.1.3',
        'valtio 1.2.0',
        'xstate-store 3.17.4',
        'zustand 1.0.5',
      ].sort(),
    );
  });

  it('pins the replay rows the article marks as pinned', () => {
    const zustand = LINES.find((line) => line.id === 'zustand');
    const sweep = printedWith<Array<{ version: string; isPinned: boolean }>>('sweep');
    for (const row of sweep)
      expect(row.isPinned, row.version).toBe(zustand?.pinned.includes(row.version));
  });

  it('counts as many releases in series on the registry as the record holds', () => {
    const lines = printedWith<Array<{ verified: number }>>('lines');
    const recorded = lines.reduce((sum, line) => sum + line.verified, 0);
    expect(printedWith<{ inSeries: number; nothingNew: boolean }>('plan')).toEqual({
      inSeries: recorded,
      nothingNew: true,
    });
  });

  it('ran the same tests on every replayed release from 3.4.0, each passing with exit 0', () => {
    const sweep = printedWith<Array<{ version: string; tests: number; exit: number }>>('sweep');
    const faithful = sweep.slice(sweep.findIndex((row) => row.version === '3.4.0'));
    expect(new Set(faithful.map((row) => row.tests)).size).toBe(1);
    for (const row of faithful) expect(row.exit, row.version).toBe(0);
  });
});
