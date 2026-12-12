import capture from './captured/capture.json' with { type: 'json' };
import { callOf, inWords, shown, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "Beyond State Management: Building Applications That AI Can Understand", as its
 * capture tells it: a checkout in four state libraries and a broadcast(), run with the default
 * redaction list (`default`) and with the bank account's key added (`checked`). The shopper presses
 * Pay before the shipping quote is in, then after. The cover, the visuals and the figures are
 * read here.
 */
export const CAPTURE = capture as unknown as Capture;
export const DEFAULT: CapturedRun = CAPTURE.runs.default;
export const CHECKED: CapturedRun = CAPTURE.runs.checked;

/** The synthetic bank account the app was given: the canary the article searches for. */
export const CANARY = 'synthetic-account-0001';

/** An event of the list, with the label of the store it came from and its place on the clock. */
export type CheckoutEvent = CapturedEvent & { origin?: unknown };

/** The events a run's `list_events` call returned, in order. */
export function eventsOf(run: CapturedRun): CheckoutEvent[] {
  return (callOf(run, 'list_events').result as { events: CheckoutEvent[] }).events;
}

/** The label an event's type names: `Account`, `Queries`, `payment handed to provider`. */
export function labelOf(event: CapturedEvent): string {
  return event.type.replace(/^[^/]+\//, '').replace(/^Queries .*/, 'Queries');
}

/** The library an event's type names: `zustand`, `broadcast`. */
export function sourceOf(event: CapturedEvent): string {
  return event.type.split('/')[0];
}

/** A change's path without the cache's long label: `["Queries [...]"].state` is `state`. */
function shortPath(path: string): string {
  return path.replace(/^\["Queries \[[^\]]*\]"\]\.?/, '') || 'the entry';
}

/** A change as a row says it: `Cart.total` 0 to 40. */
function changeWords(change: CapturedChange): string {
  const path = `\`${shortPath(change.path)}\``;
  if (!('before' in change)) return `${path} is \`${shown(change.after)}\``;
  if (!('after' in change)) return `${path} removed`;
  return `${path} ${shown(change.before)} to ${shown(change.after)}`;
}

/** What an event changed, in a few words, as the condensed table says it. */
export function summaryOf(event: CheckoutEvent): string {
  const changes = event.changes ?? [];
  if (sourceOf(event) === 'broadcast') return `no state: origin \`${String(event.origin)}\``;
  if (changes.length === 0) return 'nothing';
  const action = event.action?.type;
  if (action === 'added') return 'the cache creates the entry';
  const watched = changes.filter((change) => /(\.state|\.data|Checkout\.value)$/.test(change.path));
  const chosen = watched.length > 0 ? watched : changes.slice(0, 2);
  return chosen.map(changeWords).join(', ');
}

/**
 * The run's events as the article's condensed table lists them: the machine's own bookkeeping
 * (`xstate.init`, `xstate.promise.resolve`) left out, and the cache's `added` and `fetch` of one
 * moment on one row.
 */
export interface Row {
  ms: number;
  label: string;
  type: string;
  action: string;
  summary: string;
  events: CheckoutEvent[];
}

export function condensedRows(run: CapturedRun): Row[] {
  const rows: Row[] = [];
  for (const event of eventsOf(run)) {
    const action = event.action?.type ?? '';
    if (action === 'xstate.init' || action === 'xstate.promise.resolve') continue;
    const previous = rows[rows.length - 1];
    if (previous !== undefined && action === 'fetch' && previous.action === 'added' && previous.type === event.type) {
      previous.action = 'added, then fetch';
      previous.summary = summaryOf(event);
      previous.events.push(event);
      continue;
    }
    rows.push({ ms: event.msSinceSessionStart, label: labelOf(event), type: event.type, action, summary: summaryOf(event), events: [event] });
  }
  return rows;
}

const EVENTS = eventsOf(DEFAULT);
const PAYS = EVENTS.filter((event) => event.action?.type === 'PAY');
export const FIRST_PAY = PAYS[0];
export const SECOND_PAY = PAYS[PAYS.length - 1];
export const PROCEED = EVENTS.find((event) => event.action?.type === 'PROCEED') as CheckoutEvent;
export const QUOTE_FETCH = EVENTS.find((event) => event.action?.type === 'fetch') as CheckoutEvent;
export const QUOTE_SUCCESS = EVENTS.find((event) => event.action?.type === 'success') as CheckoutEvent;
export const HANDOVER = EVENTS.find((event) => sourceOf(event) === 'broadcast') as CheckoutEvent;
export const ROWS = condensedRows(DEFAULT);
export const EVENT_COUNT = EVENTS.length;

/** How many lines of the run's tool results hold the canary, each result written out as JSON. */
export function canaryLines(run: CapturedRun): number {
  return run.calls
    .flatMap((call) => JSON.stringify(call.result, null, 1).split('\n'))
    .filter((line) => line.includes(CANARY)).length;
}

/** Where `find_in_state` found the canary in a run. */
export function canaryPaths(run: CapturedRun): string[] {
  return (callOf(run, 'find_in_state').result as { matches: Array<{ path: string }> }).matches.map((match) => match.path);
}

/** The `Account` store as `get_state` returned it at the end of a run. */
export function accountOf(run: CapturedRun): Record<string, unknown> {
  const state = callOf(run, 'get_state').result as { state: Record<string, unknown> };
  return state.state.Account as Record<string, unknown>;
}

/** The labels the session reported, from the first `status`. */
export const LABELS = (callOf(DEFAULT, 'status').result as { labelledPods: string[] }).labelledPods;

/** The release the capture was made with, as the site names a version (`0.1 alpha`). */
function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The figures the article's sentences read (`<Fact name="aiapp.firstPayMs" />`). */
export const FACTS: Record<string, string> = {
  eventCount: inWords(EVENT_COUNT),
  firstPayMs: inWords(FIRST_PAY.msSinceSessionStart),
  secondPayMs: inWords(SECOND_PAY.msSinceSessionStart),
  proceedMs: inWords(PROCEED.msSinceSessionStart),
  quoteFetchMs: inWords(QUOTE_FETCH.msSinceSessionStart),
  quoteArrivedMs: inWords(QUOTE_SUCCESS.msSinceSessionStart),
  canaryDefault: inWords(canaryLines(DEFAULT)),
  canaryPath: canaryPaths(DEFAULT)[0] ?? '',
  release: releaseLabel(CAPTURE.capturedWith.release),
  zustand: CAPTURE.capturedWith.libraries.zustand,
  toolkit: CAPTURE.capturedWith.libraries['@reduxjs/toolkit'],
  xstate: CAPTURE.capturedWith.libraries.xstate,
  query: CAPTURE.capturedWith.libraries['@tanstack/query-core'],
  node: CAPTURE.capturedWith.node,
};
