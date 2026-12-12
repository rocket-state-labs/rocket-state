import capture from './captured/capture.json' with { type: 'json' };
import type { Capture, CapturedCall, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "What Is Runtime Context in AI Coding, and Why Does It Matter?", as its capture
 * tells it: what the cart's code says from its own starting values (`static`), what the running
 * shop says after one click with the coupon an earlier visit saved (`coupon`), and the same click
 * with no saved coupon (`noCoupon`). The cover, the visuals and the figures are read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const STATIC: CapturedRun = CAPTURE.runs.static;
export const COUPON: CapturedRun = CAPTURE.runs.coupon;
export const NO_COUPON: CapturedRun = CAPTURE.runs.noCoupon;

const callsOf = (run: CapturedRun, tool: string): CapturedCall[] => run.calls.filter((call) => call.tool === tool);

/** The cart as the code works it out: the initial state and the state after `added`, from the static run. */
function staticLine(prefix: string): Record<string, unknown> {
  const line = STATIC.screen.find((entry) => entry.startsWith(prefix)) ?? '';
  return JSON.parse(line.slice(line.indexOf('{'))) as Record<string, unknown>;
}
export const STATIC_INITIAL = staticLine('initial state');
export const STATIC_AFTER = staticLine('after added');
export const INFERRED_TOTAL = (STATIC.screen.find((entry) => entry.startsWith('inferred total')) ?? '').replace(/^inferred total:\s*/, '');

export interface RunReading {
  /** The `cart/added` event the click made. */
  added: CapturedEvent;
  totalChange: { path: string; before?: unknown; after?: unknown };
  cart: Record<string, unknown>;
  session: Record<string, unknown>;
  /** The paths `find_in_state` found for a text. */
  found: (text: string) => string[];
  /** Every event `list_events` returned for the cart. */
  events: CapturedEvent[];
  labels: string[];
}

export function readingOf(run: CapturedRun): RunReading {
  const waited = callsOf(run, 'wait_for_event')[0].result as { events: CapturedEvent[] };
  const added = waited.events.find((event) => event.action?.type === 'cart/added') as CapturedEvent;
  const stateAt = (path: string) =>
    (callsOf(run, 'get_state').find((call) => call.args.path === path)?.result as { state: Record<string, unknown> }).state;
  const status = callsOf(run, 'status')[0].result as { labels: Array<{ label: string }> };
  return {
    added,
    totalChange: (added.changes ?? []).find((change) => change.path === 'Shop.cart.total') ?? { path: '' },
    cart: stateAt('Shop.cart'),
    session: stateAt('Shop.session'),
    found: (text) =>
      ((callsOf(run, 'find_in_state').find((call) => call.args.text === text)?.result as { matches: Array<{ path: string }> })
        .matches ?? []).map((match) => match.path),
    events: (callsOf(run, 'list_events')[0].result as { events: CapturedEvent[] }).events,
    labels: status.labels.map((entry) => entry.label),
  };
}

export const WITH_COUPON = readingOf(COUPON);
export const WITHOUT_COUPON = readingOf(NO_COUPON);
export const RESTORED = WITH_COUPON.events.find((event) => event.action?.type === 'cart/couponRestored') as CapturedEvent;

/** A value as JSON shows it: `"ORBIT10"`, `10`. */
export const shown = (value: unknown): string => JSON.stringify(value);

/** The release the capture was made with, as the site names a version: `0.1 alpha`. */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The figures the article's sentences read (`<Fact name="runtime.restoredMs" />`). */
export const FACTS: Record<string, string> = {
  restoredMs: String(RESTORED.msSinceSessionStart),
  toolkit: CAPTURE.capturedWith.libraries['@reduxjs/toolkit'],
  release: releaseLabel(CAPTURE.capturedWith.release),
  node: CAPTURE.capturedWith.node,
};
