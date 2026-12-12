import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import {
  CALLS,
  CLICK_EVENT,
  CLICK_INDEX,
  CLOCK_TICKS,
  EXCEPT_BUFFER,
  MEASURE,
  callWhere,
  NOISY_BUFFER,
  PAGE_EVENTS,
  PAGE_HAS_MORE,
  SIZES,
  WHOLE_STATE,
} from './story.ts';
import { FACTS } from './figures.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="context.sizes" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository; sizes are characters of the reply text, not tokens';

/** The replies the bar chart draws, largest first, and the two that answered the question. */
export const BARS: Array<{ name: keyof typeof SIZES; label: string; isAnswer?: boolean }> = [
  { name: 'eventWithValue', label: 'get_event, include: "value"' },
  { name: 'stateShop', label: 'get_state, path: "Shop"' },
  { name: 'stateAll', label: 'get_state, no arguments' },
  { name: 'waitAll', label: 'wait_for_event, no filter' },
  { name: 'stateShopSmall', label: 'get_state "Shop", maxChars: 2000' },
  { name: 'waitLabel', label: 'wait_for_event, label: "Shop"', isAnswer: true },
  { name: 'findEverywhere', label: 'find_in_state "sku-0007"' },
  { name: 'stateShopDepth1', label: 'get_state "Shop", depth: 1' },
  { name: 'stateCart', label: 'get_state, path: "Shop.cart"', isAnswer: true },
];

const sizes: DrawingData = {
  kind: 'drawing',
  component: 'ReplySizes',
  title: 'How big is each reply?',
  alt: `A log-scale bar chart of server reply sizes, from ${inWords(SIZES.eventWithValue)} characters down to ${inWords(SIZES.stateCart)} for one path.`,
  source: `${FROM_CAPTURE}. The axis is logarithmic`,
  markdown: [
    '| Call | Reply, in characters |',
    '| :-- | --: |',
    ...BARS.map((bar) => `| \`${bar.label}\` | ${inWords(SIZES[bar.name])} |`),
    '',
    `The server's default \`maxChars\` is ${FACTS.defaultMaxChars}. The whole state written as the same JSON is ${inWords(WHOLE_STATE)} characters: never returned as a reply.`,
  ].join('\n'),
  steps: [
    { caption: `The server's cap: ${FACTS.defaultMaxChars} characters per reply.` },
    { caption: 'A bounded reply can still be the wrong part.' },
    { caption: `The question needed ${inWords(SIZES.stateCart)} to ${inWords(SIZES.waitLabel)}.` },
  ],
};

const twenty: DrawingData = {
  kind: 'drawing',
  component: 'TwentyEvents',
  title: `${PAGE_EVENTS.length} events, one answer`,
  alt: `${PAGE_EVENTS.length} events on a line, ${CLOCK_TICKS} clock ticks and one cart event, narrowed by three filters to the cart event.`,
  source: FROM_CAPTURE,
  markdown: [
    `The first page after the cursor held ${PAGE_EVENTS.length} events: ${CLOCK_TICKS} \`Clock\` ticks and, at position ${CLICK_INDEX + 1}, \`${CLICK_EVENT?.action?.type ?? ''}\` of \`Shop\`; \`hasMore: ${String(PAGE_HAS_MORE)}\`.`,
    `With \`except: { label: "Clock" }\`, \`label: "Shop"\` or \`path: "Shop.cart"\`, the reply was the cart event alone: ${inWords(SIZES.waitAll)} characters became ${inWords(SIZES.waitLabel)}.`,
  ].join('\n\n'),
  steps: [
    { caption: `Page one: ${PAGE_EVENTS.length} events, ${CLOCK_TICKS} are clock ticks, hasMore: ${String(PAGE_HAS_MORE)}.` },
    { caption: 'The same answer from any of the three filters.' },
    { caption: `${inWords(SIZES.waitAll)} characters become ${inWords(SIZES.waitLabel)}.` },
  ],
};

const clickMs = (CALLS.waitLabel.result as { events: Array<{ msSinceSessionStart: number }> }).events[0]?.msSinceSessionStart ?? 0;

const buffer: DrawingData = {
  kind: 'drawing',
  component: 'ForgetfulBuffer',
  title: 'The buffer that forgets',
  alt: 'Two rows of event slots: with no filter the click scrolls out of a full buffer, and with except it stays.',
  source: `${FROM_CAPTURE}; one run each`,
  markdown: [
    `- No filter: after ${FACTS.ranSeconds} s the server held ${NOISY_BUFFER.held} of ${NOISY_BUFFER.limit} events and had let ${NOISY_BUFFER.dropped} go; the \`Shop\` query after the click returned ${NOISY_BUFFER.shopEvents} events.`,
    `- \`except: ['Clock']\` in the app: the server held ${EXCEPT_BUFFER.held} events, and the same query returned ${EXCEPT_BUFFER.shopEvents}, the click.`,
  ].join('\n'),
  steps: [
    { caption: 'One click, and the server keeps the latest events in a buffer of fixed size.' },
    { caption: `No filter: after ${FACTS.ranSeconds} s, ${NOISY_BUFFER.held} held, ${NOISY_BUFFER.dropped} let go, the click gone.` },
    { caption: 'With except, the click is still there.' },
  ],
};

const whichCall: MatrixData = {
  kind: 'matrix',
  title: 'Which call for which question (a sketch)',
  alt: 'A table that matches what you know about your state to the narrowest tool call that answers it.',
  source: 'Conceptual. Wide first, then narrow',
  corner: 'What you know',
  columns: ['The call', 'Watch for'],
  rows: [
    { label: 'Nothing yet', cells: [{ text: '`get_state` with `depth: 1`' }, { text: 'a map only' }] },
    { label: 'A value', cells: [{ text: '`find_in_state`, with `path` when known' }, { text: 'every place it lives' }] },
    { label: 'A path', cells: [{ text: '`get_state` with `paths`' }, { text: 'the exact values' }] },
    { label: 'Which store is noisy', cells: [{ text: '`except` in the app and in the query' }, { text: 'what is left out cannot be read' }] },
    { label: 'The event you expect', cells: [{ text: '`wait_for_event` with `label` or `path`' }, { text: 'a cursor from `status` first' }] },
  ],
  steps: [
    { caption: 'Nothing known yet: a map, one level deep.', rows: 1, columns: 2, lit: [0] },
    { caption: 'A value: find where it lives.', rows: 2, columns: 2, lit: [1] },
    { caption: 'A path: read just that.', rows: 3, columns: 2, lit: [2] },
    { caption: 'A noisy store: leave it out before it reaches the server.', rows: 4, columns: 2, lit: [3] },
    { caption: 'The event you expect: wait for it by its store or its path.', rows: 5, columns: 2, lit: [4] },
  ],
};

/** The filtered event, as the console shows it: one line a field, each change on a line of its own. */
function eventLines(): string[] {
  const event = CLICK_EVENT;
  const changes = (event?.changes ?? []).map((change, index, all) => `    ${compactJson(change)}${index === all.length - 1 ? '' : ','}`);
  return [
    '{ "events": [{',
    `  "type": ${compactJson(event?.type)}, "action": ${compactJson(event?.action)},`,
    '  "changes": [',
    ...changes,
    '  ] }],',
    `  "timedOut": ${compactJson((CALLS.waitLabel.result as { timedOut: boolean }).timedOut)} }`,
  ];
}

/** The `status` answer, cut to what the agent reads first. */
function statusLines(): string[] {
  const result = callWhere(MEASURE, 'status').result as { connected: boolean; app: string; labels: Array<{ label: string }> };
  const labels = result.labels.map(({ label }) => ({ label }));
  return [`{ "connected": ${compactJson(result.connected)}, "app": ${compactJson(result.app)},`, `  "labels": ${compactJson(labels)} }`];
}
const status = statusLines();

const lines = eventLines();
const totalLine = lines.findIndex((line) => line.includes('cart.total'));

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The question, asked narrowly',
  alt: `An agent's console: status, then a wait for the cart's event alone, ${inWords(SIZES.waitLabel)} characters, with the total's change lit.`,
  source: FROM_CAPTURE,
  prompt: 'The user added sku-0007 to the cart. What changed, and is the total right?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    { tool: 'status', args: '{}', lines: status, trimmed: 'the rest of status left out' },
    {
      tool: 'wait_for_event',
      args: compactJson({ since: '…', label: 'Shop', detail: 'changes' }),
      lines,
      lit: [totalLine, totalLine + 1],
      trimmed: `${inWords(SIZES.waitLabel)} characters as sent; the id, the time and the cursor left out here`,
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: a cursor that marks now.', calls: 1 },
    { caption: `wait_for_event with a label: the one event, ${inWords(SIZES.waitLabel)} characters.`, calls: 2 },
    { caption: 'The total went up by the price of the item. The question is answered.', calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { sizes, twenty, buffer, whichCall, console: agentConsole };
export { clickMs };
