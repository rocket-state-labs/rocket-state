import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "The Missing Feedback Loop in AI-Assisted Software Engineering", as its capture
 * tells it: one session through a coupon kept outside every reported store and a button that is
 * not wired (`walkthrough`), one run for each fault, and the shop's tests run against each fault.
 * The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const WALKTHROUGH: CapturedRun = CAPTURE.runs.walkthrough;

export const FAULTS = ['lateAnswer', 'staleCopy', 'outsideStore', 'notWired', 'outsideStoreReported'] as const;
export type Fault = (typeof FAULTS)[number];

interface WaitResult {
  events: CapturedEvent[];
  timedOut: boolean;
}

interface Status {
  labels: Array<{ label: string; source: string }>;
}

/** The calls of one tool in a run, in order, each with what it returned. */
export function resultsOf<Result>(run: CapturedRun, tool: string): Result[] {
  return run.calls.filter((call) => call.tool === tool).map((call) => call.result as Result);
}

/** The page outline the run printed at a moment (`before`, `after`, `still`), line by line. */
export function pageOf(run: CapturedRun, moment: string): string[] {
  const start = run.screen.indexOf(`# page ${moment}`);
  if (start < 0) return [];
  const rest = run.screen.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('# page '));
  return end < 0 ? rest : rest.slice(0, end);
}

/** The total a page outline shows: `$40`. */
export function totalOf(page: string[]): string {
  return /Total: (\S+)"/.exec(page.find((line) => line.includes('Total:')) ?? '')?.[1] ?? '';
}

/** The quantity the cart line shows: `x1`. */
export function quantityOf(page: string[]): string {
  return /fuel-cell (x\d+)/.exec(page.find((line) => line.includes('fuel-cell')) ?? '')?.[1] ?? '';
}

/** What the search box holds and the parts the list shows. */
export function searchOf(page: string[]): { query: string; parts: string[] } {
  const query = /value="([^"]*)"/.exec(page.find((line) => line.includes('textbox')) ?? '')?.[1] ?? '';
  const parts = page.filter((line) => line.includes('listitem')).map((line) => /"(.*)"/.exec(line)?.[1] ?? '');
  return { query, parts };
}

/** A change as a short line, its store's label kept: `Shop.items[0].qty 1 to 2`. */
export function changeWords(change: CapturedChange): string {
  if (!('before' in change)) return `${change.path} added: ${JSON.stringify(change.after)}`;
  if (!('after' in change)) return `${change.path} removed`;
  return `${change.path} ${JSON.stringify(change.before)} to ${JSON.stringify(change.after)}`;
}

/** What one fault's run showed: its events after the interaction, and the page after it. */
export interface FaultRun {
  fault: Fault;
  events: CapturedEvent[];
  timedOut: boolean;
  page: string[];
}

export const FAULT_RUNS: Record<Fault, FaultRun> = Object.fromEntries(
  FAULTS.map((fault) => {
    const run = CAPTURE.runs[fault];
    const [wait] = resultsOf<WaitResult>(run, 'wait_for_event');
    return [fault, { fault, events: wait.events, timedOut: wait.timedOut, page: pageOf(run, 'after') }];
  }),
) as Record<Fault, FaultRun>;

/** A test run: each test's name and whether it passed, and the summary's counts. */
export function testsOf(fault: string): { tests: Array<{ name: string; passed: boolean }>; pass: string; fail: string } {
  const run = CAPTURE.runs[`tests-${fault}`];
  const summary = run.screen.findIndex((line) => line.startsWith('ℹ tests'));
  const tests = run.screen
    .slice(0, summary)
    .filter((line) => /^[✔✖] /.test(line) && !line.startsWith('✖ failing'))
    .map((line) => ({ name: line.slice(2).replace(/ \([\d.]+ms\)$/, ''), passed: line.startsWith('✔') }));
  const count = (word: string) => (run.screen.find((line) => line.startsWith(`ℹ ${word} `)) ?? '').replace(/^ℹ /, '');
  return { tests, pass: count('pass'), fail: count('fail') };
}

const [firstStatus, lastStatus] = resultsOf<Status>(WALKTHROUGH, 'status');
const [couponWait, removeWait] = resultsOf<WaitResult>(WALKTHROUGH, 'wait_for_event');
const [found] = resultsOf<{ matches: unknown[] }>(WALKTHROUGH, 'find_in_state');
const [coupon] = resultsOf<{ state: unknown }>(WALKTHROUGH, 'get_state');

export const WALK = {
  labelsBefore: firstStatus.labels.map((label) => label.label),
  labelsAfter: lastStatus.labels.map((label) => label.label),
  couponWait,
  removeWait,
  matches: found.matches,
  couponState: coupon.state,
  pageBefore: pageOf(WALKTHROUGH, 'before'),
  pageAfter: pageOf(WALKTHROUGH, 'after'),
  pageStill: pageOf(WALKTHROUGH, 'still'),
};

/** JSON on one line, spaced as the article prints it. */
export function oneLine(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(oneLine).join(', ')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, item]) => `"${key}": ${oneLine(item)}`);
  return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
}

const LATE = FAULT_RUNS.lateAnswer;
const lastLate = LATE.events[LATE.events.length - 1];
const lateSearch = searchOf(LATE.page);
const staleChange = FAULT_RUNS.staleCopy.events[0]?.changes?.[0];
const reportedChange = FAULT_RUNS.outsideStoreReported.events[0]?.changes?.[0];
const numbered = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const counted = (count: number) => numbered[count] ?? inWords(count);
const capitalised = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** The figures the article's sentences read (`<Fact name="loop.walkTotal" />`). */
export const FACTS: Record<string, string> = {
  walkTotal: totalOf(WALK.pageAfter),
  walkMatches: oneLine(WALK.matches),
  walkLabels: WALK.labelsBefore.join(', '),
  couponState: oneLine(WALK.couponState),
  stillTotal: totalOf(WALK.pageStill),
  noneTests: testsOf('none').pass,
  lateQuery: lateSearch.query,
  lateParts: lateSearch.parts.join(', '),
  lateEvents: capitalised(counted(LATE.events.length)),
  lateForQuery: String((lastLate?.action as { forQuery?: string } | undefined)?.forQuery ?? ''),
  staleQuantity: quantityOf(FAULT_RUNS.staleCopy.page),
  staleTotal: totalOf(FAULT_RUNS.staleCopy.page),
  staleChange: staleChange === undefined ? '' : `${staleChange.path} ${JSON.stringify(staleChange.before)} to ${JSON.stringify(staleChange.after)}`,
  staleHeld: String(staleChange?.after ?? ''),
  outsideTotal: totalOf(FAULT_RUNS.outsideStore.page),
  reportedChange: reportedChange === undefined ? '' : `${reportedChange.path} ${JSON.stringify(reportedChange.before)} to ${JSON.stringify(reportedChange.after)}`,
  reportedTotal: totalOf(FAULT_RUNS.outsideStoreReported.page),
};
