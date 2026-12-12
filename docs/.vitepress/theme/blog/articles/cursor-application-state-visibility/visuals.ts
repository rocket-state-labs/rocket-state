import { callOf } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { whoTalksToWhom } from '../../visuals/whoTalksToWhom.ts';
import {
  ADDED,
  AFTER,
  BEFORE,
  BEFORE_STATUS,
  changeWords,
  CLICK_WAIT,
  commitsOf,
  FAILED_MESSAGE,
  MISSING_STATUS,
  MISSING_WAITS,
  OPENED,
  pageOf,
  TEST_AFTER,
  testCount,
} from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="cursor.loop" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const flow = whoTalksToWhom({ client: 'Cursor', library: 'Zustand', store: 'Cart and Ui' });

const getStateCall = callOf(BEFORE, 'get_state');
const drawerOpen = (getStateCall.result as { values: { Ui: { drawerOpen: boolean } } }).values.Ui.drawerOpen;
const eventLines = CLICK_WAIT.events.flatMap((event, index, all) => [
  `${index === 0 ? '{ "events": [' : '  '}{ "type": ${compactJson(event.type)}, "action": ${compactJson(event.action)},`,
  `    "changes": ${compactJson(event.changes)} }${index === all.length - 1 ? '],' : ','}`,
]);

const loop: ConsoleData = {
  kind: 'console',
  title: 'Two calls around one click',
  alt: `A console with a status call that lists the labels Cart and Ui, a wait_for_event call that returns two events, cart/add and drawer/opened, and the second, ${changeWords(OPENED)}, lit.`,
  source: FROM_CAPTURE,
  prompt: 'The cart badge goes to 1 when I click "Add a fuel cell", but the drawer stays closed. Use the rocket-state tools.',
  note: 'Calls made by a script of ours over MCP, as a client makes them.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${compactJson(BEFORE_STATUS.connected)}, "app": ${compactJson(BEFORE_STATUS.app)},`,
        ...(BEFORE_STATUS.labels ?? []).map(({ label, source }, index, all) => {
          const opening = index === 0 ? '  "labels": [' : '             ';
          return `${opening}${compactJson({ label, source })}${index === all.length - 1 ? '] }' : ','}`;
        }),
      ],
      trimmed: 'the cursor and the rest of status left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ since: '…', detail: 'changes', settleMs: 300 }),
      lines: [...eventLines, `  "timedOut": ${compactJson(CLICK_WAIT.timedOut)} }`],
      lit: [2, 4],
      trimmed: 'ids, times and the cursor left out',
    },
    {
      tool: 'get_state',
      args: compactJson(getStateCall.args),
      lines: [`{ "values": { "Ui": { "drawerOpen": ${compactJson(drawerOpen)}, … }, "Cart.items": ${compactJson((getStateCall.result as { values: Record<string, unknown> }).values['Cart.items'])} } }`],
      trimmed: 'the store functions and the cursor left out',
    },
  ],
  steps: [
    { caption: 'The question, and the evidence asked for before a fix.', calls: 0 },
    { caption: 'status: connected, two labels, and a cursor that marks now.', calls: 1 },
    { caption: `A click in the app, then wait_for_event: two events from one click, ${ADDED.action?.type} and ${OPENED.action?.type}.`, calls: 2 },
    { caption: `The second one is the answer: ${changeWords(OPENED)}.`, calls: 2, isLit: true },
    { caption: 'get_state agrees: the store says the drawer is open.', calls: 3 },
  ],
};

const storeScreen: DrawingData = {
  kind: 'drawing',
  component: 'StoreVsScreen',
  title: 'The store and the screen, before and after the fix',
  alt: 'Side by side, a store with drawerOpen true, one page with the drawer shut and a failing test, and one with the drawer open and a passing test.',
  source: `${FROM_CAPTURE}, one run for each side; the page is read back from jsdom`,
  markdown: [
    `- **Before, \`useUi.getState()\` in the drawer:** the events change ${changeWords(OPENED)}; the page reads \`${JSON.stringify(pageOf(BEFORE, 'after the click'))}\`; the test fails, "${FAILED_MESSAGE}"; Profiler commits \`${commitsOf(BEFORE)}\`.`,
    `- **After, \`useUi((ui) => ui.drawerOpen)\`:** the same events; the page reads \`${JSON.stringify(pageOf(AFTER, 'after the click'))}\`; the tests pass (${testCount(TEST_AFTER, 'pass')}); Profiler commits \`${commitsOf(AFTER)}\` after an open and a close.`,
  ].join('\n'),
  steps: [
    { caption: 'The events are the same in both runs: the store says open.' },
    { caption: 'Before: the drawer rendered once, at mount, and stays shut.' },
    { caption: 'After: it renders again when drawerOpen changes.' },
    { caption: 'The test that failed before the fix passes after it.' },
  ],
};

const [notConnected] = MISSING_STATUS;
const [filtered, quiet] = MISSING_WAITS;
const lastStatus = MISSING_STATUS[MISSING_STATUS.length - 1];

const missing: MatrixData = {
  kind: 'matrix',
  title: 'What to check when nothing shows up',
  alt: 'A table pairing three real server answers with their causes and the change that fixes each.',
  source: `${FROM_CAPTURE}, one run`,
  corner: 'Answer',
  columns: ['What the server returned', 'What it means', 'The change that fixes it'],
  rows: [
    {
      label: 'Not connected',
      cells: [{ text: `\`connected: ${notConnected.connected}\`, and a hint that names the port` }, { text: 'no session, or another port' }, { text: 'the same port on both sides' }],
    },
    {
      label: 'Filtered out',
      cells: [{ text: `\`timedOut: ${filtered.timedOut}\` with \`notMatching\`: "${filtered.notMatching?.replace(/^\d+ events arrived.*: /, '… ')}"` }, { text: 'the filter left the event out' }, { text: 'widen the filter' }],
    },
    {
      label: 'Nothing arrived',
      cells: [
        { text: `\`timedOut: ${quiet.timedOut}\`, no \`notMatching\`, \`connected: ${lastStatus.connected}\`` },
        { text: 'no write reached a reported store, or one changed it in place' },
        { text: 'the handler, the label, the troubleshooting page' },
      ],
    },
  ],
  steps: [
    { caption: 'connected: false. No app has reported: give both sides the same port.', rows: 1, columns: 3, lit: [0] },
    { caption: 'A timeout with notMatching: the app did act, and the filter was wrong.', rows: 2, columns: 3, lit: [1] },
    { caption: 'A timeout with nothing filtered out: no write reached a reported store, or one changed it in place.', rows: 3, columns: 3, lit: [2] },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  flow,
  loop,
  storeScreen,
  missing,
};
