import capture from './captured/capture.json' with { type: 'json' };
import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire.ts';
import { callOf, type Capture, type CapturedChange, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "The Complete Guide to Debugging Vibe-Coded Applications", as its capture tells
 * it: one click on "Add Fuel cell to cart" by a shopper who has not signed in, in the shop as it
 * was (`before`) and after the fix (`fixed`), and four variations for the other side of the fork.
 * The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const BEFORE: CapturedRun = CAPTURE.runs.before;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;

/** The events a run's first (or nth) `wait_for_event` returned. */
export function waitedFor(run: CapturedRun, index = 0): { events: CapturedEvent[]; timedOut: boolean; args: Record<string, unknown> } {
  const call = run.calls.filter((candidate) => candidate.tool === 'wait_for_event')[index];
  if (call === undefined) throw new Error(`The run "${run.name}" made no wait_for_event call ${index + 1}`);
  const result = call.result as { events: CapturedEvent[]; timedOut: boolean };
  return { events: result.events, timedOut: result.timedOut, args: call.args };
}

/** What the screen showed after the click: the badge and the cart panel. */
export function screenAfter(run: CapturedRun): { badge: string; panel: string } {
  const line = run.screen.find((candidate) => candidate.startsWith('after the click: ')) ?? '';
  const found = /badge "([^"]*)", cart panel "([^"]*)"/.exec(line);
  return { badge: found?.[1] ?? '', panel: found?.[2] ?? '' };
}

/** The last screen line of a variation, without its `screen: ` mark. */
function lastScreen(run: CapturedRun): string {
  return (run.screen[run.screen.length - 1] ?? '').replace(/^screen: /, '');
}

export const STATUS = callOf(BEFORE, 'status').result as { connected: boolean; app: string; eventsHeld: number };
export const STATE_BEFORE = (callOf(BEFORE, 'get_state').result as { state: { items: unknown[]; total: number } }).state;
export const [FIXED_EVENT] = waitedFor(FIXED).events;

function changeAt(event: CapturedEvent | undefined, path: string): CapturedChange | undefined {
  return event?.changes?.find((change) => change.path === path);
}

const fixedTotal = changeAt(FIXED_EVENT, 'Cart.total');
const [textPriceEvent] = waitedFor(CAPTURE.runs['text-price']).events;
const [copiedEvent] = waitedFor(CAPTURE.runs['usestate-mutation'], 1).events;
const ownStoreEvents = waitedFor(CAPTURE.runs['own-store']).events;

/** The figures the article's sentences read (`<Fact name="debug.eventsHeld" />`). */
export const FACTS: Record<string, string> = {
  host: DEFAULT_MCP_HOST,
  eventsHeld: String(STATUS.eventsHeld),
  badgeBefore: screenAfter(BEFORE).badge,
  panelBefore: screenAfter(BEFORE).panel,
  badgeFixed: screenAfter(FIXED).badge,
  panelFixed: screenAfter(FIXED).panel,
  fixedType: FIXED_EVENT?.type ?? '',
  totalBefore: String(fixedTotal?.before ?? ''),
  totalAfter: String(fixedTotal?.after ?? ''),
  reduxScreen: /Cart \(\d+\)/.exec(lastScreen(CAPTURE.runs['redux-mutation']))?.[0] ?? '',
  textPriceAfter: JSON.stringify(changeAt(textPriceEvent, 'Cart.total')?.after),
  textPriceScreen: /\$\S+$/.exec(lastScreen(CAPTURE.runs['text-price']))?.[0] ?? '',
  useStateScreen: /Buggy cart: \d+/.exec(CAPTURE.runs['usestate-mutation'].screen[0] ?? '')?.[0] ?? '',
  copiedOrigin: JSON.stringify((copiedEvent as (CapturedEvent & { origin?: string }) | undefined)?.origin ?? ''),
  ownStoreType: ownStoreEvents[0]?.type ?? '',
  ownStorePath: ownStoreEvents[0]?.changes?.[0]?.path ?? '',
  broadcastType: ownStoreEvents[1]?.type ?? '',
  react: CAPTURE.capturedWith.libraries.react,
  zustand: CAPTURE.capturedWith.libraries.zustand,
};
