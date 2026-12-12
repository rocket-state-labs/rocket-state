import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "AI-Powered Debugging for TanStack Query", as its capture tells it: the same click
 * on "Reserve one" in five runs of the shop. A mistyped key (`typo`), the same under TanStack's
 * default staleTime with a window that regains focus (`defaultStale`), a server whose first read
 * after a write answers the old count (`lagging`), a refusal (`soldOut`) and the fix (`fixed`).
 * The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
const RUNS = CAPTURE.runs;

/** An event of the adapter, with the fields it adds. */
export interface CacheEvent extends CapturedEvent {
  origin?: string;
  action?: { type: string; matched?: number; mutationId?: number; mutationKey?: string[] };
}

/** The events each `wait_for_event` call of a run returned. */
export function waitsOf(run: CapturedRun): CacheEvent[][] {
  return run.calls.filter((call) => call.tool === 'wait_for_event').map((call) => (call.result as { events: CacheEvent[] }).events);
}

export const STOCK_TYPE = 'tanstackQuery/Queries ["stock"]';

/** Which lane of the cache an event is on: the calls, the stock query, or the mutations. */
export type Lane = 'calls' | 'stock' | 'mutations';

export function laneOf(event: CacheEvent): Lane {
  if (event.type === STOCK_TYPE) return 'stock';
  if (event.type.endsWith(' calls')) return 'calls';
  return 'mutations';
}

/** An event in a word or two: `invalidateQueries matched: 0`, `success`, `fetch`. */
export function wordsOf(event: CacheEvent): string {
  const type = event.action?.type ?? '';
  if (event.action?.matched !== undefined) return `${type} matched: ${event.action.matched}`;
  return type;
}

/** Whether a stock success changed the count. */
export function changedCount(event: CacheEvent): { before: unknown; after: unknown } | undefined {
  const change = (event.changes ?? []).find((candidate) => /\.data\.fuelCells$/.test(candidate.path));
  return change === undefined ? undefined : { before: change.before, after: change.after };
}

/** The badge after the click, and after the focus where there was one: `12`, `11`. */
export function badgeOf(run: CapturedRun, line = 1): string {
  return /stock: (\d+)/.exec(run.screen[line] ?? '')?.[1] ?? '';
}

export const [TYPO] = waitsOf(RUNS.typo);
export const [, REFOCUSED] = waitsOf(RUNS.defaultStale);
export const [LAGGING] = waitsOf(RUNS.lagging);
export const [SOLD_OUT] = waitsOf(RUNS.soldOut);
export const [FIXED] = waitsOf(RUNS.fixed);
export { RUNS };

const pending = TYPO.find((event) => event.action?.type === 'pending');
const typoCall = TYPO.find((event) => laneOf(event) === 'calls');
const laggingFetch = LAGGING.find((event) => event.type === STOCK_TYPE && event.action?.type === 'fetch');
const soldOutError = SOLD_OUT.find((event) => event.action?.type === 'error');
const refusal = String((soldOutError?.changes ?? []).find((change) => change.path.endsWith('.error'))?.after ?? '');

/** The figures the article's sentences read (`<Fact name="tanstackDebug.laggingFetchMs" />`). */
export const FACTS: Record<string, string> = {
  query: CAPTURE.capturedWith.libraries['@tanstack/react-query'] ?? '',
  react: CAPTURE.capturedWith.libraries.react ?? '',
  pendingMs: inWords(pending?.msSinceSessionStart ?? 0),
  typoMs: inWords(typoCall?.msSinceSessionStart ?? 0),
  laggingFetchMs: inWords(laggingFetch?.msSinceSessionStart ?? 0),
  refusal,
  refusalMessage: refusal.replace(/^Error: /, ''),
  fixedScreen: (RUNS.fixed.screen[1] ?? '').replace(/^screen after the click: /, ''),
};
