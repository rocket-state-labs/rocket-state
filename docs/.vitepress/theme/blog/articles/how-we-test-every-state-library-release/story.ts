import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture } from '../capture.ts';

/**
 * The story of "How We Test Rocket State Against Over 1,100 State Library Releases", as its
 * capture tells it: what `read-engine.mjs` printed from the compatibility engine's own files
 * (its lines, limits and schedules) and its record (`compatibility/verified.json`), and from what
 * was recorded once beside the article (a replay of Zustand releases, a CI run, the planner asked
 * of npm). Every figure the text, the cover and the drawings show is read from here.
 */
export const CAPTURE = capture as unknown as Capture;

export interface EngineLine {
  id: string;
  name: string;
  watchdog: 'react' | 'adapters';
  testCommand: string;
  minimum: string;
  excluded: Record<string, string>;
  pinned: string[];
  verified: number;
}

export interface SweepRow {
  version: string;
  isExcluded: boolean;
  isPinned: boolean;
  filesPassed: number;
  files: number;
  passed: number;
  skipped: number;
  tests: number;
  exit: number;
}

interface Printed {
  lines?: EngineLine[];
  reactMajors?: Record<string, number>;
  zustandRecorded?: string[];
  limits?: {
    reactCap: number;
    adapterCap: number;
    installMinutes: number;
    testMinutes: number;
    coverage: number;
    failureIssues: number;
    stopAfterMinutes: number;
    reactSchedule: string;
    adapterSchedule: string;
  };
  ciRun?: { id: string; jobs: number; adapterJobs: number; reactJobs: number; commit: string };
  ciRunText?: string[];
  sweep?: SweepRow[];
  plan?: { inSeries: number; nothingNew: boolean };
  reactOnNpm?: { total: number; stable: number; preReleases: number; stableFrom_16_8_0: number };
}

const PRINTED: Printed[] = CAPTURE.runs.engine.screen.map((line) => JSON.parse(line) as Printed);
const printedWith = <Key extends keyof Printed>(key: Key): NonNullable<Printed[Key]> => {
  const found = PRINTED.find((line) => line[key] !== undefined)?.[key];
  if (found === undefined) throw new Error(`read-engine.mjs printed no "${key}"`);
  return found as NonNullable<Printed[Key]>;
};

export const LINES = printedWith('lines');
export const REACT_MAJORS = printedWith('reactMajors');
export const ZUSTAND_RECORDED = printedWith('zustandRecorded');
export const LIMITS = printedWith('limits');
export const CI_RUN = printedWith('ciRun');
export const CI_LINES = printedWith('ciRunText');
export const PLAN = printedWith('plan');
export const REACT_ON_NPM = printedWith('reactOnNpm');

/** The replay the article shows: the releases from 3.4.0 on, which load their own copy (see the text). */
const FIRST_FAITHFUL = '3.4.0';
function isFrom(version: string, first: string): boolean {
  const parts = version.split('.').map(Number);
  const firstParts = first.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (parts[index] !== firstParts[index]) return parts[index] > firstParts[index];
  }
  return true;
}
export const SWEEP = printedWith('sweep').filter((row) => isFrom(row.version, FIRST_FAITHFUL));

const ADAPTER_LINES = LINES.filter((line) => line.watchdog === 'adapters');
const REACT_LINE = LINES.find((line) => line.id === 'react');
const EXCLUDED = LINES.flatMap((line) => Object.entries(line.excluded).map(([version, reason]) => ({ line, version, reason })));
export { EXCLUDED };

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
const inLetters = (count: number) => NUMBER_WORDS[count] ?? inWords(count);
/** The libraries the adapter lines read: Legend-State is two lines and one library. */
const adapterLibraries = new Set(ADAPTER_LINES.map((line) => line.name.replace(/ \d.*$| \(.*\)$/, '')));

/** A sweep row's figure, by version: `testing.sweep.3.4.0.passed`. */
const sweepFacts = Object.fromEntries(
  SWEEP.flatMap((row) => [
    [`sweep.${row.version}.pinned`, row.isPinned ? 'yes' : 'no'],
    [`sweep.${row.version}.files`, `${row.filesPassed} of ${row.files} passed`],
    [`sweep.${row.version}.passed`, String(row.passed)],
    [`sweep.${row.version}.skipped`, String(row.skipped)],
    [`sweep.${row.version}.exit`, String(row.exit)],
  ]),
);

/** The figures the article's sentences read (`<Fact name="testing.lineCount" />`). */
export const FACTS: Record<string, string> = {
  ...sweepFacts,
  lineCount: inLetters(LINES.length),
  adapterLineCount: inLetters(ADAPTER_LINES.length),
  adapterLibraryCount: inLetters(adapterLibraries.size),
  reactCap: String(LIMITS.reactCap),
  adapterCap: String(LIMITS.adapterCap),
  installMinutes: String(LIMITS.installMinutes),
  testMinutes: String(LIMITS.testMinutes),
  coverage: String(LIMITS.coverage),
  failureIssues: String(LIMITS.failureIssues),
  stopAfterMinutes: String(LIMITS.stopAfterMinutes),
  reactSchedule: LIMITS.reactSchedule,
  adapterSchedule: LIMITS.adapterSchedule,
  react16: String(REACT_MAJORS['16'] ?? 0),
  react17: String(REACT_MAJORS['17'] ?? 0),
  react18: String(REACT_MAJORS['18'] ?? 0),
  react19: String(REACT_MAJORS['19'] ?? 0),
  pinnedAdapters: String(ADAPTER_LINES.reduce((sum, line) => sum + line.pinned.length, 0)),
  pinnedReact: String(REACT_LINE?.pinned.length ?? 0),
  excluded: String(EXCLUDED.length),
  inSeries: inWords(PLAN.inSeries),
  reactOnNpm: inWords(REACT_ON_NPM.total),
  reactPreReleases: inWords(REACT_ON_NPM.preReleases),
  sweepTests: String(SWEEP[0]?.tests ?? ''),
  sweepSkippedMost: String(Math.max(...SWEEP.map((row) => row.skipped))),
  sweepSkippedLeast: String(Math.min(...SWEEP.map((row) => row.skipped))),
  ciRunId: CI_RUN.id,
  node: CAPTURE.capturedWith.node,
};
