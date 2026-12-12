import capture from './captured/capture.json' with { type: 'json' };
import { callOf, inWords, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "What Happens When Your AI Coding Agent Can Actually See Your Application
 * State?", as its capture tells it: the Orbit Supply shop clicked in five versions (the badge
 * that reads the cart once, a store that replaces its list, a button that is not wired, the fix,
 * the coupon feature) and its regression tests run before and after the fix. The cover, the
 * visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const { bug: BUG, store: STORE, button: BUTTON, fixed: FIXED, feature: FEATURE } = CAPTURE.runs;
export const { testBefore: TEST_BEFORE, testFixed: TEST_FIXED, testFeature: TEST_FEATURE } = CAPTURE.runs;

/** What a run's screen showed, line by line: `{ badge: '0', total: '$40.00' }`. */
export interface Screen {
  badge: string;
  total: string;
}

function screenOf(line: string): Screen {
  const found = /badge (\S+), total (\S+)/.exec(line);
  return { badge: found?.[1] ?? '', total: found?.[2] ?? '' };
}

/** The screen when the page opened, and after the run's action. */
export function screensOf(run: CapturedRun): { before: Screen; after: Screen } {
  return { before: screenOf(run.screen[run.screen.length - 2] ?? ''), after: screenOf(run.screen[run.screen.length - 1] ?? '') };
}

/** The events `wait_for_event` returned after the action, and whether it timed out. */
export function waitOf(run: CapturedRun): { events: CapturedEvent[]; timedOut: boolean; cursor: string } {
  return callOf(run, 'wait_for_event').result as { events: CapturedEvent[]; timedOut: boolean; cursor: string };
}

export interface Status {
  connected: boolean;
  app: string;
  cursor: string;
  eventsHeld: number;
  errorEvents: number;
  labels: Array<{ label: string; source: string; events: number }>;
}

/** Every `status` a run called, in order. */
export function statusesOf(run: CapturedRun): Status[] {
  return run.calls.filter((call) => call.tool === 'status').map((call) => call.result as Status);
}

/** A test run's summary count: `pass 1`, `fail 0`. */
export function testCount(run: CapturedRun, word: 'pass' | 'fail' | 'tests'): string {
  const line = run.screen.find((candidate) => candidate.startsWith(`ℹ ${word} `)) ?? '';
  return line.replace(/^ℹ /, '');
}

/** The test names a run printed, each with whether it passed. */
export function testsOf(run: CapturedRun): Array<{ name: string; passed: boolean }> {
  const summary = run.screen.indexOf(run.screen.find((line) => line.startsWith('ℹ tests')) ?? '');
  return run.screen
    .slice(0, summary)
    .filter((line) => /^ {2}[✔✖] /.test(line))
    .map((line) => ({ name: line.trim().slice(2).replace(/ \([\d.]+ms\)$/, ''), passed: line.trim().startsWith('✔') }));
}

/** The assertion that failed, as the runner printed it: `'0' !== '1'`. */
export function failedAssertion(run: CapturedRun): string {
  return run.screen.find((line) => / !== /.test(line))?.trim() ?? '';
}

/** A value of a change as the drawings print it: the fuel cell by its id, others as JSON shows them. */
export function valueOf(value: unknown): string {
  if (value !== null && typeof value === 'object' && 'id' in value) return String((value as { id: unknown }).id);
  return JSON.stringify(value);
}

export const [ADDED] = waitOf(BUG).events;
export const [COUPON_APPLIED] = waitOf(FEATURE).events;
export const BUG_SCREENS = screensOf(BUG);
export const FIXED_SCREENS = screensOf(FIXED);
export const FEATURE_SCREENS = screensOf(FEATURE);

/** The figures the article's sentences read (`<Fact name="see.badgeAfter" />`). */
export const FACTS: Record<string, string> = {
  eventsHeld: String(statusesOf(BUG)[0].eventsHeld),
  badgeAfter: BUG_SCREENS.after.badge,
  totalAfter: BUG_SCREENS.after.total,
  totalBefore: BUG_SCREENS.before.total,
  fixedBadge: FIXED_SCREENS.after.badge,
  fixedTotal: FIXED_SCREENS.after.total,
  fixedPass: testCount(TEST_FIXED, 'pass'),
  fixedFail: testCount(TEST_FIXED, 'fail'),
  storeBadge: screensOf(STORE).after.badge,
  storeTotal: screensOf(STORE).after.total,
  buttonBadge: screensOf(BUTTON).after.badge,
  buttonTotal: screensOf(BUTTON).after.total,
  buttonEventsHeld: String(statusesOf(BUTTON)[1].eventsHeld),
  buttonErrorEvents: String(statusesOf(BUTTON)[1].errorEvents),
  buttonConnected: String(statusesOf(BUTTON)[1].connected),
  featureBefore: FEATURE_SCREENS.before.total,
  featureAfter: FEATURE_SCREENS.after.total,
  addedMs: inWords(ADDED.msSinceSessionStart),
};
