import capture from './captured/capture.json' with { type: 'json' };
import { shown, type Capture, type CapturedCall, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "Keep Your State Library. Give Your AI Superpowers.", as its capture tells it: the
 * shop with a Redux store and a Zustand store and no pods (`adapters`), then the same two stores
 * with a pod for one new feature (`pod`). Each click is read with `status`, then `wait_for_event`
 * from its cursor. The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const ADAPTERS: CapturedRun = CAPTURE.runs.adapters;
export const WITH_POD: CapturedRun = CAPTURE.runs.pod;

/** Every call of a tool in a run, in order. */
export function callsOf(run: CapturedRun, tool: string): CapturedCall[] {
  return run.calls.filter((call) => call.tool === tool);
}

/** The events each `wait_for_event` call of a run returned: one list per click. */
function clicksOf(run: CapturedRun): CapturedEvent[][] {
  return callsOf(run, 'wait_for_event').map((call) => (call.result as { events: CapturedEvent[] }).events);
}

/** An event as the server returned it, with the fields the adapters and the engine add. */
export interface ShopEvent extends CapturedEvent {
  origin?: string;
  triggeredBy?: string[];
}

export const [ADD_TO_CART] = clicksOf(ADAPTERS) as ShopEvent[][];
export const [SAVE_FOR_LATER, MOVE_TO_CART] = clicksOf(WITH_POD) as ShopEvent[][];

/** The label and source of each store `status` listed, in the order it listed them. */
export interface Listed {
  label: string;
  source: string;
}

function labelsOf(call: CapturedCall): Listed[] {
  return (call.result as { labels: Listed[] }).labels.map(({ label, source }) => ({ label, source }));
}

const statuses = callsOf(WITH_POD, 'status');
/** What the server listed before any write, and after both clicks: the stores, then the pod with them. */
export const LISTED_FIRST = labelsOf(statuses[0]);
export const LISTED_LAST = labelsOf(statuses[statuses.length - 1]);

/** What a source is called in a sentence, from the first part of an event's type. */
export function sourceOf(event: CapturedEvent): string {
  return event.type.slice(0, event.type.indexOf('/'));
}

/** A change as a short line: `+ Shop.cart.items[0] "fuel-cell"`, `Shop.cart.total 0 → 40`. */
export function changeLine(change: CapturedChange): string {
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

/** The paths `find_in_state` returned for `fuel-cell`, between the clicks and after them. */
export const FOUND = callsOf(WITH_POD, 'find_in_state').map(
  (call) => (call.result as { matches: Array<{ path: string }> }).matches.map((match) => match.path).join(', '),
);

/** The release the capture was made with, as the site names a version: `0.1 alpha`. */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The figures the article's sentences read (`<Fact name="keepLibrary.foundBefore" />`). */
export const FACTS: Record<string, string> = {
  moveEvents: String(MOVE_TO_CART.length),
  foundBefore: FOUND[0] ?? '',
  foundAfter: FOUND[1] ?? '',
  release: releaseLabel(CAPTURE.capturedWith.release),
};
