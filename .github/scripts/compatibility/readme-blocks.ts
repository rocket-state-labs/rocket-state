/**
 * The two tables in README.md that are generated from `compatibility/verified.json`: React's,
 * one row per major, and the adapters', one row per library. Each lives between two markers,
 * and only what is between them is ever rewritten.
 */
import type { Line } from './lines.ts';
import type { VerifiedData } from './verified-data.ts';
import { compareVersions } from './versions.ts';

export const README_PATH = 'README.md';

export interface ReadmeBlock {
  start: string;
  end: string;
}

export const REACT_BLOCK: ReadmeBlock = {
  start: '<!-- REACT_COMPAT_START -->',
  end: '<!-- REACT_COMPAT_END -->',
};

export const ADAPTERS_BLOCK: ReadmeBlock = {
  start: '<!-- ADAPTER_COMPAT_START -->',
  end: '<!-- ADAPTER_COMPAT_END -->',
};

function versionsOldestFirst(versions: Readonly<Record<string, string>>): string[] {
  return Object.keys(versions).sort(compareVersions);
}

/** The cells that sum up a set of releases: its range, its count, the newest and its day. */
function releaseCells(versions: Readonly<Record<string, string>>): string {
  const ordered = versionsOldestFirst(versions);
  const oldest = ordered[0];
  const newest = ordered[ordered.length - 1];
  const range = oldest === newest ? `\`${newest}\`` : `\`${oldest}\` to \`${newest}\``;
  return `${range} | ${ordered.length} | \`${newest}\` | ${versions[newest]}`;
}

/**
 * React's table, one row per major. (It was one row per release while only a handful were
 * tested: with every release tested that is a row more for each, and the site lists them.)
 */
export function buildReactTable(versions: Readonly<Record<string, string>>): string {
  const releasesByMajor = new Map<string, Record<string, string>>();
  for (const version of versionsOldestFirst(versions)) {
    const major = version.split('.')[0];
    const releases = releasesByMajor.get(major) ?? {};
    releases[version] = versions[version];
    releasesByMajor.set(major, releases);
  }
  const rows = [...releasesByMajor].map(
    ([major, releases]) => `| React ${major} | ${releaseCells(releases)} |\n`,
  );
  return (
    '\n\n| React | Verified releases | Releases | Newest verified | Verified Date |\n' +
    '| :--- | :--- | ---: | :--- | :--- |\n' +
    rows.join('')
  );
}

function adapterRow(line: Line, versions: Readonly<Record<string, string>>): string {
  const packages = [...new Set(line.installs.map((install) => install.packageName))];
  const packageText = packages.map((packageName) => `\`${packageName}\``).join(', ');
  return `| ${line.label} | ${packageText} | ${releaseCells(versions)} |\n`;
}

/** The adapters' table: one row per library with at least one verified release. */
export function buildAdaptersTable(data: VerifiedData, lines: readonly Line[]): string {
  const rows = lines
    .filter((line) => line.watchdog === 'adapters')
    .filter((line) => Object.keys(data[line.id] ?? {}).length > 0)
    .map((line) => adapterRow(line, data[line.id]));
  if (rows.length === 0) {
    return "\n\nEach library's releases are listed here as they pass the adapter's tests.\n";
  }
  return (
    '\n\n| Library | Package | Verified releases | Releases | Newest verified | Verified Date |\n' +
    '| :--- | :--- | :--- | ---: | :--- | :--- |\n' +
    rows.join('')
  );
}

function countOccurrences(text: string, marker: string): number {
  return text.split(marker).length - 1;
}

/**
 * Replaces what is between a block's markers. Each marker must be there exactly once, the start
 * before the end: a README without them, or with a second copy of one (which would leave a stale
 * table, or rewrite the wrong one), is an error, not a skip.
 */
export function replaceBlock(readme: string, block: ReadmeBlock, content: string): string {
  for (const marker of [block.start, block.end]) {
    const count = countOccurrences(readme, marker);
    if (count === 0) {
      throw new Error(`README.md is missing ${block.start} ... ${block.end}`);
    }
    if (count > 1) {
      throw new Error(`README.md has ${marker} ${count} times; it must be there once`);
    }
  }
  const startIndex = readme.indexOf(block.start);
  const endIndex = readme.indexOf(block.end);
  if (endIndex < startIndex + block.start.length) {
    throw new Error(`README.md has ${block.end} before ${block.start}`);
  }
  const contentStart = startIndex + block.start.length;
  return readme.slice(0, contentStart) + content + readme.slice(endIndex);
}

/** README.md with both tables generated from the data. Running it twice changes nothing. */
export function renderReadme(readme: string, data: VerifiedData, lines: readonly Line[]): string {
  const withReact = replaceBlock(readme, REACT_BLOCK, buildReactTable(data.react ?? {}));
  return replaceBlock(withReact, ADAPTERS_BLOCK, buildAdaptersTable(data, lines));
}
