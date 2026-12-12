import type { CapturedEvent } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { whoTalksToWhom } from '../../visuals/whoTalksToWhom.ts';
import { CART_LABEL, CLICK, CLICK_ARGS, FIRST_STATUS, FIRST_STATUS_FIXED, SCREEN_ONE, SCREEN_TWO, TEST_ONE, TEST_TWO, WARNING_FIRST } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="zustandDebug.twoCarts" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const flow = whoTalksToWhom({ client: 'Claude Code', library: 'Zustand', store: 'Cart' });

const twoCarts: DrawingData = {
  kind: 'drawing',
  component: 'TwoCarts',
  title: 'One cart, two stores',
  alt: 'Two boxes labelled Cart, one written by the Add button and read by the header, the other read by the drawer.',
  source: 'A diagram of the code; the screen values are from the capture',
  markdown: `Two stores are labelled \`Cart\`: \`useCart\`, made when the module loads, which the Add button writes to and the header's count reads; and the store \`createCartStore()\` makes for the provider, which the drawer reads. After one click the count reads ${SCREEN_TWO.badge} and the drawer ${SCREEN_TWO.drawer}.`,
  steps: [
    { caption: 'The click: the fuel cell goes into the store made at load, and only that one.' },
    { caption: `The header's count reads that store: ${SCREEN_TWO.badge}.` },
    { caption: `The drawer reads the provider's store, which stays empty: ${SCREEN_TWO.drawer}.` },
    { caption: 'The write landed. The drawer is reading another store.' },
  ],
};

/** The Cart label's line of the first status, cut to what is read first. */
function statusLines(): string[] {
  if (CART_LABEL === undefined) return [];
  const { label, source, events, unchangedRepeats } = CART_LABEL;
  return [
    `{ "unchangedReportsNotStored": ${FIRST_STATUS.unchangedReportsNotStored},`,
    `  "labels": [{ ${compactJson({ label, source, events }).slice(2, -2)},`,
    `    "unchangedRepeats": "${(unchangedRepeats ?? '').split(' since ')[0]} …" }, …] }`,
  ];
}

/** One event as the console shows it: its type and action, then each change. */
function eventLines(event: CapturedEvent, isLast: boolean): string[] {
  const head = `  { "type": ${JSON.stringify(event.type)}, "action": ${compactJson(event.action)},`;
  const changes = event.changes ?? [];
  return [head, `    "changes": ${compactJson(changes)} }${isLast ? '' : ','}`];
}

const clickLines = ['{ "events": [', ...CLICK.flatMap((event, index) => eventLines(event, index === CLICK.length - 1)), '] }'];
const cartAt = clickLines.findIndex((line) => line.includes('"zustand/Cart"'));

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The status line and the events',
  alt: 'A console showing a status line for a label reported twice, then two events: the drawer opening and a cart/add write.',
  source: FROM_CAPTURE,
  prompt: `The count says ${SCREEN_TWO.badge} and the drawer says ${SCREEN_TWO.drawer}. What happened?`,
  note: 'Calls made by a script, not by a model.',
  entries: [
    { tool: 'status', args: '{}', lines: statusLines(), lit: [2, 3], trimmed: 'the rest of status left out' },
    { tool: 'wait_for_event', args: compactJson({ ...CLICK_ARGS, since: '…' }), lines: clickLines, lit: [cartAt, cartAt + 2], trimmed: 'ids, times and the cursor left out' },
  ],
  steps: [
    { caption: 'The question, from the screen.', calls: 0 },
    { caption: 'Before any click, status already says Cart was reported a second time with the same content.', calls: 1, isLit: true },
    { caption: 'After the click: the drawer opened, then cart/add put the fuel cell in Cart.', calls: 2 },
    { caption: 'The write landed. The store under the label holds the item; the drawer says 0.', calls: 2, isLit: true },
  ],
};

const evidence: MatrixData = {
  kind: 'matrix',
  title: 'The evidence, before and after the fix',
  alt: 'A grid comparing the events, the status line, the console warning and the test with two stores and with one.',
  source: FROM_CAPTURE,
  corner: 'Evidence',
  columns: ['Two stores', 'One store'],
  rows: [
    { label: 'The events', cells: [{ text: '`ui/toggledCart`, then `cart/add`' }, { text: 'the same, apart from ids and times' }] },
    {
      label: 'Status, `unchangedReportsNotStored`',
      cells: [{ text: `\`${FIRST_STATUS.unchangedReportsNotStored}\`, and an \`unchangedRepeats\` line` }, { text: `\`${FIRST_STATUS_FIXED.unchangedReportsNotStored}\`, no line` }],
    },
    { label: 'The console', cells: [{ text: WARNING_FIRST.replace(/^Rocket State: /, '') }, { mark: 'no' }] },
    { label: 'The screen', cells: [{ text: `count ${SCREEN_TWO.badge}, drawer ${SCREEN_TWO.drawer}` }, { text: `count ${SCREEN_ONE.badge}, drawer ${SCREEN_ONE.drawer}` }] },
    { label: 'The test', cells: [{ text: TEST_TWO.startsWith('✖') ? 'fails on the drawer' : 'passes' }, { text: TEST_ONE.startsWith('✔') ? 'passes' : 'fails' }] },
  ],
  steps: [
    { caption: 'With two stores, everything but the events gives the second store away.', rows: 5, columns: 1 },
    { caption: 'With one store, the status line and the warning are gone, and the test passes.', rows: 5, columns: 2 },
    { caption: 'Only the events did not change. The write was never wrong.', rows: 5, columns: 2, lit: [0] },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  flow,
  twoCarts,
  console: agentConsole,
  evidence,
};
