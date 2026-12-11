/**
 * Which releases of each library have been verified, for `<VerifiedReleases>`. Everything
 * here is read from the files the daily compatibility checks themselves use: the record they
 * write (`compatibility/verified.json`) and the lines they follow, with each line's minimum,
 * exclusions and the releases run on every pull request (`.github/scripts/compatibility/`).
 *
 * A line's range, count and newest release mean what they mean in the README's table
 * (`adapterRow` in `readme-blocks.ts`): oldest and newest in semantic versioning's order,
 * the count of releases recorded, and the day the newest was recorded.
 */
import verifiedData from '../../../../compatibility/verified.json';
import { LINES, packagesOf, type Line } from '../../../../.github/scripts/compatibility/lines.ts';
import { compareVersions, parseVersion } from '../../../../.github/scripts/compatibility/versions.ts';

export interface VerifiedRelease {
  version: string;
  /** The day it passed, `YYYY-MM-DD`. */
  date: string;
  /** It is also run on every pull request. */
  isPinned: boolean;
  isNewest: boolean;
  /** Its place in the line, oldest first: 0 to 1. */
  position: number;
}

/** The releases of one major series (of one minor below 1.0.0, of one tag of pre-releases). */
export interface ReleaseSeries {
  label: string;
  releases: VerifiedRelease[];
}

export interface Exclusion {
  versions: string[];
  reason: string;
}

export interface LineSummary {
  id: string;
  name: string;
  label: string;
  /** The key `<LibraryLogo>` draws. */
  logo: string;
  packages: string[];
  minimum: string;
  /** How many releases passed. */
  count: number;
  /** `1.0.3 to 2.16.0`, or the one version when there is one; null for an empty line. */
  range: string | null;
  newest: VerifiedRelease | null;
  series: ReleaseSeries[];
  /** The releases run on every pull request, as the configuration lists them. */
  pinned: readonly string[];
  exclusions: Exclusion[];
}

/** The line's library, as `<LibraryLogo>` names its logo. */
const LOGO_OF_LINE: Record<string, string> = {
  react: 'react',
  redux: 'redux',
  'redux-toolkit': 'reduxToolkit',
  zustand: 'zustand',
  mobx: 'mobx',
  valtio: 'valtio',
  jotai: 'jotai',
  recoil: 'recoil',
  'legend-state-2': 'legend',
  'legend-state-3': 'legend',
  xstate: 'xstate',
  'xstate-store': 'xstate',
  'tanstack-query': 'tanstackQuery',
};

const verified = verifiedData as Record<string, Record<string, string>>;

/** `4.x`; below 1.0.0, where every minor may break, `0.7.x`; a pre-release, `3.0.0-beta`. */
function seriesLabelOf(version: string): string {
  const parsed = parseVersion(version);
  if (parsed === null) {
    return version;
  }
  const [major, minor, patch] = parsed.release;
  if (parsed.preRelease.length > 0) {
    return `${major}.${minor}.${patch}-${parsed.preRelease[0]}`;
  }
  return major === '0' ? `0.${minor}.x` : `${major}.x`;
}

function groupBySeries(releases: VerifiedRelease[]): ReleaseSeries[] {
  const series: ReleaseSeries[] = [];
  for (const release of releases) {
    const label = seriesLabelOf(release.version);
    const current = series[series.length - 1];
    if (current !== undefined && current.label === label) {
      current.releases.push(release);
    } else {
      series.push({ label, releases: [release] });
    }
  }
  return series;
}

/** Releases left out for one reason are told together, oldest first. */
function groupExclusions(excluded: Readonly<Record<string, string>>): Exclusion[] {
  const byReason = new Map<string, string[]>();
  for (const version of Object.keys(excluded).sort(compareVersions)) {
    const reason = excluded[version];
    byReason.set(reason, [...(byReason.get(reason) ?? []), version]);
  }
  return [...byReason].map(([reason, versions]) => ({ versions, reason }));
}

function summarize(line: Line): LineSummary {
  const dates = verified[line.id] ?? {};
  const ordered = Object.keys(dates).sort(compareVersions);
  const oldest = ordered[0];
  const newestVersion = ordered[ordered.length - 1];
  const pinned = new Set(line.pinned);
  const releases = ordered.map((version, index) => ({
    version,
    date: dates[version],
    isPinned: pinned.has(version),
    isNewest: version === newestVersion,
    position: ordered.length > 1 ? index / (ordered.length - 1) : 1,
  }));
  let range: string | null = null;
  if (ordered.length > 0) {
    range = oldest === newestVersion ? newestVersion : `${oldest} to ${newestVersion}`;
  }
  return {
    id: line.id,
    name: line.name,
    label: line.label,
    logo: LOGO_OF_LINE[line.id] ?? '',
    packages: packagesOf(line),
    minimum: line.minimum,
    count: ordered.length,
    range,
    newest: releases[releases.length - 1] ?? null,
    series: groupBySeries(releases),
    pinned: line.pinned,
    exclusions: groupExclusions(line.excluded),
  };
}

/** Every line, in the configuration's order (React first, then the adapters'). */
export const LINE_SUMMARIES: LineSummary[] = LINES.map(summarize);

/** The lines of the adapters' daily check. */
export const ADAPTER_LINE_IDS: string[] = LINES.filter((line) => line.watchdog === 'adapters').map(
  (line) => line.id,
);

/** `1.1.1, 1.1.2 and 1.2.0`. */
export function listInWords(items: readonly string[]): string {
  if (items.length <= 1) {
    return items.join('');
  }
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
