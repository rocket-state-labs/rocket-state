import capture from './captured/capture.json' with { type: 'json' };
import { compactJson } from '../../visuals/compactJson.ts';
import { inWords, shown, type Capture, type CapturedCall, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Connect Redux to Claude Code, Cursor and Other AI Coding Agents", as its
 * capture tells it: the cart's one event (`cart`), what a sign-in and a token refresh leave in
 * the report (`secrets`), the reporter before and after a middleware that refuses an action
 * (`placement`), plain Redux (`legacy`), two stores under one label (`twoStores`) and what a
 * production bundle holds (`production`). The cover, the visuals and the figures read it here.
 */
export const CAPTURE = capture as unknown as Capture;
const RUNS = CAPTURE.runs;

/** Every call of a tool in a run, in order. */
export function callsOf(run: CapturedRun, tool: string): CapturedCall[] {
  return run.calls.filter((call) => call.tool === tool);
}

/** An event as the server returned it, with the fields a Redux event may add. */
export interface ReduxEvent extends CapturedEvent {
  action?: { type: string; payload?: unknown; productId?: string };
  changedInPlace?: boolean;
}

/** The events a call returned. */
export function eventsOf(call: CapturedCall | undefined): ReduxEvent[] {
  return ((call?.result as { events?: ReduxEvent[] } | undefined)?.events ?? []) as ReduxEvent[];
}

/** A change as a short line: `+ Shop.cart.items[0] {…}`, `Shop.cart.total 0 → 40`. */
export function changeLine(change: CapturedChange): string {
  if (!('before' in change)) return `+ ${change.path} ${shown(change.after)}`;
  if (!('after' in change)) return `- ${change.path} ${shown(change.before)}`;
  return `${change.path} ${shown(change.before)} → ${shown(change.after)}`;
}

// ----------------------------------------------------------------------------- the cart

const cartStatus = callsOf(RUNS.cart, 'status')[0];
export const CART_STATUS = cartStatus.result as { cursor: string; labels: Array<{ label: string; source: string; events: number }> };
const [cartWait] = callsOf(RUNS.cart, 'wait_for_event');
export const CART_WAIT_ARGS = cartWait.args;
export const [CART_ADDED] = eventsOf(cartWait);

// ----------------------------------------------------------------------- the secrets

const secretWaits = callsOf(RUNS.secrets, 'wait_for_event').map((call) => eventsOf(call)[0]);
export const SIGNED_IN = secretWaits[0];
export const REFRESHED = secretWaits[1];
export const REFRESHED_SANITIZED = secretWaits[3];

// --------------------------------------------------------------------- the placement

const [firstListed, lastListed] = callsOf(RUNS.placement, 'list_events').map(eventsOf);
export const REPORTER_FIRST = firstListed;
export const REPORTER_LAST = lastListed;
export const PLACEMENT_CARTS = (callsOf(RUNS.placement, 'get_state')[0].result as { values: Record<string, { items: string[] }> }).values;

// ------------------------------------------------------------------------ plain Redux

const legacyWaits = callsOf(RUNS.legacy, 'wait_for_event').map(eventsOf);
export const THUNKED = legacyWaits[0];
export const IN_PLACE = legacyWaits[1][0];

// ----------------------------------------------------------------- two stores, production

export const DUPLICATE_WARNING = RUNS.twoStores.screen[0] ?? '';

export interface BundleRow {
  mode: string;
  minify: boolean;
  bytes: number;
  mentionsReporter: boolean;
  mentionsSwitch: boolean;
  mentionsPackage: boolean;
  mentionsServerAddress: boolean;
}

export const BUNDLES: BundleRow[] = RUNS.production.screen.map((line) => JSON.parse(line) as BundleRow);
const [development, , minified] = BUNDLES;

/** The release the capture was made with, as the site names a version: `0.1 alpha`. */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The figures the article's sentences read (`<Fact name="reduxConnect.devBytes" />`). */
export const FACTS: Record<string, string> = {
  release: releaseLabel(CAPTURE.capturedWith.release),
  toolkit: CAPTURE.capturedWith.libraries['@reduxjs/toolkit'] ?? '',
  redux: CAPTURE.capturedWith.libraries.redux ?? '',
  cursor: String(CART_WAIT_ARGS.since ?? ''),
  devBytes: inWords(development.bytes),
  minifiedBytes: inWords(minified.bytes),
  duplicateWarning: DUPLICATE_WARNING,
  sanitizedAction: compactJson(REFRESHED_SANITIZED.action),
};
