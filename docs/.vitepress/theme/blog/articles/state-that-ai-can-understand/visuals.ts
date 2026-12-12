import { DEFAULT_MCP_HOST, DEFAULT_MCP_PORT } from '../../../../../../src/mcp/wire';
import type { ConsoleData, DrawingData, FlowData, MatrixData, VisualData } from '../../visuals/types.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import { CART, changeLine, EVENTS, labelOf, SAVED, SAVED_BADGE, SAVED_TOTAL, STATUS, WAITED } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="understand.chain" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const ways: MatrixData = {
  kind: 'matrix',
  title: 'Three ways to let an agent read state',
  alt: 'A comparison of an engine, adapters, and both, by what an agent can read, what the app must change and what the project must maintain.',
  source: 'Conceptual: our reading of the two designs',
  corner: 'Choice',
  columns: ['What an agent reads', 'What an app must change first', 'What the project maintains'],
  rows: [
    {
      label: 'Engine only',
      cells: [
        { text: 'paths and values, with origin and trigger chain' },
        { text: 'its state library and its way of writing' },
        { text: 'one engine' },
      ],
    },
    {
      label: 'Adapters only',
      cells: [
        { text: 'paths and values, with action names where the library has them' },
        { text: 'one call per store' },
        { text: 'a test run for each release of each library' },
      ],
    },
    {
      label: 'Both',
      cells: [
        { text: 'both, by store' },
        { text: 'nothing; a pod only where wanted' },
        { text: 'both' },
      ],
    },
  ],
  steps: [
    { caption: 'An engine alone: the most to read, and the most to change first.', rows: 1, columns: 3 },
    { caption: 'Adapters alone: nothing to migrate, and what the library hands over.', rows: 2, columns: 3 },
    { caption: 'We chose both: nothing to change first, and an engine where you want origin and trigger chains.', rows: 3, columns: 3, lit: [2] },
  ],
};

const chain: DrawingData = {
  kind: 'drawing',
  component: 'ClickChain',
  title: 'One click, four events',
  alt: 'Four events from one click: a pod write with an origin, a computed pod and a satellite each with the change that woke them, and a Valtio event that lists changed paths with no origin.',
  source: FROM_CAPTURE,
  markdown: EVENTS.map((event) => {
    const changes = (event.changes ?? []).map((change) => changeLine(change, labelOf(event))).join('; ');
    const why = event.triggeredBy === undefined ? '' : `, triggeredBy ${event.triggeredBy.join(', ')}`;
    const origin = event.origin === undefined ? '' : `, origin ${event.origin}`;
    return `- **${event.type}** at ${event.msSinceSessionStart} ms${origin}${why}${changes === '' ? '' : `: ${changes}`}`;
  }).join('\n'),
  steps: [
    { caption: `The pod names the button, because we told it: origin ${SAVED.origin}.` },
    {
      caption: `The reactions name what woke them: ${labelOf(SAVED_TOTAL)} by ${SAVED_TOTAL.triggeredBy?.join(', ')}, ${labelOf(SAVED_BADGE)} by ${SAVED_BADGE.triggeredBy?.join(', ')}.`,
    },
    { caption: `The Valtio event lists the paths that changed, and comes last: ${labelOf(CART)} reports once the turn of writes ends.` },
  ],
};

const address = `${DEFAULT_MCP_HOST}:${DEFAULT_MCP_PORT}`;

const flow: FlowData = {
  kind: 'flow',
  title: 'One session, two kinds of event',
  alt: 'A diagram of an app with a Valtio store and pods reporting through one local server to a coding agent.',
  source: 'Conceptual: one session per program, which the pods\' bridge starts and the adapter reports into',
  columns: ['Your app', 'On your machine', 'Your agent'],
  parties: [
    { id: 'cart', label: labelOf(CART), detail: 'Valtio, with its adapter', column: 0, row: 0 },
    { id: 'saved', label: labelOf(SAVED), detail: 'pods, the engine', column: 0, row: 1, isOurs: true },
    { id: 'server', label: 'Rocket State MCP', detail: address, column: 1, row: 0, isOurs: true },
    { id: 'agent', label: 'Coding agent', detail: 'reads both', column: 2, row: 0 },
  ],
  links: [
    { from: 'cart', to: 'server', label: 'changed paths' },
    { from: 'saved', to: 'server', label: 'paths, origin, what woke it' },
    { from: 'agent', to: 'server', label: 'one list of both' },
  ],
  steps: [
    { caption: 'Adapter: the Valtio store reports the paths that changed.', links: 1 },
    { caption: 'Pod: the paths that changed, the origin, and what woke each reaction.', links: 2 },
    { caption: 'The agent reads both through one session, with the same calls.', links: 3 },
  ],
};

/** The events as the console shows them: each one's kind and why on a line, its changes under it. */
function eventLines(): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  let litEnd = 1;
  EVENTS.forEach((event, index) => {
    const { id: _id, msSinceSessionStart: _time, changes, ...head } = event;
    const close = index === EVENTS.length - 1 ? ' }' : ' },';
    const headText = compactJson(head).slice(0, -2);
    if (changes === undefined) {
      lines.push(`  ${headText}${close}`);
    } else {
      lines.push(`  ${headText},`, '    "changes": [');
      changes.forEach((change, changeIndex) => {
        lines.push(`      ${compactJson(change)}${changeIndex === changes.length - 1 ? `]${close}` : ','}`);
      });
    }
    if (event !== CART) litEnd = lines.length;
  });
  lines.push('] }');
  return { lines, lit: [1, litEnd] };
}

const statusResult = STATUS.result as { connected: boolean; app: string; labels: Array<{ label: string; source: string }> };
const listed = eventLines();

const agent: ConsoleData = {
  kind: 'console',
  title: "The agent's console",
  alt: "An agent's console: a status call and a wait_for_event call, and the click's four events, the pod events lit.",
  source: FROM_CAPTURE,
  prompt: 'What did the click on "Save for later" change?',
  note: 'Calls made by a script of ours over MCP, the way a client makes them.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${compactJson(statusResult.connected)}, "app": ${compactJson(statusResult.app)},`,
        '  "labels": [',
        ...statusResult.labels.map(({ label, source }, index) => `    ${compactJson({ label, source })}${index === statusResult.labels.length - 1 ? '' : ','}`),
        '] }',
      ],
      trimmed: 'the rest of status left out',
    },
    { tool: 'wait_for_event', args: compactJson(WAITED.args), lines: listed.lines, lit: listed.lit, trimmed: 'ids, times and the cursor left out' },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the Valtio store and the pods report into one session. Its cursor marks now.', calls: 1 },
    { caption: 'wait_for_event: the click\'s four events, in the order they arrived.', calls: 2 },
    { caption: 'The pod events carry an origin and a trigger chain; the Valtio event, the paths.', calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { ways, chain, flow, agent };
