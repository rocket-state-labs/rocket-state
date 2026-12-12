import { callOf, inWords } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, VisualData } from '../../visuals/types.ts';
import { CHECKED, DEFAULT, FIRST_PAY, type CheckoutEvent, LABELS, QUOTE_FETCH, QUOTE_SUCCESS, ROWS, SECOND_PAY, canaryLines, eventsOf, labelOf } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="aiapp.timeline" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const map: DrawingData = {
  kind: 'drawing',
  component: 'ArchitectureMap',
  title: 'Four libraries, one session',
  alt: 'A diagram of four state libraries and a broadcast call reporting to one session that an agent reads.',
  source: 'The labels are the ones status returned in the capture.',
  markdown: `Four stores in the app (\`Cart\` on Redux Toolkit, \`Account\` on Zustand, \`Queries\` on TanStack Query, \`Checkout\` on XState) and a \`broadcast()\` that holds no state report into one session, in development only. The server (\`npx rocket-state mcp\`) lists the labels (${LABELS.map((label) => `\`${label}\``).join(', ')}) to the agent, whose tools read what the app reported and write nothing to it. Secrets stay in the app.`,
  steps: [
    { caption: 'Each store reports under its own label.' },
    { caption: 'A moment that changes no state is announced.' },
    { caption: 'One session, one list of labels.' },
    { caption: 'Secrets stay in the app. No tool writes to it.' },
  ],
};

/** A row of the evidence matrix: which questions it answers, in the order of the columns. */
function row(label: string, answers: boolean[]): MatrixData['rows'][number] {
  return { label, cells: answers.map((answer) => ({ mark: answer ? 'yes' : 'no' })) };
}

const evidence: MatrixData = {
  kind: 'matrix',
  title: 'Six kinds of evidence',
  alt: 'A grid of six kinds of evidence against what each answers, with state events the row that returns each store write in order.',
  source: "As each source's own documentation described it when we wrote this; these tools change. The definition of a test is ours.",
  corner: 'Evidence',
  columns: ['What the code said', 'Path of a request', 'The page now', 'An expectation checked', 'Deployed behaviour', 'Each store write, in order'],
  rows: [
    row('Logs', [true, false, false, false, false, false]),
    row('Traces', [false, true, false, false, false, false]),
    row('Browser snapshots', [false, false, true, false, false, false]),
    row('Tests', [false, false, false, true, false, false]),
    row('Production telemetry', [true, true, false, false, true, false]),
    row('State events', [false, false, false, false, false, true]),
  ],
  steps: [
    { caption: 'Each kind answers its own question.', rows: 5, columns: 6 },
    { caption: 'State events answer the one the others do not describe.', rows: 6, columns: 6, lit: [5] },
    { caption: 'These layers stack. They do not compete.', rows: 6, columns: 6, isQuiet: true },
  ],
};

const events: MatrixData = {
  kind: 'matrix',
  title: 'One list, four libraries',
  alt: `The checkout's events in order across four libraries and a broadcast, condensed, with the first PAY at ${inWords(FIRST_PAY.msSinceSessionStart)} ms changing nothing.`,
  source: `${FROM_CAPTURE}. Condensed: the machine's own bookkeeping events are left out, and the cache's added and fetch share a row.`,
  corner: 'ms, event',
  columns: ['Store', 'What it changed'],
  rows: ROWS.map((entry) => ({
    label: `${inWords(entry.ms)} \`${entry.action || 'broadcast'}\``,
    cells: [{ text: `\`${entry.type.replace(/^tanstackQuery\/Queries .*/, 'tanstackQuery/Queries')}\`` }, { text: entry.summary }],
  })),
  steps: [
    { caption: 'Signed in, a fuel cell in the cart, on to shipping.', rows: ROWS.findIndex((entry) => entry.events.includes(FIRST_PAY)), columns: 2 },
    {
      caption: `${inWords(FIRST_PAY.msSinceSessionStart)} ms: the first Pay changed nothing.`,
      rows: ROWS.findIndex((entry) => entry.events.includes(FIRST_PAY)) + 1,
      columns: 2,
      lit: [ROWS.findIndex((entry) => entry.events.includes(FIRST_PAY))],
    },
    { caption: 'The quote arrives; the second Pay moves the flow on.', rows: ROWS.length, columns: 2 },
  ],
};

const timeline: DrawingData = {
  kind: 'drawing',
  component: 'CheckoutLanes',
  title: 'Four stores and a broadcast, one clock',
  alt: `A timeline of a checkout across four stores where the first Pay event at ${inWords(FIRST_PAY.msSinceSessionStart)} ms changed nothing while the shipping quote was still loading.`,
  source: FROM_CAPTURE,
  markdown: [
    'Lanes for `broadcast`, `Account`, `Cart`, `Queries` and `Checkout` on one axis of `msSinceSessionStart`:',
    ...eventsOf(DEFAULT).map((event) => `- ${inWords(event.msSinceSessionStart)} ms, ${labelOf(event)}: \`${event.action?.type ?? 'broadcast'}\`${(event.changes ?? []).length === 0 ? ' (no changes)' : ''}`),
  ].join('\n'),
  steps: [
    { caption: 'Four stores and a broadcast, one clock.' },
    { caption: 'The first Pay changed nothing.' },
    { caption: `The quote was still in flight: fetching from ${inWords(QUOTE_FETCH.msSinceSessionStart)} to ${inWords(QUOTE_SUCCESS.msSinceSessionStart)} ms.` },
    { caption: `At ${inWords(SECOND_PAY.msSinceSessionStart)} ms, after the quote, the same event worked.` },
  ],
};

const audit: DrawingData = {
  kind: 'drawing',
  component: 'RedactionAudit',
  title: 'Search for the canary',
  alt: `Two views of an account store, one showing a bank account in the clear beside a hidden token and card, one with every secret hidden, with a count of ${canaryLines(DEFAULT)} and ${canaryLines(CHECKED)}.`,
  source: `${FROM_CAPTURE}. The values are synthetic.`,
  markdown: `With the default list, \`Account\` showed the token, the card number and the CVC as Redacted and the bank account in the clear; the bank account was on ${canaryLines(DEFAULT)} lines of tool results. With \`bankAccount\` added, all four were Redacted, and the count was ${canaryLines(CHECKED)}.`,
  steps: [
    { caption: 'The default list hid the token and the card.' },
    { caption: 'It did not know bankAccount.' },
    { caption: 'Add the name, search again.' },
  ],
};

/** An event's action as the console shows it: its type, and the rest cut, except the broadcast's payload. */
function actionText(event: CheckoutEvent): string {
  const action = (event.action ?? {}) as Record<string, unknown>;
  if (event.type.startsWith('broadcast/') || Object.keys(action).length <= 1) return compactJson(action);
  return `{ "type": ${compactJson(action.type)}, … }`;
}

/** The events as the console shows them: one line each, its changes counted, the first PAY's lit. */
function listLines(): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  let lit: [number, number] = [0, 0];
  const all = eventsOf(DEFAULT);
  all.forEach((event, index) => {
    const close = index === all.length - 1 ? ' }' : ' },';
    const count = (event.changes ?? []).length;
    const changes = count === 0 ? '' : `, "changes": [${count} ${count === 1 ? 'change' : 'changes'}]`;
    if (event === FIRST_PAY) lit = [lines.length, lines.length + 1];
    lines.push(`  { "type": ${compactJson(event.type)}, "action": ${actionText(event)}${changes}${close}`);
  });
  lines.push('] }');
  return { lines, lit };
}

/** A result written a field or two to a line, so that it fits the console. */
function fieldLines(result: Record<string, unknown>): string[] {
  const fields = Object.entries(result).map(([key, value]) => `${JSON.stringify(key)}: ${compactJson(value)}`);
  return fields.map((field, index) => `${index === 0 ? '{ ' : '  '}${field}${index === fields.length - 1 ? ' }' : ','}`);
}

const listed = listLines();
const refused = callOf(DEFAULT, 'get_event');
const status = callOf(DEFAULT, 'status').result as { connected: boolean; app: string; labelledPods: string[] };

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The agent asks',
  alt: "An agent's console: the question, a status call, a list_events call across four libraries, and a get_event call for the first PAY, which changed nothing.",
  source: FROM_CAPTURE,
  prompt: 'The first press of Pay did nothing. Why?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)},`,
        `  "labelledPods": ${compactJson(status.labelledPods.slice(0, 3)).replace(/]$/, ',')}`,
        `                   ${compactJson(status.labelledPods.slice(3)).replace(/^\[/, '')} }`,
      ],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'list_events',
      args: compactJson(callOf(DEFAULT, 'list_events').args),
      lines: listed.lines,
      lit: listed.lit,
      trimmed: 'ids, times, payloads and the cursor left out; each change counted, not shown',
    },
    {
      tool: 'get_event',
      args: compactJson(refused.args),
      lines: fieldLines(refused.result as Record<string, unknown>),
      lit: [0, 4],
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: five labels, from four libraries.', calls: 1 },
    { caption: 'list_events: one ordered list across them all.', calls: 2 },
    { caption: `get_event: the PAY at ${inWords(FIRST_PAY.msSinceSessionStart)} ms has no changes.`, calls: 3, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { map, evidence, events, timeline, audit, console: agentConsole };
