import capture from './captured/capture.json' with { type: 'json' };
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "How to Give Cursor Real-Time Visibility Into Your Application State", as its
 * capture tells it: the drawer that reads its store once (`before`) and the one that subscribes
 * (`after`), clicked in jsdom by a script; the answers of a missing connection and of a filter
 * that leaves the event out (`missing`); and the drawer's tests against each drawer. No Cursor
 * session was run. The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const { before: BEFORE, after: AFTER, missing: MISSING, testBefore: TEST_BEFORE, testAfter: TEST_AFTER } = CAPTURE.runs;

/** What the page showed: `{ drawerShown, drawerDataOpen, badge }`, as the run printed it. */
export interface PageRead {
  drawerShown: boolean;
  drawerDataOpen: string;
  badge: string;
}

/** The page a run printed at a moment (`before the click`, `after the click`, `after Close`), as printed. */
export function printedPage(run: CapturedRun, moment: string): string {
  return run.screen.find((line) => line.startsWith(`page ${moment}: `))?.replace(`page ${moment}: `, '') ?? '';
}

export function pageOf(run: CapturedRun, moment: string): PageRead {
  return JSON.parse(printedPage(run, moment) || '{}') as PageRead;
}

/** The Profiler's commits of the drawer, as printed: `["mount"]`. */
export function commitsOf(run: CapturedRun): string {
  return run.screen.find((line) => line.startsWith('drawer commits: '))?.replace('drawer commits: ', '') ?? '';
}

/** The results of one tool's calls in a run, in order. */
export function resultsOf<Result>(run: CapturedRun, tool: string): Result[] {
  return run.calls.filter((call) => call.tool === tool).map((call) => call.result as Result);
}

interface Wait {
  events: CapturedEvent[];
  timedOut: boolean;
  notMatching?: string;
}

interface Status {
  connected: boolean;
  hint?: string;
  app?: string;
  labels?: Array<{ label: string; source: string; events: number }>;
}

export const [CLICK_WAIT] = resultsOf<Wait>(BEFORE, 'wait_for_event');
export const [ADDED, OPENED] = CLICK_WAIT.events;
export const AFTER_WAITS = resultsOf<Wait>(AFTER, 'wait_for_event');
export const CLOSED = AFTER_WAITS[1]?.events[0];
export const MISSING_STATUS = resultsOf<Status>(MISSING, 'status');
export const MISSING_WAITS = resultsOf<Wait>(MISSING, 'wait_for_event');
export const BEFORE_STATUS = resultsOf<Status>(BEFORE, 'status')[0];

const getState = resultsOf<{ values: Record<string, { drawerOpen?: boolean }> }>(BEFORE, 'get_state')[0];

/** The message the failing test printed: `the drawer should be shown after the click`. */
export const FAILED_MESSAGE = (TEST_BEFORE.screen.find((line) => line.includes('AssertionError')) ?? '').replace(/^.*AssertionError \[ERR_ASSERTION\]: /, '');

/** A change as words: `Ui.drawerOpen false → true`. */
export function changeWords(event: CapturedEvent | undefined): string {
  const change = event?.changes?.[0];
  if (change === undefined) return '';
  if (!('before' in change)) return `${change.path}: (none) → ${JSON.stringify(change.after)}`;
  return `${change.path} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`;
}

/** A test run's count: `pass 2`. */
export function testCount(run: CapturedRun, word: string): string {
  return (run.screen.find((line) => line.startsWith(`ℹ ${word} `)) ?? '').replace(/^ℹ /, '');
}

/** The figures the article's sentences read (`<Fact name="cursor.pageBefore" />`). */
export const FACTS: Record<string, string> = {
  release: CAPTURE.capturedWith.release,
  zustand: CAPTURE.capturedWith.libraries.zustand,
  react: CAPTURE.capturedWith.libraries.react,
  drawerOpenState: String(getState.values.Ui?.drawerOpen),
  pageBefore: printedPage(BEFORE, 'after the click'),
  pageAfter: printedPage(AFTER, 'after the click'),
  commitsBefore: commitsOf(BEFORE),
  commitsAfter: commitsOf(AFTER),
  failed: FAILED_MESSAGE,
  closedChange: changeWords(CLOSED).replace(' → ', ' to '),
  missingConnected: String(MISSING_STATUS[0]?.connected),
};
