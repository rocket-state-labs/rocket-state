import { callOf, eventsOf, type CapturedEvent } from '../capture.ts';
import type { ConsoleData, MatrixData, TimelineData, TimelineRun, VisualData } from '../../visuals/types.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import { ADD, changeLine, LOADED, MERGE, msOf, REPLACE, STOCK, writesOf, finalBadgeOf } from './story.ts';
import type { CapturedRun } from '../capture.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="blind.timeline" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const suspects: MatrixData = {
  kind: 'matrix',
  title: 'Four suspects, one screen',
  alt: 'A table of four suspects for a vanished cart item, each with the event it would leave behind.',
  corner: 'Suspect',
  columns: [`Fits the screen, ${finalBadgeOf(REPLACE)}`, 'What the events would show'],
  rows: [
    { label: 'The click never reached the store', cells: [{ mark: 'yes' }, { text: 'no event' }] },
    { label: '`add` refused it', cells: [{ mark: 'yes' }, { text: `a \`${ADD.action}\` event with no changes` }] },
    { label: '`checkStock` removed it', cells: [{ mark: 'yes' }, { text: `a \`${STOCK.action}\` event removing the item` }] },
    { label: '`loadSavedCart` overwrote it', cells: [{ mark: 'yes' }, { text: `a \`${LOADED.action}\` event removing the item` }] },
  ],
  steps: [
    { caption: 'The screen cannot tell them apart.', rows: 4, columns: 1 },
    { caption: 'Each leaves a different event.', rows: 4, columns: 2 },
    { caption: 'Now read the real events.', rows: 4, columns: 2, isQuiet: true },
  ],
};

function timelineRun(run: CapturedRun, label?: string): TimelineRun {
  const writes = writesOf(run);
  return {
    label,
    events: writes.map((write, index) => {
      const removes = (write.event.changes ?? []).some((change) => !('after' in change));
      return {
        at: write.event.msSinceSessionStart,
        label: write.action,
        changes: (write.event.changes ?? []).map((change) => changeLine(change)),
        badge: write.badge,
        isCulprit: index === writes.length - 1 && removes,
      };
    }),
  };
}

/** The axis runs a little past the last event, to the next 400. */
const AXIS_END = Math.ceil((LOADED.event.msSinceSessionStart + 1) / 400) * 400;

const timeline: TimelineData = {
  kind: 'timeline',
  title: 'The real timeline',
  alt: `A timeline of three cart events at ${msOf(ADD)}, ${msOf(STOCK)} and ${msOf(LOADED)} milliseconds, with the badge reading ${ADD.badge}, ${STOCK.badge}, then ${LOADED.badge} under them.`,
  source: FROM_CAPTURE,
  unit: 'ms',
  from: 0,
  to: AXIS_END,
  origin: { at: 0, text: 'page opens and asks for the saved cart' },
  arrow: { from: 0, to: LOADED.event.msSinceSessionStart, text: 'server answer' },
  runs: [timelineRun(REPLACE)],
  steps: [
    { caption: `Click at ${msOf(ADD)} ms: the item goes in.`, reached: [1] },
    { caption: `${msOf(STOCK)} ms: the stock check changes nothing.`, reached: [2] },
    { caption: `${msOf(LOADED)} ms: the saved cart arrives and removes it.`, reached: [3] },
  ],
};

const [, , MERGED] = writesOf(MERGE);

const versions: TimelineData = {
  kind: 'timeline',
  title: 'Before and after the fix',
  alt: 'Two event timelines for the cart, one where the saved cart removes the item and one where it is merged and the item stays.',
  source: FROM_CAPTURE,
  unit: 'ms',
  from: 0,
  to: AXIS_END,
  runs: [timelineRun(REPLACE, 'Replace'), timelineRun(MERGE, 'Merge')],
  steps: [
    { caption: `Replace: the third event removes the item, and the screen ends on ${LOADED.badge}.`, reached: [3, 0] },
    { caption: `Merge: the third event changes only loaded, and the screen stays on ${MERGED.badge}.`, reached: [3, 3] },
    { caption: 'Same order, same events. Only what the third one changed is different.', reached: [3, 3], focus: 2 },
  ],
};

const tools: MatrixData = {
  kind: 'matrix',
  title: 'What each tool reads',
  alt: 'A grid of coding-agent tools against what each can read, with only state events returning each store write in order.',
  source: "As each tool's own documentation described it when we wrote this. These tools change.",
  corner: 'Tool',
  columns: ['Screen', 'Console', 'Network', 'Components, render timing', 'Variables while paused', 'Each store write, before and after'],
  rows: [
    { label: 'Playwright MCP', cells: ['yes', 'yes', 'yes', 'no', 'no', 'no'].map((mark) => ({ mark: mark as 'yes' | 'no' })) },
    { label: 'Chrome DevTools MCP', cells: ['yes', 'yes', 'yes', 'no', 'no', 'no'].map((mark) => ({ mark: mark as 'yes' | 'no' })) },
    {
      label: 'React DevTools for agents (experimental)',
      cells: ['no', 'no', 'no', 'yes', 'no', 'no'].map((mark) => ({ mark: mark as 'yes' | 'no' })),
    },
    { label: 'VS Code debugger', cells: ['no', 'yes', 'no', 'no', 'yes', 'no'].map((mark) => ({ mark: mark as 'yes' | 'no' })) },
    { label: 'Rocket State MCP', cells: ['no', 'no', 'no', 'no', 'no', 'yes'].map((mark) => ({ mark: mark as 'yes' | 'no' })) },
  ],
  steps: [
    { caption: 'Agents that drive a browser read the screen, the console and the network.', rows: 2, columns: 6 },
    { caption: 'Others add the components, and the variables of a paused program.', rows: 4, columns: 6 },
    { caption: 'The tools read the app at a moment. Events read it across moments.', rows: 5, columns: 6, lit: [4] },
  ],
};

/** The `status` answer, cut to what the agent reads first. */
function statusLines(run: CapturedRun): string[] {
  const status = callOf(run, 'status').result as Record<string, unknown> & { labels: Array<Record<string, unknown>> };
  const labels = status.labels.map(({ label, source, events }) => ({ label, source, events }));
  return [
    `{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "eventsHeld": ${compactJson(status.eventsHeld)},`,
    `  "labels": ${compactJson(labels)} }`,
  ];
}

/** One event as the console shows it: its time and action on one line, each change on a line of its own. */
function eventLines(event: CapturedEvent, isLast: boolean): string[] {
  const head = `  { "msSinceSessionStart": ${event.msSinceSessionStart}, "action": ${compactJson(event.action)}`;
  const close = isLast ? ' }' : ' },';
  const changes = event.changes ?? [];
  if (changes.length === 0) return [`${head}${close}`];
  return [
    `${head},`,
    ...changes.map((change, index) => {
      const opening = index === 0 ? '    "changes": [' : '                ';
      const ending = index === changes.length - 1 ? `]${close}` : ',';
      return `${opening}${compactJson(change)}${ending}`;
    }),
  ];
}

function listLines(run: CapturedRun): { lines: string[]; lit: [number, number] } {
  const events = eventsOf(run);
  const lines = ['{ "events": ['];
  let lit: [number, number] = [0, 0];
  events.forEach((event, index) => {
    const start = lines.length;
    lines.push(...eventLines(event, index === events.length - 1));
    if (index === events.length - 1) lit = [start, lines.length];
  });
  lines.push('] }');
  return { lines, lit };
}

const listed = listLines(REPLACE);
const listArgs = callOf(REPLACE, 'list_events').args;

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The agent asks',
  alt: "An agent's console: the question, a status call and a list_events call, and the third event, which removed the item, lit.",
  source: FROM_CAPTURE,
  prompt: 'What happened to the fuel cell that was added?',
  note: 'Calls made by a script of ours over MCP, as a client makes them.',
  entries: [
    { tool: 'status', args: '{}', lines: statusLines(REPLACE), trimmed: 'the rest of status left out' },
    { tool: 'list_events', args: compactJson(listArgs), lines: listed.lines, lit: listed.lit, trimmed: 'ids, types and the cursor left out' },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the app is connected, and the cart has reported.', calls: 1 },
    { caption: "list_events: the cart's writes, in order, with what each changed.", calls: 2 },
    { caption: `The third event, at ${msOf(LOADED)} ms, removed the item.`, calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  suspects,
  timeline,
  versions,
  tools,
  console: agentConsole,
};
