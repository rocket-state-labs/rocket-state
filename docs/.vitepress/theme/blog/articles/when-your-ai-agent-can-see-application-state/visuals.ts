import { callOf, type CapturedEvent } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import {
  ADDED,
  BUG,
  BUG_SCREENS,
  BUTTON,
  COUPON_APPLIED,
  FEATURE,
  FEATURE_SCREENS,
  FIXED_SCREENS,
  screensOf,
  statusesOf,
  STORE,
  TEST_BEFORE,
  TEST_FIXED,
  failedAssertion,
  testCount,
  valueOf,
  waitOf,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="see.places" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const loop: DrawingData = {
  kind: 'drawing',
  component: 'LoopRing',
  title: 'The loop, and the calls of each step',
  alt: 'A four-step loop of act, observe, hypothesize and verify, with the server calls that belong to each step.',
  source: 'Conceptual, from the agent guide, "The loop and the tools"',
  markdown: [
    '1. **Act:** `status` returns a cursor that marks now, then the click.',
    '2. **Observe:** `wait_for_event` with `since: cursor` and `detail: "changes"`.',
    '3. **Hypothesize:** read the event; `get_event`, `get_state`, then the code.',
    '4. **Verify:** a test, then the same click and the same event.',
  ].join('\n'),
  steps: [
    { caption: 'Mark now, then do what the user did.' },
    { caption: 'Read every change since that moment.' },
    { caption: 'Store wrong, or screen wrong?' },
    { caption: 'Test it, then run the same click again.' },
  ],
};

const addedChange = ADDED.changes?.[0];

const storeAndScreen: DrawingData = {
  kind: 'drawing',
  component: 'StoreAndScreen',
  title: 'One click, the store and the screen',
  alt: `Two columns for one click: the state shows the fuel cell added at ${addedChange?.path}, the screen shows the total at ${BUG_SCREENS.after.total} and the badge still at ${BUG_SCREENS.after.badge}.`,
  source: FROM_CAPTURE,
  markdown: [
    `- **State (from the event):** \`${ADDED.action?.type}\` added \`${addedChange?.path}\`, ${valueOf(addedChange?.after)}.`,
    `- **Screen (read from the page):** badge ${BUG_SCREENS.after.badge}, total ${BUG_SCREENS.after.total}.`,
    '- The badge reads `useCart.getState()` while rendering, and never subscribes.',
  ].join('\n'),
  steps: [
    { caption: 'One click on Add to cart.' },
    { caption: 'The state took it.' },
    { caption: 'The total followed. The badge did not move.' },
    { caption: 'The badge read the cart once and never subscribed.' },
  ],
};

/** A run's events as a short line: `one addItem event, Cart.items[0] added`. */
function returnedLine(events: CapturedEvent[], timedOut: boolean): string {
  if (events.length === 0) return `\`events: []\`, \`timedOut: ${timedOut}\``;
  const actions = events.map((event) => event.action?.type ?? event.type);
  const quiet = events.filter((event) => (event.changes ?? []).length === 0).length;
  const counted = `${events.length === 1 ? 'one' : events.length} \`${actions[0]}\` event${events.length === 1 ? '' : 's'}`;
  if (quiet > 0) return `${counted}, the last with no \`changes\``;
  return `${counted}, \`${events[0].changes?.[0]?.path}\` added`;
}

function screenLine(run: typeof BUG): string {
  const { after } = screensOf(run);
  return `badge ${after.badge}, total ${after.total}`;
}

const placesRows = [
  { run: BUG, changed: 'the badge reads `getState()`', where: 'the component that reads the state' },
  { run: STORE, changed: '`addItem` replaces the list', where: 'the action that wrote the state' },
  { run: BUTTON, changed: 'the handler is never called', where: "the button's handler" },
];

const places: MatrixData = {
  kind: 'matrix',
  title: 'Three runs, three places to look',
  alt: 'A table of three causes for a wrong number on screen, each with what the server returned and where to look next.',
  source: `${FROM_CAPTURE}, one run for each row`,
  corner: 'Run',
  columns: ['What we changed in the shop', 'What the server returned', 'What the screen showed', 'Where to look'],
  rows: placesRows.map(({ run, changed, where }, index) => {
    const wait = waitOf(run);
    return {
      label: ['Wrong screen', 'Wrong store', 'No write'][index],
      cells: [{ text: changed }, { text: returnedLine(wait.events, wait.timedOut) }, { text: screenLine(run) }, { text: where }],
    };
  }),
  steps: [
    { caption: 'The store is right and the badge is not: look at the component.', rows: 1, columns: 4, lit: [0] },
    { caption: 'The store is wrong and the screen shows it faithfully: look at the action.', rows: 2, columns: 4, lit: [1] },
    { caption: 'Nothing was written after the app started: look at the handler.', rows: 3, columns: 4, lit: [2] },
    { caption: 'The event list says where to look, before the code is read.', rows: 3, columns: 4, isQuiet: true },
  ],
};

const redGreen: DrawingData = {
  kind: 'drawing',
  component: 'RedThenGreen',
  title: 'Red, then green',
  alt: 'A failing test and a passing test around a one-line fix, with the same kind of state event shown in both runs.',
  source: `${FROM_CAPTURE} and Node's test runner, one run for each half`,
  markdown: [
    `- **Before the fix:** the test fails, \`${failedAssertion(TEST_BEFORE)}\`; the event is \`${ADDED.action?.type}\` on \`${addedChange?.path}\`; badge ${BUG_SCREENS.after.badge}.`,
    '- **The fix:** `useCart.getState().items.length` becomes `useCart((cart) => cart.items.length)`.',
    `- **After the fix:** \`${testCount(TEST_FIXED, 'pass')}\`, \`${testCount(TEST_FIXED, 'fail')}\`; the same event; badge ${FIXED_SCREENS.after.badge}.`,
  ].join('\n'),
  steps: [
    { caption: `Before the fix, the test fails: ${failedAssertion(TEST_BEFORE)}.` },
    { caption: 'One line changes: the badge subscribes to the count.' },
    { caption: `After it, the same test passes: ${testCount(TEST_FIXED, 'pass')}, ${testCount(TEST_FIXED, 'fail')}.` },
    { caption: 'The event is the same in both runs. The data did not change; the display now follows it.' },
  ],
};

/** The `status` answer, cut to what the agent reads first. */
function statusLines(status: ReturnType<typeof statusesOf>[number]): string[] {
  const labels = status.labels.map(({ label, source, events }) => ({ label, source, events }));
  return [
    `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "eventsHeld": ${compactJson(status.eventsHeld)},`,
    `  "labels": ${compactJson(labels)} }`,
  ];
}

const featureWait = callOf(FEATURE, 'wait_for_event');
const couponChange = COUPON_APPLIED.changes?.[0];

const feature: ConsoleData = {
  kind: 'console',
  title: 'The same loop builds a feature',
  alt: `A console that reads the state event for a new coupon field and confirms the total drops from ${FEATURE_SCREENS.before.total} to ${FEATURE_SCREENS.after.total}.`,
  source: FROM_CAPTURE,
  prompt: 'Add a coupon field. ORBIT10 takes 10% off.',
  note: 'Calls made by a script of ours over MCP, as a client makes them.',
  entries: [
    { tool: 'status', args: '{}', lines: statusLines(statusesOf(FEATURE)[0]), trimmed: 'the rest of status left out' },
    {
      tool: 'wait_for_event',
      args: compactJson({ ...featureWait.args, since: '…' }),
      lines: [
        `{ "events": [{ "action": ${compactJson(COUPON_APPLIED.action)},`,
        `    "changes": [${compactJson(couponChange)}] }],`,
        `  "timedOut": ${compactJson(waitOf(FEATURE).timedOut)} }`,
      ],
      lit: [0, 2],
      trimmed: 'ids, the time and the cursor left out',
    },
    {
      tool: 'get_state',
      args: compactJson(callOf(FEATURE, 'get_state').args),
      lines: [compactJson({ path: (callOf(FEATURE, 'get_state').result as { path: string }).path, state: (callOf(FEATURE, 'get_state').result as { state: unknown }).state })],
      trimmed: 'the cursor left out',
    },
  ],
  steps: [
    { caption: 'The request. Two lines go into the store, with a name for the write.', calls: 0 },
    { caption: 'status: a cursor that marks now. Then the script types ORBIT10 and clicks Apply.', calls: 1 },
    { caption: `wait_for_event, filtered to coupon/: the coupon went in as ${valueOf(couponChange?.after)}, and nothing else changed.`, calls: 2, isLit: true },
    { caption: `The state holds the input; the screen shows the result: ${FEATURE_SCREENS.before.total}, then ${FEATURE_SCREENS.after.total}.`, calls: 3 },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  loop,
  storeAndScreen,
  places,
  redGreen,
  feature,
};
