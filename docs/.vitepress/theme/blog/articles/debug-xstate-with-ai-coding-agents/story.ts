import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Debug XState State Machines With AI Coding Agents", as its capture tells
 * it: the checkout machine and the checkout store in one session (`both`), the app again with the
 * fixed machine (`fixed`), and the transition tests on the original and the fixed code (`tests`).
 * The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const BOTH: CapturedRun = CAPTURE.runs.both;
export const FIXED_RUN: CapturedRun = CAPTURE.runs.fixed;

/** An event of the adapter, with the action XState processed. */
export interface MachineEvent extends CapturedEvent {
  action?: { type: string; amountPaid?: number; paymentId?: string; item?: string; price?: number };
}

function eventsOf(run: CapturedRun): MachineEvent[] {
  return (run.calls.find((call) => call.tool === 'wait_for_event')?.result as { events: MachineEvent[] }).events;
}

export interface MachineState {
  value: string;
  status: string;
  handles: string[];
  context: { items: string[]; total: number };
}

export interface StoreState {
  status: string;
  context: { items: string[]; total: number; orderStatus: string };
}

const values = (BOTH.calls.find((call) => call.tool === 'get_state')?.result as { values: Record<string, unknown> }).values;
export const MACHINE = values.Checkout as MachineState;
export const STORE = values['Checkout store'] as StoreState;
export const STATUS = BOTH.calls.find((call) => call.tool === 'status')?.result as { cursor: string; labels: Array<{ label: string; source: string }> };
export const GET_ARGS = BOTH.calls.find((call) => call.tool === 'get_state')?.args ?? {};
export const WAIT_ARGS = BOTH.calls.find((call) => call.tool === 'wait_for_event')?.args ?? {};

export const MACHINE_EVENTS = eventsOf(BOTH).filter((event) => event.type === 'xstate/Checkout');
export const STORE_EVENTS = eventsOf(BOTH).filter((event) => event.type === 'xstateStore/Checkout store');

const byAction = (events: MachineEvent[], type: string) => events.find((event) => event.action?.type === type) as MachineEvent;
export const ADD = byAction(MACHINE_EVENTS, 'ADD');
export const CHECKOUT = byAction(MACHINE_EVENTS, 'CHECKOUT');
export const PAYMENT = byAction(MACHINE_EVENTS, 'PAYMENT_SUCCEEDED');
export const MISSPELLED = byAction(MACHINE_EVENTS, 'PAYMENT_SUCCESS');
export const STORE_REFUSED = byAction(STORE_EVENTS, 'paymentSucceeded');
export const STORE_MISSPELLED = STORE_EVENTS[STORE_EVENTS.length - 1];
export const FIXED_PAYMENT = byAction(eventsOf(FIXED_RUN), 'PAYMENT_SUCCEEDED');

/** The tests' summary lines, by their heading: `ℹ pass 1`, `ℹ fail 1`. */
function testsOf(heading: string): { pass: string; fail: string; actual: string; expected: string } {
  const lines = CAPTURE.runs.tests.screen;
  const start = lines.indexOf(`== ${heading}`);
  const next = lines.findIndex((line, index) => index > start && line.startsWith('== '));
  const section = lines.slice(start, next === -1 ? undefined : next);
  const find = (pattern: RegExp) => section.map((line) => pattern.exec(line)?.[1]).find((found) => found !== undefined) ?? '';
  return { pass: find(/^ℹ pass (\d+)/), fail: find(/^ℹ fail (\d+)/), actual: find(/actual: (.+),$/), expected: find(/expected: (.+),$/) };
}

export const TESTS_ORIGINAL = testsOf('machine, original');

/** The figures the article's sentences read (`<Fact name="xstateDebug.amountPaid" />`). */
export const FACTS: Record<string, string> = {
  xstate: CAPTURE.capturedWith.libraries.xstate ?? '',
  store: CAPTURE.capturedWith.libraries['@xstate/store'] ?? '',
  release: CAPTURE.capturedWith.release,
  node: CAPTURE.capturedWith.node,
  amountPaid: String(PAYMENT.action?.amountPaid ?? ''),
  total: String(MACHINE.context.total),
  storeRefusedId: String(STORE_REFUSED.id),
  storeMisspelledId: String(STORE_MISSPELLED.id),
  storeMisspelledType: STORE_MISSPELLED.action?.type ?? '',
  testActual: TESTS_ORIGINAL.actual,
  testExpected: TESTS_ORIGINAL.expected,
  paymentMs: inWords(PAYMENT.msSinceSessionStart),
};
