import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, MatrixRow, VisualData } from '../../visuals/types.ts';
import { callOf } from '../capture.ts';
import { ELEVEN, LABELS, MATCHES, ROWS } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="elevenstores.shape" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository, one process, one session';

const session: DrawingData = {
  kind: 'drawing',
  component: 'OneSession',
  title: 'Who talks to whom',
  alt: 'Several state libraries each reporting through one adapter call into one session and one local server that a coding agent reads.',
  source: 'Conceptual, from the docs on running several libraries in one session',
  markdown:
    'Conceptual. A Redux store, a Zustand store, a TanStack Query cache and a pod in one app, each with its one call (`reduxReporter()`, `zustandReporter()`, `reportQueryClient()`; the pod through the bridge), all reporting into one session, to `npx rocket-state mcp` on your machine, which the agent reads with `status`, `wait_for_event`, `list_events`, `get_state` and `find_in_state`.',
  steps: [
    { caption: 'Your state lives in several libraries.' },
    { caption: 'One call each. Nothing is migrated.' },
    { caption: 'One session per program, to one server on your machine.' },
    { caption: 'Same shape, whichever library wrote it.' },
  ],
};

/** A path with the fuel cell's place set in backticks, which the matrix draws as code. */
const code = (text: string) => `\`${text}\``;

const rows: MatrixRow[] = ROWS.map((row) => ({
  label: code(row.type),
  cells: [{ text: row.action === undefined ? 'none' : code(row.action) }, { text: code(row.path) }],
}));

/** The rows whose path is not `<label>.items[0]`: the libraries that keep the value another way. */
const DIFFERING = ROWS.map((row, index) => ({ row, index }))
  .filter(({ row }) => !/^\w+\.items\[0\]$/.test(row.path))
  .map(({ index }) => index);

const shape: MatrixData = {
  kind: 'matrix',
  title: 'One write, eleven stores',
  alt: 'Eleven rows, one per store, each with its event type, the action it names and the path where the fuel cell went.',
  source: FROM_CAPTURE,
  corner: 'Event type',
  columns: ['Action', 'Path that changed'],
  rows,
  steps: [
    { caption: 'The same write, as the events arrived: Redux, Zustand, MobX.', rows: 3, columns: 2 },
    { caption: 'Every store reports an event of the same shape.', rows: 8, columns: 2 },
    { caption: `All ${ROWS.length}: the label, then where in the value.`, rows: ROWS.length, columns: 2 },
    { caption: "The paths differ as each library keeps the value: a slice, a context, a query's data, the atom itself.", rows: ROWS.length, columns: 2, lit: DIFFERING },
    { caption: `find_in_state found the fuel cell in all ${MATCHES.length}.`, rows: ROWS.length, columns: 2 },
  ],
};

/** What names the cause, library by library, as docs/agent/events.md lists it. */
const CAUSES: Array<[string, string, string]> = [
  ['Redux, Redux Toolkit', 'The Redux action', 'no'],
  ['Zustand', 'The name given to `set()`', '`persist` for a hydration, `reset` for a reset'],
  ['MobX', 'The outermost action, with its arguments', 'no'],
  ['Jotai', 'The atom written', 'no'],
  ['XState, XState Store', 'The event', 'The actor that sent it'],
  ['TanStack Query', 'The action of the cache', '`setQueryData`, for your own write'],
  ['React `useReducer`', 'The action', 'The component that called, React 19.1+'],
  ['Valtio', 'no', 'no'],
  ['Recoil', 'no', 'no'],
  ['Legend-State', 'no', '`sync` or `persist`, in version 3'],
  ['React `useState`', 'no', 'The component that called, React 19.1+'],
];

const cause: MatrixData = {
  kind: 'matrix',
  title: 'What names the cause',
  alt: 'A grid showing that every library reports what changed, and the action or origin each one names for the change.',
  source: 'As docs/agent/events.md lists it for 0.1 alpha',
  corner: 'Library',
  columns: ['What changed', 'Action', 'Origin'],
  rows: CAUSES.map(([label, action, origin]) => ({
    label,
    cells: [{ mark: 'yes' }, action === 'no' ? { mark: 'no' } : { text: action }, origin === 'no' ? { mark: 'no' } : { text: origin }],
  })),
  steps: [
    { caption: 'Every library reports what changed.', rows: CAUSES.length, columns: 1 },
    { caption: 'Most name the action that changed it.', rows: CAUSES.length, columns: 2 },
    { caption: 'Where a library names no cause, the event shows what changed, path by path.', rows: CAUSES.length, columns: 3, lit: [7, 8, 9, 10] },
  ],
};

const listed = ROWS.map((row, index) => {
  const action = row.action === undefined ? '' : `, "action": ${JSON.stringify(row.action)}`;
  return `  { "type": ${JSON.stringify(row.type)}${action} }${index === ROWS.length - 1 ? '' : ','}`;
});
const found = MATCHES.map((match) => `  ${match.path}`);

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The console of our script',
  alt: 'A console with a status call, a list_events call returning one event per store and a find_in_state call finding the fuel cell in every store.',
  source: FROM_CAPTURE,
  prompt: 'Where did the fuel cell go?',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [`{ "connected": true, "labels": ${LABELS.length} }`],
      trimmed: 'the labels themselves, the cursor and the counts left out',
    },
    {
      tool: 'list_events',
      args: compactJson({ ...callOf(ELEVEN, 'list_events').args, since: '…' }),
      lines: ['{ "events": [', ...listed, '] }'],
      trimmed: "ids, times, changes, the cursor and TanStack Query's other events left out",
    },
    {
      tool: 'find_in_state',
      args: compactJson(callOf(ELEVEN, 'find_in_state').args),
      lines: ['{ "matches": [', ...found, '] }'],
      lit: [1, 1 + found.length],
      trimmed: 'each match as its path alone, unquoted',
    },
  ],
  steps: [
    { caption: 'The question our script stands in for.', calls: 0 },
    { caption: 'status: one session, every store under its own label.', calls: 1 },
    { caption: 'list_events: one event per store, in the order they arrived.', calls: 2 },
    { caption: `find_in_state: ${MATCHES.length} matches, one in each store.`, calls: 3, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  session,
  shape,
  cause,
  console: agentConsole,
};
