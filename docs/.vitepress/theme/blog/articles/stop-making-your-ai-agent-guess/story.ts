import capture from './captured/capture.json' with { type: 'json' };
import { callOf, inWords, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "Stop Making Your AI Coding Agent Guess", as its capture tells it: an order summary
 * whose total stays put when the shopper ticks "Express shipping" (`app`), and the same page with
 * the missing dependency added (`fixed`). The cover, the visuals and the figures are read here.
 */
export const CAPTURE = capture as unknown as Capture;
export const APP: CapturedRun = CAPTURE.runs.app;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;

/** An event of the unfiltered list: what it named, and the paths it changed. */
export type ListedEvent = CapturedEvent & { changed: string[] };

/** Every event since the cursor, paths only (the first `list_events` call). */
export function allEventsOf(run: CapturedRun): ListedEvent[] {
  const call = run.calls.find((candidate) => candidate.tool === 'list_events' && candidate.args.path === undefined);
  return (call?.result as { events: ListedEvent[] }).events;
}

/** Only the events that touched `Order.express`, with before and after (the second `list_events` call). */
export function expressEventsOf(run: CapturedRun): CapturedEvent[] {
  const call = run.calls.find((candidate) => candidate.tool === 'list_events' && candidate.args.path !== undefined);
  return (call?.result as { events: CapturedEvent[] }).events;
}

/** The total the page showed before the clicks and after them. */
export function totalsOf(run: CapturedRun): { before: string; after: string } {
  const lines = run.screen.map((line) => line.replace(/^screen: /, ''));
  return { before: lines[0], after: lines[lines.length - 1] };
}

/** The values `get_state` returned for the two paths the total is worked out from. */
export const STATE = (callOf(APP, 'get_state').result as { values: { 'Order.quantity': number; 'Order.express': boolean } }).values;
export const EVENTS = allEventsOf(APP);
export const EXPRESS = expressEventsOf(APP)[0];
export const EXPRESS_FIXED = expressEventsOf(FIXED)[0];
export const EXPRESS_CHANGE = (EXPRESS.changes ?? [])[0] as { path: string; before: boolean; after: boolean };
export const TOTALS = totalsOf(APP);
export const FIXED_TOTALS = totalsOf(FIXED);

/** A total without its word: `$80.00`. */
const amountOf = (total: string) => total.replace(/^Total /, '');

/** The figures the article's sentences read (`<Fact name="guess.stuckTotal" />`). */
export const FACTS: Record<string, string> = {
  stuckTotal: TOTALS.after,
  stuckAmount: amountOf(TOTALS.after),
  dueTotal: FIXED_TOTALS.after,
  dueAmount: amountOf(FIXED_TOTALS.after),
  eventCount: inWords(EVENTS.length),
  quantity: inWords(STATE['Order.quantity']),
};
