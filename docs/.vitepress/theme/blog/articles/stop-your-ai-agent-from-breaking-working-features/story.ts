import capture from './captured/capture.json' with { type: 'json' };
import { callOf, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Stop Your AI Coding Agent From Breaking Working Features", as its capture
 * tells it: one test file run on four versions of a cart (`before` the coupon change, `after` it,
 * `fixed`, and a `control` broken on purpose), and two interactions replayed on them with the
 * events the server returned. The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const TESTS: CapturedRun = CAPTURE.runs.tests;
export const VERSIONS = ['before', 'after', 'fixed', 'control'] as const;
export type Version = (typeof VERSIONS)[number];

/** What the test runner printed for one version. */
function testOutput(version: Version): string[] {
  const start = TESTS.screen.indexOf(`# tests in ${version}`);
  const end = TESTS.screen.findIndex((line, index) => index > start && line.startsWith('# '));
  return TESTS.screen.slice(start + 1, end);
}

/** The three checks of the test file, by the name of the `it` each has. */
export const CHECKS = [
  { name: 'Baseline test', test: 'keeps the totals it always had' },
  { name: 'Coupon test', test: 'takes 10% off a 40.00 cart' },
  { name: 'Invariant test', test: 'holds after every step of every sequence of up to four actions' },
] as const;

/** Whether a check passed in a version: the runner prints ✔ or ✖ before the test's name. */
export function passed(version: Version, test: string): boolean {
  const line = testOutput(version).find((candidate) => candidate.trim().slice(2).startsWith(test)) ?? '';
  return line.trim().startsWith('✔');
}

/** A diagnostic the invariant test printed: `actions, in the order they are tried: ...`. */
function diagnostic(version: Version, name: string): string {
  const line = testOutput(version).find((candidate) => candidate.trim().startsWith(`ℹ ${name}: `)) ?? '';
  return line.trim().slice(`ℹ ${name}: `.length);
}

/** The actions the invariant tries, in its order, and how many sequences it checks when it passes. */
export const ACTIONS = diagnostic('fixed', 'actions, in the order they are tried').split(', ');
export const SEQUENCES_CHECKED = Number(diagnostic('fixed', 'sequences checked'));

/** The shortest broken sequence, from the failure the invariant printed on the changed cart. */
const failure = testOutput('after').find((line) => /AssertionError .*after \[/.test(line)) ?? '';
const failed = /after \[([^\]]*)\] the total is (-?\d+), expected (-?\d+)/.exec(failure);
export const FAILED_SEQUENCE = (failed?.[1] ?? '').split(', ');
export const FAILED_TOTAL = Number(failed?.[2]);
export const FAILED_EXPECTED = Number(failed?.[3]);

/**
 * Where the shortest broken sequence comes in the order the test tries them: every sequence of a
 * shorter length first, then by the place of each action, the first action counting most.
 */
export const FAILED_INDEX = (() => {
  let before = 0;
  for (let length = 1; length < FAILED_SEQUENCE.length; length += 1) before += ACTIONS.length ** length;
  const placeWithin = FAILED_SEQUENCE.reduce((place, name) => place * ACTIONS.length + ACTIONS.indexOf(name), 0);
  return before + placeWithin;
})();

/** The events a replay's wait returned. */
export function eventsOfRun(name: string): CapturedEvent[] {
  return (callOf(CAPTURE.runs[name], 'wait_for_event').result as { events: CapturedEvent[] }).events;
}

/** The change of a path in an event, if it has one. */
export function changeOf(event: CapturedEvent | undefined, path: string): { before?: unknown; after?: unknown } | undefined {
  return event?.changes?.find((change) => change.path === path);
}

const couponAfter = eventsOfRun('coupon-after');
const couponFixed = eventsOfRun('coupon-fixed');
export const BROKEN_REMOVE = couponAfter[couponAfter.length - 1];
export const FIXED_REMOVE = couponFixed[couponFixed.length - 1];
const stateAfter = (callOf(CAPTURE.runs['coupon-after'], 'get_state').result as { state: { total: number; coupon: string; items: unknown[] } }).state;

/** `15	1	{before => after}/cart.mjs`: what git counted of the coupon change. */
const numstat = TESTS.screen[TESTS.screen.indexOf('# git diff --numstat before after') + 1] ?? '';
const [insertions, deletions] = numstat.split('\t');

/** Whether the baseline replayed on a version returned the same events as on the cart before the change. */
export function baselineMatches(version: Version): { same: number; of: number } {
  const lines = (name: string) => eventsOfRun(name).map((event) => JSON.stringify({ action: event.action, changes: event.changes }));
  const reference = lines('baseline-before');
  const replayed = lines(`baseline-${version}`);
  return { same: replayed.filter((line, index) => line === reference[index]).length, of: reference.length };
}

const total = (value: unknown) => (typeof value === 'number' ? value.toLocaleString('en-US', { useGrouping: false }) : String(value));

/** The figures the article's sentences read (`<Fact name="regress.sequences" />`). */
export const FACTS: Record<string, string> = {
  insertions,
  deletions,
  sequences: String(SEQUENCES_CHECKED),
  actions: String(ACTIONS.length),
  brokenTotal: total(changeOf(BROKEN_REMOVE, 'Cart.total')?.after),
  fixedTotal: total(changeOf(FIXED_REMOVE, 'Cart.total')?.after),
  stateTotal: total(stateAfter.total),
  stateCoupon: JSON.stringify(stateAfter.coupon),
  stateItems: String(stateAfter.items.length),
  couponEvents: String(couponAfter.length),
  zustand: CAPTURE.capturedWith.libraries.zustand,
  node: CAPTURE.capturedWith.node,
  release: CAPTURE.capturedWith.release,
};
