import { callOf, inWords } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, VisualData } from '../../visuals/types.ts';
import { BEFORE, FIXED_WRITES, ORDERS, SCREEN, WRITES } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="eob.twoWrites" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const evidence: DrawingData = {
  kind: 'drawing',
  component: 'FourWindows',
  title: 'Four ways to look at one app',
  alt: 'Four windows, source, browser, state events and a test, each with the question it answers and what it leaves out.',
  source: 'Conceptual: the table above, drawn.',
  markdown: [
    '- Source and docs: what the code is meant to do. It cannot tell what ran, and in what order.',
    '- Screen, console, network: what a user saw and requested. It cannot tell what the app remembered.',
    '- State changes: which store changed, by which action, in order. It cannot tell why the code is written that way.',
    '- A test: whether a behaviour holds. It cannot tell what is wrong before the test exists.',
  ].join('\n'),
  steps: [{ caption: 'Four ways to look at one app.' }, { caption: 'Each leaves something out.' }, { caption: 'Read together.' }],
};

const gap = WRITES[WRITES.length - 1].msSinceSessionStart - WRITES[0].msSinceSessionStart;

const twoWrites: DrawingData = {
  kind: 'drawing',
  component: 'ClickTwoWrites',
  title: 'One click, two writes',
  alt: 'A timeline with one screen change and two state writes, a millisecond or so apart, after a single click.',
  source: FROM_CAPTURE,
  markdown: `One click. The screen changes once, from "${SCREEN[0]}" to "${SCREEN[1]}". The store changes ${WRITES.length} times: ${WRITES.map((write) => `\`${write.action?.type}\` at ${inWords(write.msSinceSessionStart)} ms, \`${write.changes?.[0]?.path}\``).join(', and ')}.`,
  steps: [
    { caption: 'One click.' },
    { caption: 'The screen changes once.' },
    { caption: `The store changes twice, ${inWords(gap)} ms apart.` },
  ],
};

const fix: DrawingData = {
  kind: 'drawing',
  component: 'OneHandler',
  title: 'Before and after the fix',
  alt: 'Two columns comparing the button with two handlers and two events against one handler, one event and a passing test.',
  source: FROM_CAPTURE,
  markdown: `Before: the form's \`onSubmit\` and the button's \`onClick\` both call \`placeOrder\`; one click writes ${WRITES.length} \`order/placed\` events and the test fails (${ORDERS.length} !== 1). After: only \`onSubmit\` calls it; one click writes ${FIXED_WRITES.length} event and the test passes.`,
  steps: [
    { caption: `Before: one click, two handlers, ${inWords(WRITES.length)} writes. The test fails.` },
    { caption: `After: one handler, ${inWords(FIXED_WRITES.length)} write. The test passes.` },
    { caption: 'Same click. One write.' },
  ],
};

const gates: DrawingData = {
  kind: 'drawing',
  component: 'FiveGates',
  title: 'Where we are taking it',
  alt: 'A conceptual diagram of five privacy conditions as gates on an orbit, marked as a direction that is not shipped yet.',
  source: 'Conceptual: where we are taking it. Nothing in it is shipped yet.',
  markdown: [
    'A direction, not shipped yet: five conditions a deployed version would have to meet.',
    '1. Opt-in, per app and session. Today: reporting starts only after you turn a session on.',
    '2. Redaction where the data starts. Today: values under keys such as password and token are sent as Redacted.',
    '3. A list of what may be reported. Today: a session can send only, or everything but, the labels you name.',
    '4. Read-only: no tool may change the app.',
    '5. The model is a reader: what the server returns can reach a model provider.',
  ].join('\n'),
  steps: [
    { caption: 'Only if you opt in.' },
    { caption: 'Secrets removed in the app.' },
    { caption: 'Only the labels you name.' },
    { caption: 'The agent reads, never writes.' },
    { caption: 'What it reads can reach a model.' },
  ],
};

/** The click's writes as the console shows them: each event on a line, its change under it. */
function waitLines(): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  WRITES.forEach((write, index) => {
    const close = index === WRITES.length - 1 ? ' }' : ' },';
    lines.push(`  { "msSinceSessionStart": ${write.msSinceSessionStart}, "action": ${compactJson(write.action)},`);
    lines.push(`    "changes": ${compactJson(write.changes ?? [])}${close}`);
  });
  lines.push('] }');
  return { lines, lit: [1, lines.length - 1] };
}

const waited = waitLines();
const status = callOf(BEFORE, 'status').result as { connected: boolean; app: string; labelledPods: string[] };

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'Scenario: one click on Place order',
  alt: `An agent's console: the question, a status call and a wait_for_event call that returns ${WRITES.length} order/placed events for one click, lit.`,
  source: FROM_CAPTURE,
  prompt: 'A customer reports being charged twice after one click on "Place order". Is the page at fault?',
  note: 'Calls made by a script, not by a model. The click is a script over jsdom.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [`{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "labelledPods": ${compactJson(status.labelledPods)} }`],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson(callOf(BEFORE, 'wait_for_event').args),
      lines: waited.lines,
      lit: waited.lit,
      trimmed: "ids, types and the result's cursor left out",
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the app is connected, and Orders reports.', calls: 1 },
    { caption: 'One click, then wait_for_event: what changed after the cursor.', calls: 2 },
    { caption: `${inWords(WRITES.length)} order/placed events for one click.`, calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = { evidence, twoWrites, fix, gates, console: agentConsole };
