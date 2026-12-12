import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture, type CapturedCall, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Give AI Coding Agents Application Context Without Stuffing Their Context
 * Windows", as its capture tells it: one question about one click asked in every way from wide to
 * narrow (`measure`), the shop left running after the click with the noisy store reported
 * (`noisy`) and left out in the app (`except`), and a store made to be cut (`limits`), whose
 * replies say where the server cuts. The size of a reply is the length of the text the server
 * sends, which is its result written as JSON with one space of indent (`createToolReply`); the
 * defaults the server does not state in a reply are read from its source, in `figures.ts`, which
 * the cover (drawn in Node, without the site's aliases) does not import.
 */
export const CAPTURE = capture as unknown as Capture;
export const MEASURE: CapturedRun = CAPTURE.runs.measure;
export const NOISY: CapturedRun = CAPTURE.runs.noisy;
export const EXCEPT: CapturedRun = CAPTURE.runs.except;
export const LIMITS: CapturedRun = CAPTURE.runs.limits;

/** The size of a reply, in characters, as the client receives it. */
export function sizeOf(call: CapturedCall): number {
  return typeof call.result === 'string' ? call.result.length : JSON.stringify(call.result, null, 1).length;
}

/** The first call of a tool in a run whose arguments match. */
export function callWhere(run: CapturedRun, tool: string, matches: (args: Record<string, unknown>) => boolean = () => true): CapturedCall {
  const call = run.calls.find((candidate) => candidate.tool === tool && matches(candidate.args));
  if (call === undefined) throw new Error(`The run "${run.name}" made no such ${tool} call`);
  return call;
}

const hasNo = (args: Record<string, unknown>, ...names: string[]) => names.every((name) => !(name in args));

/** The calls the article sizes, by what they asked. */
export const CALLS = {
  stateShop: callWhere(MEASURE, 'get_state', (args) => args.path === 'Shop' && hasNo(args, 'depth', 'maxChars')),
  stateAll: callWhere(MEASURE, 'get_state', (args) => hasNo(args, 'path', 'paths')),
  stateShopSmall: callWhere(MEASURE, 'get_state', (args) => args.maxChars === 2000),
  findEverywhere: callWhere(MEASURE, 'find_in_state', (args) => hasNo(args, 'path')),
  stateShopDepth1: callWhere(MEASURE, 'get_state', (args) => args.depth === 1),
  stateCart: callWhere(MEASURE, 'get_state', (args) => args.path === 'Shop.cart'),
  statePaths: callWhere(MEASURE, 'get_state', (args) => Array.isArray(args.paths)),
  findInCart: callWhere(MEASURE, 'find_in_state', (args) => args.path === 'Shop.cart'),
  eventWithValue: callWhere(MEASURE, 'get_event', (args) => args.include === 'value'),
  waitAll: callWhere(MEASURE, 'wait_for_event', (args) => hasNo(args, 'label', 'path', 'except')),
  waitExcept: callWhere(MEASURE, 'wait_for_event', (args) => 'except' in args),
  waitLabel: callWhere(MEASURE, 'wait_for_event', (args) => args.label === 'Shop'),
  waitPath: callWhere(MEASURE, 'wait_for_event', (args) => args.path === 'Shop.cart' && args.detail === 'changes'),
  waitPathOnly: callWhere(MEASURE, 'wait_for_event', (args) => args.path === 'Shop.cart' && !('detail' in args)),
};
export type SizedCall = keyof typeof CALLS;
export const SIZES = Object.fromEntries(Object.entries(CALLS).map(([name, call]) => [name, sizeOf(call)])) as Record<SizedCall, number>;

/** The whole state as JSON, for scale: printed by the run, never a reply. */
export const WHOLE_STATE = Number(/(\d+) characters/.exec(MEASURE.screen.find((line) => line.startsWith('whole state')) ?? '')?.[1] ?? 0);

/** The first page of events after the click's cursor, with no filter. */
const page = CALLS.waitAll.result as { events: CapturedEvent[]; hasMore?: boolean };
export const PAGE_EVENTS = page.events;
export const PAGE_HAS_MORE = page.hasMore === true;
export const CLICK_INDEX = page.events.findIndex((event) => event.type === 'zustand/Shop');
export const CLOCK_TICKS = page.events.filter((event) => event.type === 'zustand/Clock').length;
export const CLICK_EVENT = page.events[CLICK_INDEX];

/** The two buffer runs: what the server held after the shop ran on, and what the cart query found. */
interface BufferReading {
  held: number;
  dropped: number;
  limit: number;
  shopEvents: number;
  notReporting: string[];
  clockReports: number;
  ranMs: number;
}
function bufferOf(run: CapturedRun): BufferReading {
  const statuses = run.calls.filter((call) => call.tool === 'status');
  const status = statuses[statuses.length - 1].result as {
    eventsHeld: number;
    eventsDroppedOverLimit: number;
    eventLimit: number;
    notReporting?: string[];
    labels: Array<{ label: string; events: number }>;
  };
  const listed = callWhere(run, 'list_events').result as { events: CapturedEvent[] };
  return {
    held: status.eventsHeld,
    dropped: status.eventsDroppedOverLimit,
    limit: status.eventLimit,
    shopEvents: listed.events.length,
    notReporting: status.notReporting ?? [],
    clockReports: status.labels.find((entry) => entry.label === 'Clock')?.events ?? 0,
    ranMs: Number(/ran (\d+) ms/.exec(run.screen.join('\n'))?.[1] ?? 0),
  };
}
export const NOISY_BUFFER = bufferOf(NOISY);
export const EXCEPT_BUFFER = bufferOf(EXCEPT);

/** Where the server cuts, as the store made to be cut came back. */
const probe = (callWhere(LIMITS, 'get_state', (args) => args.path === 'Probe' && !('maxChars' in args)).result as {
  state: { many: unknown[]; wide: Record<string, unknown>; long: string };
}).state;
export const shownItems = probe.many.filter((item) => typeof item === 'number').length;
export const shownKeys = Object.keys(probe.wide).filter((key) => key !== '…').length;
export const shownText = probe.long.indexOf('…');
export const maxCharsRange = /from (\d+) to (\d+)/.exec(String(callWhere(LIMITS, 'get_state', (args) => args.maxChars === 1).result)) ?? [];
export const mostPaths = /at most (\d+) paths/.exec(String(callWhere(LIMITS, 'get_state', (args) => Array.isArray(args.paths)).result))?.[1] ?? '';

