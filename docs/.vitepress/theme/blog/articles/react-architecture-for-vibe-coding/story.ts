import capture from './captured/capture.json' with { type: 'json' };
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "The Best React Architecture for Vibe Coding", as its capture tells it: the slice
 * rendered in jsdom with its catalog request answered (`ok`) or refused with a 503 (`fail`), the
 * same slice on Zustand and TanStack Query (`alt`), what rendered (`renders`), the bundles
 * (`production`), writes from outside (`negative`) and the tests (`tests`).
 */
export const CAPTURE = capture as unknown as Capture;
const OK: CapturedRun = CAPTURE.runs.ok;
const FAIL: CapturedRun = CAPTURE.runs.fail;

export type SliceEvent = CapturedEvent & {
  origin?: string;
  triggeredBy?: string[];
  action?: { type?: string; status?: string };
};

export function resultsOf<Result>(run: CapturedRun, tool: string): Result[] {
  return run.calls.filter((call) => call.tool === tool).map((call) => call.result as Result);
}

/** The catalog's events once its request has finished, and the two clicks' events. */
export const CATALOG_EVENTS = resultsOf<{ events: SliceEvent[] }>(OK, 'list_events')[1].events;
export const FIRST_ADD = resultsOf<{ events: SliceEvent[] }>(OK, 'wait_for_event')[0].events;
export const SECOND_ADD = resultsOf<{ events: SliceEvent[] }>(OK, 'wait_for_event')[1].events;
export const OK_RUN = OK;

/** The badge and the total the screen showed: `Cart (2)`, `$80.00`. */
function screenOf(line: string): { badge: string; total: string } {
  return { badge: /Cart \(\d+\)/.exec(line)?.[0] ?? '', total: /Total: (\$[\d.]+)/.exec(line)?.[1] ?? '' };
}
export const SCREEN_AFTER = screenOf(OK.screen.find((line) => line.startsWith('screen after the second click')) ?? '');
export const SCREEN_BEFORE_CLICKS = screenOf(OK.screen.find((line) => line.startsWith('screen after the catalog')) ?? '');

export const changeOf = (event: SliceEvent | undefined, path: string) => event?.changes?.find((change) => change.path === path);
const countEvent = SECOND_ADD.find((event) => event.type === 'computedPod/Item count');
const totalEvent = SECOND_ADD.find((event) => event.type === 'computedPod/Cart total');
const dollars = (cents: unknown) => `$${(Number(cents) / 100).toFixed(2)}`;
/** What the badge and the total showed after the first click: the values the second click's events start from. */
export const SCREEN_AFTER_FIRST = {
  badge: `Cart (${String(changeOf(countEvent, 'Item count')?.before)})`,
  total: dollars(changeOf(totalEvent, 'Cart total')?.before),
};

/** The render counts: one row a step, a count a piece. */
export interface RenderRow {
  step: string;
  ProductList: number;
  CartBadge: number;
  CartPanel: number;
  CartTotal: number;
}
export const RENDERS: RenderRow[] = CAPTURE.runs.renders.screen
  .filter((line) => line.startsWith('{'))
  .map((line) => JSON.parse(line) as RenderRow);

/** The bundles, as the production run found them. */
export interface Bundle {
  mode: string;
  minify: boolean;
  serverAddress: boolean;
  sender: boolean;
  bridge: boolean;
  deadBranch: boolean;
  podLabels: boolean;
}
export const BUNDLES: Bundle[] = CAPTURE.runs.production.screen
  .filter((line) => line.startsWith('{'))
  .map((line) => JSON.parse(line) as Bundle);

const failCatalog = resultsOf<{ events: SliceEvent[] }>(FAIL, 'list_events')[1].events;
const failError = changeOf(failCatalog[failCatalog.length - 1], 'Catalog.error')?.after as { value?: string } | undefined;
const failState = resultsOf<{ values: { Catalog: { isReady: boolean } }; notFound: Record<string, string> }>(FAIL, 'get_state')[0];
const failStatus = resultsOf<{ errorEvents: number }>(FAIL, 'status');
const signedIn = resultsOf<{ state: { accessToken: unknown } }>(OK, 'get_state')[1]?.state;
const found = resultsOf<{ matches: unknown[] }>(OK, 'find_in_state')[0];
const testLine = (name: string) =>
  (CAPTURE.runs.tests.screen.find((line) => line.startsWith(`ℹ ${name} `)) ?? '').replace(`ℹ ${name} `, '');
export const ALT_EVENTS = resultsOf<{ events: SliceEvent[] }>(CAPTURE.runs.alt, 'wait_for_event')[0].events;

/** The figures the article's sentences read (`<Fact name="arch.tests" />`). */
export const FACTS: Record<string, string> = {
  tests: testLine('tests'),
  passed: testLine('pass'),
  failError: failError?.value ?? '',
  failReady: String(failState.values.Catalog.isReady),
  failErrorEvents: String(failStatus[failStatus.length - 1]?.errorEvents),
  failCartMissing: failState.notFound.Cart ?? '',
  accessToken: JSON.stringify(signedIn?.accessToken),
  tokenMatches: String(found.matches.length),
  badgeAfter: SCREEN_AFTER.badge,
  totalAfter: SCREEN_AFTER.total,
  react: CAPTURE.capturedWith.libraries.react,
  release: CAPTURE.capturedWith.release,
};
