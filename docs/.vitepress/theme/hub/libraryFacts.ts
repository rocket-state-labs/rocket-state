/**
 * The figures a library's pages state, read from the files the project's own checks keep,
 * never typed: how many of the library's releases passed the adapter's tests (the record the
 * daily checks write, `compatibility/verified.json`, through `compatibilityData.ts`), and the
 * most an entry point may weigh (the limit `pnpm size` holds it to, `.size-limit.json`).
 */
import sizeLimits from '../../../../.size-limit.json';
import { LINE_SUMMARIES, type LineSummary } from '../components/compatibilityData';

/** The lines of the compatibility record that `ids` names (`redux,redux-toolkit`), in that order. */
export function linesOf(ids: string): LineSummary[] {
  return ids
    .split(',')
    .map((id) => id.trim())
    .map((id) => {
      const line = LINE_SUMMARIES.find((candidate) => candidate.id === id);
      if (line === undefined) {
        throw new Error(`No compatibility line is called "${id}"`);
      }
      return line;
    });
}

/** How many releases of those lines passed, all together. */
export function countReleases(lines: readonly LineSummary[]): number {
  return lines.reduce((sum, line) => sum + line.count, 0);
}

interface SizeLimitRow {
  name: string;
  limit: string;
}

/**
 * The gzip limit of the row of `.size-limit.json` for an entry point, as the file writes it
 * (`1.5 kB`): the row whose name ends with the entry in brackets. An entry no row names is a
 * mistake of the page's: it throws.
 */
export function sizeLimitOf(entry: string): string {
  const row = (sizeLimits as SizeLimitRow[]).find((candidate) => candidate.name.includes(`(${entry})`));
  if (row === undefined) {
    throw new Error(`No size limit is set for "${entry}"`);
  }
  return row.limit;
}
