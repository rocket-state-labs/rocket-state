import capture from './captured/capture.json' with { type: 'json' };
import { type Capture, type CapturedCall, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "How to Debug Zustand State With AI and MCP", as its capture tells it: the page
 * whose cart exists twice (`twoStores`) and the page with one store (`oneStore`), each clicked in
 * jsdom and read with the server's tools; the test of the symptom run against each
 * (`testTwoStores`, `testOneStore`); and the cases where a store reports no event or no name
 * (`noEvent`). The cover, the visuals and the figures are all read from here.
 */
export const CAPTURE = capture as unknown as Capture;
export const TWO_STORES: CapturedRun = CAPTURE.runs.twoStores;
export const ONE_STORE: CapturedRun = CAPTURE.runs.oneStore;

/** Every call of a tool in a run, in order. */
export function callsOf(run: CapturedRun, tool: string): CapturedCall[] {
  return run.calls.filter((call) => call.tool === tool);
}

/** The events each `wait_for_event` call of a run returned. */
export function waitsOf(run: CapturedRun): CapturedEvent[][] {
  return callsOf(run, 'wait_for_event').map((call) => (call.result as { events: CapturedEvent[] }).events);
}

export interface StatusResult {
  cursor: string;
  unchangedReportsNotStored: number;
  labels: Array<{ label: string; source: string; events: number; msSinceLastChange: number; unchangedRepeats?: string }>;
}

export const FIRST_STATUS = callsOf(TWO_STORES, 'status')[0].result as StatusResult;
export const FIRST_STATUS_FIXED = callsOf(ONE_STORE, 'status')[0].result as StatusResult;
export const CART_LABEL = FIRST_STATUS.labels.find((label) => label.label === 'Cart');
export const [CLICK, CLEAR] = waitsOf(TWO_STORES);
export const CLICK_ARGS = callsOf(TWO_STORES, 'wait_for_event')[0].args;

/** What the screen showed after the click: the header's count and the drawer's heading. */
function screenOf(run: CapturedRun): { badge: string; drawer: string } {
  const line = run.screen.find((candidate) => candidate.startsWith('screen: ')) ?? '';
  const found = /badge (\S+), drawer (Cart \(\d+\))/.exec(line);
  return { badge: found?.[1] ?? '', drawer: found?.[2] ?? '' };
}

export const SCREEN_TWO = screenOf(TWO_STORES);
export const SCREEN_ONE = screenOf(ONE_STORE);

/** The page's console warning, as the run with two stores printed it. */
export const WARNING = (TWO_STORES.screen.find((line) => line.startsWith('console.warn: ')) ?? '').replace(/^console\.warn: /, '');
/** Its first sentence, which the article's table quotes. */
export const WARNING_FIRST = WARNING.slice(0, WARNING.indexOf('.') + 1);

/** The test's result line in each run: `✖ an item ...`, `✔ an item ...`, without its time. */
function resultOf(run: CapturedRun): string {
  return (run.screen.find((line) => /^[✔✖] /.test(line)) ?? '').replace(/ \(\d+(\.\d+)?ms\)$/, '');
}

export const TEST_TWO = resultOf(CAPTURE.runs.testTwoStores);
export const TEST_ONE = resultOf(CAPTURE.runs.testOneStore);

/** The figures the article's sentences read (`<Fact name="zustandDebug.drawerTwo" />`). */
export const FACTS: Record<string, string> = {
  badgeTwo: SCREEN_TWO.badge,
  drawerTwo: SCREEN_TWO.drawer,
  badgeOne: SCREEN_ONE.badge,
  drawerOne: SCREEN_ONE.drawer,
  warning: WARNING_FIRST,
  notStoredTwo: String(FIRST_STATUS.unchangedReportsNotStored),
  notStoredOne: String(FIRST_STATUS_FIXED.unchangedReportsNotStored),
  zustand: CAPTURE.capturedWith.libraries.zustand ?? '',
  react: CAPTURE.capturedWith.libraries.react ?? '',
  node: CAPTURE.capturedWith.node,
  release: CAPTURE.capturedWith.release,
  releaseLabel: CAPTURE.capturedWith.release.replace(/^(\d+\.\d+)\.\d+-([0-9A-Za-z]+).*$/, '$1 $2'),
};
