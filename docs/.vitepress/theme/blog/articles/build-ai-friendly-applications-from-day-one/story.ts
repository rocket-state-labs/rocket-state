import capture from './captured/capture.json' with { type: 'json' };
import type { Capture, CapturedEvent, CapturedRun } from '../capture.ts';

/**
 * The story of "How to Build AI-Friendly Applications From Day One", as its capture tells it: a
 * cart built with the five habits (`transcript`), the same cart grown without them (`sprawl`), the
 * same cart in a Zustand store (`zustand`), an app whose timer throws (`crash`, `crash-nohandler`),
 * the tests (`tests`) and the bundles (`bundles`). The cover, the visuals and the figures read it here.
 */
export const CAPTURE = capture as unknown as Capture;

export type CartEvent = CapturedEvent & {
  origin?: string;
  triggeredBy?: string[];
  action?: Record<string, unknown> & { type?: string };
  error?: string;
};

export function resultsOf<Result>(run: CapturedRun, tool: string): Result[] {
  return run.calls.filter((call) => call.tool === tool).map((call) => call.result as Result);
}

const waits = (name: string) => resultsOf<{ events: CartEvent[] }>(CAPTURE.runs[name], 'wait_for_event').map((result) => result.events);

/** The waits of the habits' cart, in the order of the user's actions: checkout, add, add, save, sign in. */
const [REFUSED, , , SAVED, SIGNED_IN] = waits('transcript');
export { REFUSED, SAVED, SIGNED_IN };

/** The sprawl: the first report, the cart page's move, the product page's heart; and what the state held after. */
export const SPRAWL_WAITS = waits('sprawl');
export const SPRAWL_STATE = resultsOf<{ state: { Cart: { lines: string[]; savedForLater: string[] } } }>(CAPTURE.runs.sprawl, 'get_state')[0].state.Cart;

export const ZUSTAND_EVENTS = waits('zustand')[0];
export const ZUSTAND_SAVE = ZUSTAND_EVENTS[ZUSTAND_EVENTS.length - 1];

/** The bundles' counts, development and production. */
export interface BundleCount {
  mode: string;
  events: number;
  address: number;
  redact: number;
  deadBranch: boolean;
}
export const BUNDLES: BundleCount[] = CAPTURE.runs.bundles.screen.filter((line) => line.startsWith('{')).map((line) => JSON.parse(line) as BundleCount);

/** What the tests printed for one file. */
function testsOf(file: string): string[] {
  const screen = CAPTURE.runs.tests.screen;
  const start = screen.indexOf(`# node --test ${file}`);
  const end = screen.findIndex((line, index) => index > start && line.startsWith('# '));
  return screen.slice(start + 1, end === -1 ? undefined : end);
}
const countOf = (lines: string[], name: string) => (lines.find((line) => line.startsWith(`ℹ ${name} `)) ?? '').replace(`ℹ ${name} `, '');
export const TESTS = testsOf('src/cart/state.spec.ts');
const zustandTests = testsOf('zustand/cartStore.spec.ts');

const exitOf = (name: string) => /code (\d+)/.exec(CAPTURE.runs[name].screen.join('\n'))?.[1] ?? '';
const signedIn = (SIGNED_IN[0]?.changes?.[0]?.after ?? {}) as Record<string, unknown>;
const crashEvents = resultsOf<{ events: CartEvent[] }>(CAPTURE.runs['crash-nohandler'], 'list_events')[0].events;
const crashStatus = resultsOf<{ eventsHeld: number }>(CAPTURE.runs['crash-nohandler'], 'status')[0];

/** The figures the article's sentences read (`<Fact name="friendly.saveEvents" />`). */
export const FACTS: Record<string, string> = {
  saveEvents: String(SAVED.length),
  sprawlLines: JSON.stringify(SPRAWL_STATE.lines),
  sprawlSaved: JSON.stringify(SPRAWL_STATE.savedForLater),
  email: String(signedIn.email),
  token: JSON.stringify(signedIn.accessToken),
  testsPassed: countOf(TESTS, 'pass'),
  testsTotal: countOf(TESTS, 'tests'),
  zustandPassed: countOf(zustandTests, 'pass'),
  zustandTotal: countOf(zustandTests, 'tests'),
  crashExit: exitOf('crash-nohandler'),
  crashEventsHeld: String(crashStatus?.eventsHeld ?? ''),
  crashEventCount: String(crashEvents.length),
};
