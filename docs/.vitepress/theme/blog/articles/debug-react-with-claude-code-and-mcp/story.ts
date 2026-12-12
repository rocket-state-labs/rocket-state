import capture from './captured/capture.json' with { type: 'json' };
import recorded from './captured/recorded.json' with { type: 'json' };
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "How to Debug React Applications With Claude Code and MCP". Its session is a real
 * Claude Code session, recorded by hand (`recorded/transcript-before.md` and `-after.md`, copied
 * unchanged; the capture command writes them as `captured/recorded.json` so this module reads them
 * in Node, Vite and esbuild alike). Its script runs (the regression test before and after the fix,
 * and the troubleshooting cases) are `captured/capture.json`. The cover, the visuals and the
 * figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const RECORDED = recorded as { before: string; after: string };
export const { testBefore: TEST_BEFORE, testAfter: TEST_AFTER, trouble: TROUBLE } = CAPTURE.runs;

/** One step of a recorded session: who made the call, the tool, its arguments, what came back. */
export interface RecordedCall {
  /** `browser` (Claude Code's built-in browser tools) or `rocket-state` (the MCP server's). */
  server: string;
  tool: string;
  args: string;
  lines: string[];
}

/** The calls of a recorded transcript, in order: each `> server: tool args` with the lines after it. */
export function callsOf(transcript: string): RecordedCall[] {
  const calls: RecordedCall[] = [];
  let current: RecordedCall | undefined;
  for (const line of transcript.split('\n')) {
    const call = /^> ([\w-]+): (\w+) ?(.*)$/.exec(line);
    if (call !== null) {
      current = { server: call[1], tool: call[2], args: call[3], lines: [] };
      calls.push(current);
    } else if (line.startsWith('#')) {
      current = undefined;
    } else if (current !== undefined && line.trim() !== '') {
      current.lines.push(line);
    }
  }
  return calls;
}

export const BEFORE_CALLS = callsOf(RECORDED.before);
export const AFTER_CALLS = callsOf(RECORDED.after);

/** The JSON a recorded server call returned. */
export function answerOf<Answer>(call: RecordedCall): Answer {
  return JSON.parse(call.lines.join('')) as Answer;
}

/** Every event the recorded `wait_for_event` calls returned, in order. */
export function eventsOf(calls: RecordedCall[]): CapturedEvent[] {
  return calls.filter((call) => call.tool === 'wait_for_event').flatMap((call) => answerOf<{ events: CapturedEvent[] }>(call).events);
}

/** The text of a page line the browser tool read last: `Total $65.00`. */
export function pageLine(calls: RecordedCall[], starts: string): string {
  const pages = calls.filter((call) => call.tool === 'read_page');
  const last = pages[pages.length - 1];
  const line = last?.lines.find((candidate) => candidate.includes(`"${starts}`)) ?? '';
  return /"(.*)"/.exec(line)?.[1] ?? '';
}

/** A change to the total of an event: `[3600, 6500]`. */
export function totalChange(event: CapturedEvent): [number, number] {
  const change = event.changes?.find((candidate) => candidate.path === 'Cart.totalCents');
  return [Number(change?.before ?? 0), Number(change?.after ?? 0)];
}

export const BEFORE_EVENTS = eventsOf(BEFORE_CALLS);
export const AFTER_EVENTS = eventsOf(AFTER_CALLS);
export const BROKE = BEFORE_EVENTS[BEFORE_EVENTS.length - 1];
export const FIXED = AFTER_EVENTS[AFTER_EVENTS.length - 1];
export const TOTAL_BEFORE = pageLine(BEFORE_CALLS, 'Total');
export const TOTAL_AFTER = pageLine(AFTER_CALLS, 'Total');

/** The release the recorded session's page was built with, as its transcript says. */
const sessionRelease = /rocket-state (\d+\.\d+\.\d+(?:-[\w.]+)?)/.exec(RECORDED.before)?.[1] ?? '';

/** A test run's count: `pass 2`. */
function testCount(run: CapturedRun, word: string): string {
  return (run.screen.find((line) => line.startsWith(`ℹ ${word} `)) ?? '').replace(/^ℹ /, '');
}

const troubleWaits = TROUBLE.calls.filter((call) => call.tool === 'wait_for_event').map((call) => call.result as Record<string, unknown>);
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The price of the item an event added to the cart, in cents. */
function priceOf(event: CapturedEvent): number {
  const added = event.changes?.find((change) => change.path.startsWith('Cart.items'))?.after as { priceCents?: number } | undefined;
  return added?.priceCents ?? 0;
}

/** The figures the article's sentences read (`<Fact name="cc.brokeAfter" />`). */
export const FACTS: Record<string, string> = {
  sessionRelease,
  zustand: CAPTURE.capturedWith.libraries.zustand,
  react: CAPTURE.capturedWith.libraries.react,
  brokeBefore: String(totalChange(BROKE)[0]),
  brokeAfter: String(totalChange(BROKE)[1]),
  fixedAfter: String(totalChange(FIXED)[1]),
  totalBefore: TOTAL_BEFORE.replace(/^Total /, ''),
  totalAfter: TOTAL_AFTER.replace(/^Total /, ''),
  rightTotal: dollars(totalChange(FIXED)[1]),
  failed: (TEST_BEFORE.screen.find((line) => / !== /.test(line)) ?? '').trim(),
  passBefore: testCount(TEST_BEFORE, 'pass'),
  passAfter: testCount(TEST_AFTER, 'pass'),
  fuelPrice: dollars(priceOf(BEFORE_EVENTS[0])),
  helmetPrice: dollars(priceOf(BROKE)),
  notMatching: String(troubleWaits[0]?.notMatching ?? ''),
  inPlaceTimedOut: String(troubleWaits[1]?.timedOut ?? ''),
};
