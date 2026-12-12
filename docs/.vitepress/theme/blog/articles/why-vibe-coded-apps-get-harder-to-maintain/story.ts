import capture from './captured/capture.json' with { type: 'json' };
import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire.ts';
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "Why Vibe-Coded Apps Become Harder to Maintain as They Grow", as its capture tells
 * it: a shopper on a checkout that keeps copies of the cart's sums (`evidence-before`), the same
 * with its Checkout store unlabelled (`evidence-unlabelled`), after the repair (`evidence-after`),
 * and on Rocket State's own engine (`pods`). The cover, the visuals and the figures read it here.
 */
export const CAPTURE = capture as unknown as Capture;
export const BEFORE: CapturedRun = CAPTURE.runs['evidence-before'];
export const AFTER: CapturedRun = CAPTURE.runs['evidence-after'];
const UNLABELLED: CapturedRun = CAPTURE.runs['evidence-unlabelled'];
const PODS: CapturedRun = CAPTURE.runs.pods;

/** The results of a run's calls of one tool, in order. */
export function resultsOf<Result>(run: CapturedRun, tool: string): Result[] {
  return run.calls.filter((call) => call.tool === tool).map((call) => call.result as Result);
}

interface Waited {
  events: CapturedEvent[];
  timedOut: boolean;
  notMatching?: string;
}

/** What the shopper's last step printed: the panel's total and the one worked out on paper. */
export function lastStep(run: CapturedRun): { panel: string; byHand: string } {
  const line = run.screen[run.screen.length - 1] ?? '';
  const found = /panel shows (\$[\d.]+)\s+by hand (\$[\d.]+)/.exec(line);
  return { panel: found?.[1] ?? '', byHand: found?.[2] ?? '' };
}

export const [ANY_STORE, CHECKOUT_ONLY] = resultsOf<Waited>(BEFORE, 'wait_for_event');
export const [CLICK] = ANY_STORE.events;
export const [AFTER_ANY, AFTER_CHECKOUT] = resultsOf<Waited>(AFTER, 'wait_for_event');
export const CHECKOUT_BEFORE = resultsOf<{ state: Record<string, unknown> }>(BEFORE, 'get_state')[0].state;
export const CHECKOUT_AFTER = resultsOf<{ state: Record<string, unknown> }>(AFTER, 'get_state')[0].state;
export const FOUND_BEFORE = resultsOf<{ matches: Array<{ path: string; value: unknown }> }>(BEFORE, 'find_in_state')[0].matches;
export const FOUND_AFTER = resultsOf<{ matches: unknown[] }>(AFTER, 'find_in_state')[0].matches;
const unlabelledStatus = resultsOf<{ labels: Array<{ label: string }> }>(UNLABELLED, 'status')[0];
const unlabelledAnswer = resultsOf<string>(UNLABELLED, 'get_state')[0];
export const POD_EVENTS = resultsOf<Waited>(PODS, 'wait_for_event')[0].events as Array<CapturedEvent & { origin?: string; triggeredBy?: string[] }>;

/** The values a capture holds, without the store's functions. */
export function valuesOf(state: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(state).filter(([, value]) => (value as { __type?: string } | null)?.__type !== 'Function'));
}

const cents = (dollars: string) => Math.round(Number(dollars.replace('$', '')) * 100);
const before = lastStep(BEFORE);
const summary = POD_EVENTS.find((event) => event.type.startsWith('computedPod/'));
const summaryTotal = summary?.changes?.find((change) => change.path.endsWith('.total'));
const summarySubtotal = summary?.changes?.find((change) => change.path.endsWith('.subtotal'));
const testScreen = CAPTURE.runs.tests.screen;
const testsAfter = testScreen.slice(testScreen.findIndex((line) => line.includes('shop-after')));
const testsBefore = testScreen.slice(0, testScreen.findIndex((line) => line.includes('shop-after')));
const countOf = (lines: string[], name: string) => (lines.find((line) => line.startsWith(`ℹ ${name} `)) ?? '').replace(`ℹ ${name} `, '');

/** The items the cart held when the state was read, and what the shopper's steps say they cost. */
export const ITEM_COUNT = (resultsOf<{ state: { Cart: { items: unknown[] } } }>(BEFORE, 'get_state')[1].state.Cart.items ?? []).length;
export const PRICES = BEFORE.screen
  .map((line) => /^shopper adds an? ([\w ]+?) \((\$[\d.]+)\)/.exec(line))
  .filter((found) => found !== null)
  .map((found) => ({ name: found[1], price: found[2] }));

/** The figures the article's sentences read (`<Fact name="drift.panel" />`). */
export const FACTS: Record<string, string> = {
  panel: before.panel,
  byHand: before.byHand,
  short: `$${((cents(before.byHand) - cents(before.panel)) / 100).toFixed(2)}`,
  panelAfter: lastStep(AFTER).panel,
  checkoutSubtotal: String(CHECKOUT_BEFORE.subtotal),
  checkoutTotal: String(CHECKOUT_BEFORE.total),
  itemsSum: Number(summarySubtotal?.after).toLocaleString('en-US'),
  unlabelledLabels: unlabelledStatus.labels.map((entry) => entry.label).join(', '),
  unlabelledAnswer: unlabelledAnswer,
  testsAfterPassed: countOf(testsAfter, 'pass'),
  testsBeforePassed: countOf(testsBefore, 'pass'),
  testsBeforeTotal: countOf(testsBefore, 'tests'),
  host: DEFAULT_MCP_HOST,
  podEvents: String(POD_EVENTS.length),
  podOrigin: POD_EVENTS[0]?.origin ?? '',
  podPath: POD_EVENTS[0]?.changes?.[0]?.path ?? '',
  podBefore: String(POD_EVENTS[0]?.changes?.[0]?.before),
  podAfter: String(POD_EVENTS[0]?.changes?.[0]?.after),
  summaryType: summary?.type ?? '',
  summaryTriggeredBy: JSON.stringify(summary?.triggeredBy ?? []),
  summaryTotalBefore: String(summaryTotal?.before),
  summaryTotalAfter: String(summaryTotal?.after),
  panelSatellite: POD_EVENTS[2]?.type ?? '',
  panelTriggeredBy: (POD_EVENTS[2]?.triggeredBy ?? []).join(', '),
  zustand: CAPTURE.capturedWith.libraries.zustand,
};
