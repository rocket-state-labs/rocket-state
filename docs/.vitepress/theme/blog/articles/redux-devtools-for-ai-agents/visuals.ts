import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixCell, MatrixData, VisualData } from '../../visuals/types.ts';
import { callOf } from '../capture.ts';
import { APPLIED, BUG, BUG_WAIT, changeLine, FIXED_WAIT, finalTotalOf, FIXED, isHeartbeat, LISTS, RECALCULATED, type ReduxEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="reduxagent.loop" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';
const heartbeats = LISTS.all.filter(isHeartbeat).length;
const cartEvents = LISTS.all.length - heartbeats;

const readers: DrawingData = {
  kind: 'drawing',
  component: 'TwoReaders',
  title: 'The same actions, two ways of reading',
  alt: `Two columns showing the same ${LISTS.all.length} actions, one scanned by a person, one filtered by a call down to ${cartEvents}.`,
  source: `${FROM_CAPTURE}; the list on the left is drawn after Redux's tutorial, not the extension itself`,
  markdown: `The ${LISTS.all.length} actions after the first cursor, in order: ${heartbeats} \`ui/heartbeat\` and ${cartEvents} of the cart (${LISTS.all
    .filter((event) => !isHeartbeat(event))
    .map((event) => `\`${event.action?.type ?? event.type}\``)
    .join(', ')}). A person scrolls the whole list; a call with \`except: { action: "heartbeat" }\` returns the ${cartEvents}.`,
  steps: [
    { caption: `${LISTS.all.length} actions after the cursor.` },
    { caption: `${heartbeats} are heartbeats.` },
    { caption: `The call leaves ${cartEvents}.` },
  ],
};

const loop: DrawingData = {
  kind: 'drawing',
  component: 'LoopLine',
  title: 'A cursor and a wait',
  alt: 'A timeline where a caller keeps a cursor, a user applies a coupon, and one wait call returns the two events that followed.',
  source: FROM_CAPTURE,
  markdown: `\`status\` returns a cursor (\`${String(BUG_WAIT.args.since)}\`); heartbeats pass; the user applies the coupon; \`wait_for_event\`, with the heartbeats left out, returns the two events that followed: \`${APPLIED.action?.type ?? ''}\` and \`${RECALCULATED.action?.type ?? ''}\`.`,
  steps: [
    { caption: 'Keep the cursor.' },
    { caption: 'Heartbeats tick past. The wait lets them go.' },
    { caption: 'The user applies the coupon: something after the cursor, with the heartbeats left out.' },
    { caption: 'One call returns the click and what it caused.' },
  ],
};

const eventText = (event: ReduxEvent) => `${event.action?.type ?? event.type}: ${(event.changes ?? []).map(changeLine).join(', ') || 'no changes'}`;

const fix: DrawingData = {
  kind: 'drawing',
  component: 'BeforeAfter',
  title: 'Before and after the fix',
  alt: 'Two pairs of cart events, one where the second lowers the total a second time, and one where it changes nothing.',
  source: `${FROM_CAPTURE}, one run each`,
  markdown: [
    `- **Before** (total ${finalTotalOf(BUG)}): ${BUG_WAIT.events.map(eventText).join('; ')}.`,
    `- **After** (total ${finalTotalOf(FIXED)}): ${FIXED_WAIT.events.map(eventText).join('; ')}.`,
  ].join('\n'),
  steps: [
    { caption: `Before: the second event takes the total from ${String(RECALCULATED.changes?.[0]?.before)} to ${finalTotalOf(BUG)}.` },
    { caption: `After: the second event changes nothing, and the total stays ${finalTotalOf(FIXED)}.` },
    { caption: 'Same order, same two events. The second one changes nothing.' },
  ],
};

/** What each reader documents, as the pages we read describe them. */
const CAPABILITIES: Array<[string, string, string]> = [
  ['Shows dispatched actions', 'yes', 'yes'],
  ['Shows what each changed', 'yes', 'yes'],
  ['Time travel', 'yes', 'no'],
  ['The stack of the dispatch', 'when `trace` is on', 'no'],
  ['A cursor to resume from', 'not described', 'yes'],
  ['Wait for a matching event', 'not described', 'yes'],
  ['Filters in the call', 'not described', 'yes'],
  ['Dispatches or replaces state', 'not described', 'no'],
];
const cellOf = (value: string): MatrixCell => (value === 'yes' || value === 'no' ? { mark: value } : { text: value });

const compare: MatrixData = {
  kind: 'matrix',
  title: 'What each documents',
  alt: 'A grid comparing what Redux DevTools and the Rocket State server each document, with time travel and stack traces on one side and cursor, wait and filters on the other.',
  source: 'As documented when we wrote this; both change. "Not described": not in the pages we read',
  corner: 'What it does',
  columns: ['Redux DevTools extension', 'Rocket State server, Redux store'],
  rows: CAPABILITIES.map(([label, extension, server]) => ({ label, cells: [cellOf(extension), cellOf(server)] })),
  steps: [
    { caption: 'A person reads a list: actions, diffs, time travel, the stack.', rows: 4, columns: 2 },
    { caption: 'A program asks: a cursor, a wait, filters in the call.', rows: 8, columns: 2, lit: [4, 5, 6] },
    { caption: 'Different readers. Different strengths.', rows: 8, columns: 2 },
  ],
};

/** An event as the console shows it: its action on one line, its changes on the next. */
function consoleLines(event: ReduxEvent, isLast: boolean): string[] {
  const close = isLast ? ' }' : ' },';
  const changes = event.changes ?? [];
  return [
    `  { "action": ${compactJson(event.action)},`,
    '    "changes": [',
    ...changes.map((change, index) => `      ${compactJson(change)}${index === changes.length - 1 ? `]${close}` : ','}`),
  ];
}

const resultLines = ['{ "events": [', ...BUG_WAIT.events.flatMap((event, index) => consoleLines(event, index === BUG_WAIT.events.length - 1)), `], "timedOut": ${String(BUG_WAIT.timedOut)} }`];
const status = callOf(BUG, 'status').result as { connected: boolean; app: string };

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The script asks',
  alt: 'A console with a status call and a wait_for_event call that leaves the heartbeats out and returns two cart events, the second lit.',
  source: FROM_CAPTURE,
  prompt: `Why does the cart end at ${finalTotalOf(BUG)}?`,
  note: 'Calls made by a script, not by a model.',
  entries: [
    { tool: 'status', args: '{}', lines: [`{ "connected": ${String(status.connected)}, "app": ${JSON.stringify(status.app)}, "cursor": "…" }`], trimmed: 'the rest of status left out' },
    {
      tool: 'wait_for_event',
      args: compactJson({ ...BUG_WAIT.args, since: '…' }),
      lines: resultLines,
      lit: [resultLines.length - 4, resultLines.length - 1],
      trimmed: 'ids, times, types and the cursor left out',
    },
  ],
  steps: [
    { caption: 'The question, as a reader would ask it.', calls: 0 },
    { caption: 'status: the app is connected; keep the cursor it returns.', calls: 1 },
    { caption: 'wait_for_event: the next events that are not heartbeats.', calls: 2 },
    { caption: `The second, ${String(RECALCULATED.msSinceSessionStart - APPLIED.msSinceSessionStart)} ms later, takes the discount off again.`, calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  readers,
  loop,
  fix,
  compare,
  console: agentConsole,
};
