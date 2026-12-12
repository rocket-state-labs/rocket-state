import capture from './captured/capture.json' with { type: 'json' };
import { callOf, shown, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "What Redux DevTools Would Look Like If It Were Designed for AI Agents", as its
 * capture tells it: a Redux Toolkit cart with a heartbeat every 50 ms, two items added, then a
 * cursor kept and a wait for the next event that is not a heartbeat while the coupon is applied;
 * with the bug (`bug`, the coupon taken off twice) and with the fix (`fixed`). The cover, the
 * visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const BUG: CapturedRun = CAPTURE.runs.bug;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;

export interface ReduxEvent extends CapturedEvent {
  action?: { type: string; payload?: unknown };
}

/** The wait call of a run: its arguments, and the events it returned. */
export function waitOf(run: CapturedRun): { args: Record<string, unknown>; events: ReduxEvent[]; timedOut: boolean } {
  const call = callOf(run, 'wait_for_event');
  const result = call.result as { events: ReduxEvent[]; timedOut: boolean };
  return { args: call.args, events: result.events, timedOut: result.timedOut };
}

/** Every event after the first cursor (the first `list_events`), and those at or below the cart (the second). */
export function listsOf(run: CapturedRun): { all: ReduxEvent[]; cart: ReduxEvent[] } {
  const lists = run.calls.filter((call) => call.tool === 'list_events').map((call) => (call.result as { events: ReduxEvent[] }).events);
  return { all: lists[0], cart: lists[1] };
}

export const isHeartbeat = (event: ReduxEvent) => event.action?.type === 'ui/heartbeat';

/** A change as a short line: `Shop.cart.total 36 → 32`. */
export function changeLine(change: CapturedChange): string {
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** The total the screen showed last. */
export function finalTotalOf(run: CapturedRun): string {
  return (run.screen[run.screen.length - 1] ?? '').replace(/^screen: total /, '');
}

const totalChange = (event: ReduxEvent | undefined) => event?.changes?.find((change) => change.path.endsWith('.total'));

export const BUG_WAIT = waitOf(BUG);
export const FIXED_WAIT = waitOf(FIXED);
export const [APPLIED, RECALCULATED] = BUG_WAIT.events;
export const LISTS = listsOf(BUG);

/** The figures the article's sentences read (`<Fact name="reduxagent.heartbeats" />`). */
export const FACTS: Record<string, string> = {
  actions: String(LISTS.all.length),
  heartbeats: String(LISTS.all.filter(isHeartbeat).length),
  cartEvents: String(LISTS.cart.length),
  appliedBefore: shown(totalChange(APPLIED)?.before),
  appliedAfter: shown(totalChange(APPLIED)?.after),
  recalculatedAfter: shown(totalChange(RECALCULATED)?.after),
  gapMs: String(RECALCULATED.msSinceSessionStart - APPLIED.msSinceSessionStart),
  finalTotal: finalTotalOf(BUG),
  fixedTotal: finalTotalOf(FIXED),
  redux: CAPTURE.capturedWith.libraries['@reduxjs/toolkit'],
};
