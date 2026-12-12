import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "What 1,000+ State Management Library Releases Taught Us" says holds: the reader prints
 * what the capture says it printed, no release left out is in the record and the release after
 * each of the first three groups is, the version orders the article shows are the engine's, and
 * the run's selected lines say nothing new was tested and no pull request was opened.
 */
const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/what-testing-every-release-taught-us/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, { screen: string[] }> };
const printed = capture.runs.record.screen.map(
  (line) => JSON.parse(line) as Record<string, unknown>,
);
const printedWith = <Value>(key: string) => printed.find((line) => key in line)?.[key] as Value;
const verified = JSON.parse(readHere('../../../compatibility/verified.json')) as Record<
  string,
  Record<string, string>
>;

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
    await import('./read-record.mjs');
    expect(lines).toEqual(capture.runs.record.screen);
  });
});

describe('the record, as the article reads it', () => {
  it('holds none of the releases left out, and the next release of each', () => {
    const leftOut =
      printedWith<Array<{ line: string; version: string; nextRecorded: string }>>('excluded');
    expect(leftOut).toHaveLength(8);
    for (const entry of leftOut) {
      expect(verified[entry.line][entry.version], entry.version).toBeUndefined();
      expect(verified[entry.line][entry.nextRecorded], entry.nextRecorded).toBeDefined();
    }
  });

  it('sorts beta.9 before beta.48, and the plain sort does not', () => {
    const engine = printedWith<string[]>('engineSort');
    const plain = printedWith<string[]>('plainSort');
    expect(engine.indexOf('3.0.0-beta.9')).toBeLessThan(engine.indexOf('3.0.0-beta.48'));
    expect(plain.indexOf('3.0.0-beta.9')).toBeGreaterThan(plain.indexOf('3.0.0-beta.48'));
  });

  it('quotes a quiet day: nothing new, nothing recorded, no pull request', () => {
    const lines = printedWith<Array<{ text: string }>>('selected').map((line) => line.text);
    expect(lines).toContain('React: (nothing new)');
    expect(lines).toContain('0 recorded as verified, 0 failed, 0 ignored.');
    expect(lines.at(-1)).toBe('Nothing passed that was not verified already: no pull request.');
  });

  it('gives the test job a read-only token, and the record job the write permissions', () => {
    const permissions = printedWith<Record<string, string[]>>('permissions');
    expect(permissions['test job'].every((line) => line.endsWith('read'))).toBe(true);
    expect(permissions['record job']).toContain('Issues: write');
  });
});
