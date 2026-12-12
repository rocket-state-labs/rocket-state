import capture from './captured/capture.json' with { type: 'json' };
import { type Capture } from '../capture.ts';

/**
 * The story of "What 1,000+ State Management Library Releases Taught Us About Building Developer
 * Tools", as its capture tells it: what `read-record.mjs` printed from the compatibility engine's
 * files, its record and its notes (the releases left out and the release recorded next, the
 * record around two gaps, the pins and caps, where a cancelled fetch changed, the two orders of
 * versions) and from the log of one scheduled run kept beside the article.
 */
export const CAPTURE = capture as unknown as Capture;

export interface LeftOut {
  line: string;
  name: string;
  version: string;
  reason: string;
  nextRecorded: string | null;
}

export interface GapCell {
  version: string;
  isRecorded: boolean;
}

export interface LogLine {
  job: 'test job' | 'record job';
  text: string;
}

interface Printed {
  excluded?: LeftOut[];
  adapterReleases?: number;
  gaps?: Record<string, GapCell[]>;
  pinned?: number;
  limits?: { reactCap: number; adapterCap: number; stopAfterMinutes: number; failureIssues: number };
  cancelled?: { putBack: string; lastError: string; insideCall: string };
  siteTests?: string;
  plainSort?: string[];
  engineSort?: string[];
  runId?: string;
  selected?: LogLine[];
  permissions?: Record<'test job' | 'record job', string[]>;
}

const PRINTED: Printed[] = CAPTURE.runs.record.screen.map((line) => JSON.parse(line) as Printed);
const printedWith = <Key extends keyof Printed>(key: Key): NonNullable<Printed[Key]> => {
  const found = PRINTED.find((line) => line[key] !== undefined)?.[key];
  if (found === undefined) throw new Error(`read-record.mjs printed no "${key}"`);
  return found as NonNullable<Printed[Key]>;
};

export const LEFT_OUT = printedWith('excluded');
export const ADAPTER_RELEASES = printedWith('adapterReleases');
export const GAPS = printedWith('gaps');
export const LIMITS = printedWith('limits');
export const CANCELLED = printedWith('cancelled');
export const LOG = printedWith('selected');
export const PERMISSIONS = printedWith('permissions');
export const RUN_ID = printedWith('runId');

/** The releases left out, grouped by line and by the release the record holds next. */
export const LEFT_OUT_GROUPS = LEFT_OUT.reduce<Array<{ name: string; versions: string[]; reason: string; next: string | null }>>(
  (groups, entry) => {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.name === entry.name && last.next === entry.nextRecorded) {
      last.versions.push(entry.version);
      return groups;
    }
    groups.push({ name: entry.name, versions: [entry.version], reason: entry.reason, next: entry.nextRecorded });
    return groups;
  },
  [],
);

const nextOf = (line: string, version: string) =>
  LEFT_OUT.find((entry) => entry.line === line && entry.version === version)?.nextRecorded ?? '';

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** The figures the article's sentences read (`<Fact name="lessons.excluded" />`). */
export const FACTS: Record<string, string> = {
  excluded: String(LEFT_OUT.length),
  pinned: String(printedWith('pinned')),
  reactCap: String(LIMITS.reactCap),
  adapterCap: String(LIMITS.adapterCap),
  stopAfterMinutes: String(LIMITS.stopAfterMinutes),
  failureIssues: NUMBER_WORDS[LIMITS.failureIssues] ?? String(LIMITS.failureIssues),
  siteTests: printedWith('siteTests').replace(/^\w/, (letter) => letter.toUpperCase()),
  zustandNext: nextOf('zustand', '1.0.5'),
  tanstack4Next: nextOf('tanstack-query', '4.39.0'),
  tanstack5Next: nextOf('tanstack-query', '5.94.4'),
  xstateStoreNext: nextOf('xstate-store', '3.17.4'),
  cancelPutBack: CANCELLED.putBack,
  cancelInsideCall: CANCELLED.insideCall,
};
