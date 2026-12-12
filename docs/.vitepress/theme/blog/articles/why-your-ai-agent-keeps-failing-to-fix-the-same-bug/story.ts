import capture from './captured/capture.json' with { type: 'json' };
import { callOf, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';

/**
 * The story of "Why Your AI Coding Agent Keeps Failing to Fix the Same Bug", as its capture tells
 * it: one shop, five bugs that each leave the badge at 0 (a run each), then an app with two bugs
 * patched one at a time (three runs, `round1` to `round3`). For each run: what the screen showed
 * after the click, the events `wait_for_event` returned, and the cart `get_state` read. The
 * cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;

export const BUG_NAMES = ['noDispatch', 'wrongType', 'inPlace', 'staleCount', 'noSubscribe'] as const;
export type BugName = (typeof BUG_NAMES)[number];

/** What one run showed: the screen after the click, the events, the cart afterwards. */
export interface Evidence {
  run: CapturedRun;
  /** The badge after the click, as the screen printed it: `0`. */
  badge: string;
  /** The badge before the click. */
  badgeBefore: string;
  events: CapturedEvent[];
  timedOut: boolean;
  /** The cart `get_state` returned, as one line of JSON. */
  cart: string;
  cartValue: Record<string, unknown>;
  /** Whether `status` after the click still said the app was connected. */
  connectedAfter: boolean;
}

function badgeOf(line: string | undefined): string {
  return (line ?? '').replace(/^screen: badge /, '');
}

export function evidenceOf(name: string): Evidence {
  const run = CAPTURE.runs[name];
  const waited = callOf(run, 'wait_for_event').result as { events: CapturedEvent[]; timedOut: boolean };
  const cartValue = (callOf(run, 'get_state').result as { state: Record<string, unknown> }).state;
  const statuses = run.calls.filter((call) => call.tool === 'status');
  const lastStatus = statuses[statuses.length - 1]?.result as { connected?: boolean } | undefined;
  return {
    run,
    badge: badgeOf(run.screen[run.screen.length - 1]),
    badgeBefore: badgeOf(run.screen[0]),
    events: waited.events,
    timedOut: waited.timedOut,
    cart: compactJson(cartValue),
    cartValue,
    connectedAfter: lastStatus?.connected === true,
  };
}

export const BUGS: Record<BugName, Evidence> = Object.fromEntries(
  BUG_NAMES.map((name) => [name, evidenceOf(name)]),
) as Record<BugName, Evidence>;

export const ROUNDS: Evidence[] = ['round1', 'round2', 'round3'].map(evidenceOf);

/** A change as a short line, the store's label left out: `+ cart.items[0] "fuel-cell"`. */
export function changeLine(change: { path: string; before?: unknown; after?: unknown }): string {
  const path = change.path.replace(/^Shop\./, '');
  if (!('before' in change)) return `+ ${path} ${JSON.stringify(change.after)}`;
  if (!('after' in change)) return `- ${path} ${JSON.stringify(change.before)}`;
  return `${path} ${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`;
}

/** The one event of a run, or undefined when the wait timed out. */
export function firstEvent(evidence: Evidence): CapturedEvent | undefined {
  return evidence.events[0];
}

/** The figures the article's sentences read (`<Fact name="samebug.react" />`). */
export const FACTS: Record<string, string> = {
  react: CAPTURE.capturedWith.libraries.react,
  reactDom: CAPTURE.capturedWith.libraries['react-dom'],
  reactRedux: CAPTURE.capturedWith.libraries['react-redux'],
  redux: CAPTURE.capturedWith.libraries.redux,
  jsdom: CAPTURE.capturedWith.libraries.jsdom,
  node: CAPTURE.capturedWith.node,
  bugBadge: BUGS.inPlace.badge,
  fixedBadge: ROUNDS[2].badge,
};
