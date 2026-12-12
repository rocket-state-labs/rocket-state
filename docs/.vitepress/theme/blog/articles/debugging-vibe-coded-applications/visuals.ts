import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, ConsoleEntry, FlowData, MatrixData, VisualData } from '../../visuals/types.ts';
import { DEFAULT_MCP_HOST, DEFAULT_MCP_PORT } from '../../../../../../src/mcp/wire.ts';
import { callOf, type CapturedRun } from '../capture.ts';
import { BEFORE, FACTS, FIXED, waitedFor } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="debug.click" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';
const IDEA = 'A drawing of the idea, not of a capture';

const links: VisualData = {
  kind: 'drawing',
  component: 'ThreeLinks',
  title: 'Three links a bug can hide in',
  alt: 'A chain of click, state and screen, with the three places a bug can hide numbered along it and one question for each.',
  source: IDEA,
  markdown: [
    'A click changes the state, and the screen is drawn from the state. A bug sits in one of three links:',
    '',
    '1. Click to state: did any state change at all?',
    '2. The state itself: what was it before, and after?',
    '3. State to screen: does the state already hold the answer?',
  ].join('\n'),
  steps: [
    { caption: 'The screen is all you can see.' },
    { caption: 'Behind it is what the app remembers: the state.' },
    { caption: 'Did the click change the state? If no event arrived, the bug is here.' },
    { caption: 'Did it change to the right value? Read the value before and after.' },
    { caption: 'Is the state right and the screen old? Then the bug is here.' },
    { caption: 'Three links, one question each.' },
  ],
};

const flow: FlowData = {
  kind: 'flow',
  title: 'Who talks to whom',
  alt: 'The app reports its state to a server on your machine, and the coding agent only reads from that server; nothing flows back into the app.',
  source: IDEA,
  columns: ['Your app', 'On your machine', 'Your agent'],
  parties: [
    { id: 'store', label: 'Cart', detail: 'Zustand, with its reporter', column: 0, row: 0 },
    { id: 'server', label: 'Rocket State MCP', detail: `${DEFAULT_MCP_HOST}:${DEFAULT_MCP_PORT}`, column: 1, row: 0, isOurs: true },
    { id: 'client', label: 'Claude Code', detail: 'the coding agent', column: 2, row: 0 },
  ],
  links: [
    { from: 'store', to: 'server', label: 'what changed, in development' },
    { from: 'client', to: 'server', label: 'status, wait_for_event' },
    { from: 'server', to: 'store', label: 'never writes to the app', isAbsent: true },
  ],
  steps: [
    { caption: "You click, or a browser tool does. The cart's reporter sends what changed to the server on your machine.", links: 1 },
    { caption: 'The agent asks with status and wait_for_event, and reads the answer.', links: 2 },
    { caption: 'Nothing flows back: the server never writes to the app.', links: 3 },
  ],
};

const checklist: MatrixData = {
  kind: 'matrix',
  title: 'Seven steps, whatever your tool is',
  alt: 'A seven-step debugging checklist, with the two steps about looking at the state lit.',
  corner: 'Step',
  columns: ['What you do'],
  rows: [
    { label: '1', cells: [{ text: 'Write the bug as three lines: steps, expected, actual.' }] },
    { label: '2', cells: [{ text: 'Make it happen on demand.' }] },
    { label: '3', cells: [{ text: 'Look at the state before and after one click.' }] },
    { label: '4', cells: [{ text: 'Name the link: click to state, the state itself, or state to screen.' }] },
    { label: '5', cells: [{ text: 'Name one cause, in one sentence.' }] },
    { label: '6', cells: [{ text: 'Fix only that cause, with a test that fails first.' }] },
    { label: '7', cells: [{ text: 'Run all the tests, and remove the debugging code.' }] },
  ],
  steps: [
    { caption: 'First, a bug you can describe and repeat.', rows: 2, columns: 1 },
    { caption: 'Steps 3 and 4: evidence goes here.', rows: 4, columns: 1, lit: [2, 3] },
    { caption: 'Then one cause, one fix, and every test.', rows: 7, columns: 1, lit: [2, 3] },
  ],
};

/** The `status` answer, cut to what the agent reads first. */
function statusEntry(run: CapturedRun): ConsoleEntry {
  const status = callOf(run, 'status').result as Record<string, unknown> & { labels: Array<Record<string, unknown>> };
  const labels = status.labels.map(({ label, source, events }) => ({ label, source, events }));
  return {
    tool: 'status',
    args: '{}',
    lines: [
      `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "eventsHeld": ${compactJson(status.eventsHeld)},`,
      `  "labels": ${compactJson(labels)} }`,
    ],
    trimmed: 'the rest of status left out',
  };
}

/** The wait after the click: its events, one change a line, lit. */
function waitEntry(run: CapturedRun): ConsoleEntry {
  const { events, timedOut, args } = waitedFor(run);
  const shownArgs = compactJson({ since: '<cursor>', detail: args.detail, timeoutMs: args.timeoutMs });
  if (events.length === 0) {
    return { tool: 'wait_for_event', args: shownArgs, lines: [`{ "events": [], "timedOut": ${timedOut} }`], lit: [0, 1], trimmed: 'the cursor left out' };
  }
  const lines = ['{ "events": ['];
  for (const event of events) {
    lines.push(`  { "type": ${compactJson(event.type)},`, '    "changes": [');
    for (const change of event.changes ?? []) {
      // A change too long for the window keeps its path on one line and its values on the next
      const { path, ...values } = change;
      const whole = compactJson(change);
      if (whole.length <= 60) lines.push(`      ${whole},`);
      else lines.push(`      { "path": ${compactJson(path)},`, `        ${compactJson(values).slice(2)},`);
    }
    lines[lines.length - 1] = lines[lines.length - 1].replace(/,$/, '');
    lines.push('  ] }');
  }
  lines.push(`], "timedOut": ${timedOut} }`);
  return { tool: 'wait_for_event', args: shownArgs, lines, lit: [1, lines.length - 1], trimmed: 'ids, times and the cursor left out' };
}

function stateEntry(run: CapturedRun): ConsoleEntry {
  const call = callOf(run, 'get_state');
  const { state } = call.result as { state: Record<string, unknown> };
  const { add: _functionTag, ...values } = state;
  return { tool: 'get_state', args: compactJson(call.args), lines: [`{ "state": ${compactJson(values)} }`], trimmed: 'the cart\'s add function left out' };
}

const click: ConsoleData = {
  kind: 'console',
  title: 'One click, before the fix',
  alt: 'An agent console: status says the app is connected, the wait after the click returns no event and times out, and the cart still holds nothing.',
  source: FROM_CAPTURE,
  prompt: 'Add to cart does nothing. Did the click change any state?',
  note: 'Calls made by a script, not by a model.',
  entries: [statusEntry(BEFORE), waitEntry(BEFORE), stateEntry(BEFORE)],
  steps: [
    { caption: 'The question, before anyone edits code.', calls: 0 },
    { caption: 'status: the app is connected, and the cart has reported once.', calls: 1 },
    { caption: `One click, then no event: the click never reached the state. The screen still says ${FACTS.badgeBefore}.`, calls: 2, isLit: true },
    { caption: 'The cart holds nothing. The first link is the one to read.', calls: 3 },
  ],
};

const fixed: ConsoleData = {
  kind: 'console',
  title: 'The same click, after the fix',
  alt: `An agent console: after one guard line is deleted, the same click returns a ${FACTS.fixedType} event that adds the fuel cell and moves the total from ${FACTS.totalBefore} to ${FACTS.totalAfter}.`,
  source: FROM_CAPTURE,
  prompt: 'Did the click change any state now?',
  note: 'Calls made by a script, not by a model.',
  entries: [statusEntry(FIXED), waitEntry(FIXED)],
  steps: [
    { caption: 'The same question, on the fixed shop.', calls: 0 },
    { caption: 'status: connected, the cart reported once.', calls: 1 },
    { caption: `The click arrives as an event: the fuel cell goes in, the total moves from ${FACTS.totalBefore} to ${FACTS.totalAfter}.`, calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  links,
  checklist,
  flow,
  click,
  fixed,
};
