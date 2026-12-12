import capture from './captured/capture.json' with { type: 'json' };
import { callOf, inWords, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "The End of Blind Debugging", as its capture tells it: a checkout whose one click
 * on "Place order" writes two orders (`before`), and the same page with the button's handler
 * removed (`fixed`). The cover, the visuals and the figures are read here.
 */
export const CAPTURE = capture as unknown as Capture;
export const BEFORE: CapturedRun = CAPTURE.runs.before;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;

/** The events a run's `wait_for_event` call returned: the click's writes. */
export function writesOf(run: CapturedRun): CapturedEvent[] {
  return (callOf(run, 'wait_for_event').result as { events: CapturedEvent[] }).events;
}

/** The orders the store held at the end of a run, as `get_state` returned them. */
export function ordersOf(run: CapturedRun): Array<{ id: number; total: number }> {
  return (callOf(run, 'get_state').result as { state: { orders: Array<{ id: number; total: number }> } }).state.orders;
}

/** The page's lines, without the `screen: ` the demo puts before each: before the click, after it, and how many confirmations it showed. */
export function screenOf(run: CapturedRun): string[] {
  return run.screen.map((line) => line.replace(/^screen: /, ''));
}

export const WRITES = writesOf(BEFORE);
export const FIXED_WRITES = writesOf(FIXED);
export const ORDERS = ordersOf(BEFORE);
export const SCREEN = screenOf(BEFORE);

/** The figures the article's sentences read (`<Fact name="eob.writeGap" />`). */
export const FACTS: Record<string, string> = {
  writeCount: inWords(WRITES.length),
  writeGap: inWords(WRITES[WRITES.length - 1].msSinceSessionStart - WRITES[0].msSinceSessionStart),
  ordersBefore: inWords(ORDERS.length),
  fixedWrites: inWords(FIXED_WRITES.length),
  screenBefore: SCREEN[0],
  screenAfter: SCREEN[1],
};
