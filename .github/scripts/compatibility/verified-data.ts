/**
 * `compatibility/verified.json`: every release that passed its line's tests, and the day it
 * was recorded. One object per line, in the order of `lines.ts`, each mapping a version to a
 * date, oldest version first. The README's tables are generated from it, and the docs site
 * reads it.
 *
 * Only the report step and the local record command write it, through `serializeVerifiedData`,
 * so that two runs that record the same releases write the same bytes.
 */
import type { Line } from './lines.ts';
import { compareVersions, isVersion } from './versions.ts';

export const VERIFIED_DATA_PATH = 'compatibility/verified.json';

/** Line id -> version -> `YYYY-MM-DD`. */
export type VerifiedData = Record<string, Record<string, string>>;

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(text: unknown): text is string {
  if (typeof text !== 'string' || !DATE_SHAPE.test(text)) {
    return false;
  }
  // `2026-02-30` has the shape and is no day: it would not come back from toISOString.
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text);
}

/** `YYYY-MM-DD`, in UTC. */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads the file. It is in the repository, and so trusted, but a hand edit that broke it must
 * stop a run rather than be written back half read: anything unexpected throws.
 */
export function parseVerifiedData(text: string, lines: readonly Line[]): VerifiedData {
  const parsed: unknown = JSON.parse(text);
  if (!isPlainObject(parsed)) {
    throw new Error(`${VERIFIED_DATA_PATH} must hold one object`);
  }
  const knownLineIds = new Set(lines.map((line) => line.id as string));
  const data: VerifiedData = {};
  for (const [lineId, versions] of Object.entries(parsed)) {
    if (!knownLineIds.has(lineId) || !isPlainObject(versions)) {
      throw new Error(`${VERIFIED_DATA_PATH}: ${JSON.stringify(lineId)} is not a line`);
    }
    data[lineId] = {};
    for (const [version, date] of Object.entries(versions)) {
      if (!isVersion(version) || !isDate(date)) {
        throw new Error(`${VERIFIED_DATA_PATH}: ${lineId} ${JSON.stringify(version)} is malformed`);
      }
      data[lineId][version] = date;
    }
  }
  return data;
}

/** Every line, in the configuration's order, versions oldest first; a new line is `{}`. */
export function serializeVerifiedData(data: VerifiedData, lines: readonly Line[]): string {
  const ordered: VerifiedData = {};
  for (const line of lines) {
    const versions = data[line.id] ?? {};
    ordered[line.id] = {};
    for (const version of Object.keys(versions).sort(compareVersions)) {
      ordered[line.id][version] = versions[version];
    }
  }
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

export function verifiedVersionsOf(data: VerifiedData, lineId: string): Set<string> {
  return new Set(Object.keys(data[lineId] ?? {}));
}

export interface VerifiedRelease {
  lineId: string;
  version: string;
  /** The day to record it on, when it is not `date`: a valid day, or ignored. */
  date?: string;
}

/**
 * A copy with the releases added on `date` (or each on its own day); a release recorded before
 * keeps its first date.
 */
export function addVerifiedReleases(
  data: VerifiedData,
  releases: readonly VerifiedRelease[],
  date: string,
): VerifiedData {
  if (!isDate(date)) {
    throw new Error(`Not a date: ${JSON.stringify(date)}`);
  }
  const updated: VerifiedData = {};
  for (const [lineId, versions] of Object.entries(data)) {
    updated[lineId] = { ...versions };
  }
  for (const release of releases) {
    updated[release.lineId] ??= {};
    updated[release.lineId][release.version] ??= isDate(release.date) ? release.date : date;
  }
  return updated;
}
