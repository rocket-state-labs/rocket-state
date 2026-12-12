import { LARGEST_MOST_CHARACTERS } from './budget';
import {
  CURSOR,
  DEPTH,
  DETAIL,
  FILTERS,
  MATCH,
  MAX_CHARS,
  objectSchema,
  SINCE,
  type ObjectSchema,
} from './toolArgumentSchemas';

/**
 * The eight tools, as an MCP client lists them. Six only read what the app reported;
 * two start and stop the server's listening, and change nothing of the app. The
 * descriptions are written for the model that will call them: when to call, what comes back.
 */

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  /** What the tool takes: `callTool` refuses any other argument. */
  inputSchema: ObjectSchema;
  annotations: Record<string, unknown>;
  /**
   * What a client is told beyond the protocol's own fields, each key for the client that
   * knows it: another ignores it.
   */
  _meta?: Record<string, unknown>;
}

/** Nothing here writes, deletes, or reaches beyond this machine. */
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/** Starts or stops this server's own listening. Nothing of the app is written or deleted. */
const SERVER_CONTROL = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/**
 * For the tools that take `maxChars`. Claude Code saves a text result longer than 50,000
 * characters to a file instead of showing it, unless the tool declares under this key
 * how long its results may be (500,000 at most). The most `maxChars` allows is above
 * 50,000, so it is declared: a caller that asks for the largest result is shown it.
 */
const LARGEST_RESULT = { 'anthropic/maxResultSizeChars': LARGEST_MOST_CHARACTERS };

export const TOOL_DEFINITIONS: ReadonlyArray<ToolDefinition> = [
  {
    name: 'status',
    title: 'Connection status',
    description:
      'Says whether this server is running (listening for an app, and at which address), whether an app is reporting to it, and a cursor that marks now: call it before an action and pass that cursor to wait_for_event after. Lists each label the app reports (most recently changed first) with its source, its event count and how long since it changed, and says when one ended, when two stores share a label, and when one keeps being reported with unchanged content (a value made anew on every render). Counts the events held that carry an error, and names the latest: call it after acting to learn whether something threw. Call it first, and whenever a result is unexpectedly empty: it tells "nothing happened" apart from "the server is stopped", "no app is connected" or "that label is filtered out".',
    inputSchema: objectSchema({}),
    annotations: { title: 'Connection status', ...READ_ONLY },
  },
  {
    name: 'start_server',
    title: 'Start listening',
    description:
      'Makes this server listen for an app again after stop_server, or moves it to another port. Give "port" when the usual one is taken by another program; the app must then be given the same port. Returns the address apps report to. Does nothing when the server is already running there.',
    inputSchema: objectSchema({
      port: {
        type: 'integer',
        minimum: 1,
        maximum: 65535,
        description: 'The port to listen on. Without it, the port the server had.',
      },
    }),
    annotations: { title: 'Start listening', ...SERVER_CONTROL },
  },
  {
    name: 'stop_server',
    title: 'Stop listening',
    description:
      'Makes this server stop listening and give up its port: no app can report until start_server is called. What was already received is kept and can still be read. Use it to free the port, or to stop collecting. A server that was started without standard input and output (--no-stdio) ends for good, since nothing could reach it to start it again.',
    inputSchema: objectSchema({}),
    annotations: { title: 'Stop listening', ...SERVER_CONTROL },
  },
  {
    name: 'get_state',
    title: 'Current state',
    description:
      'Returns the current value of every label the app reports (the stores of Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React hooks an adapter reports, and labelled Rocket State pods), and a cursor. Give "path" (for example "Cart.items[0]") or "paths" to read parts, and "depth" to see deeper. Long lists and strings are cut and say by how much, and the whole result fits "maxChars": a state too large for it comes back as an outline (each label\'s source, kind, size and first keys), and a part too deep for it is shown less deep, with the depth used.',
    inputSchema: objectSchema({
      path: {
        type: 'string',
        description:
          'A label, optionally followed by keys and positions: "Cart", "Cart.items[2].qty". Paths the other tools return work as they are; there a label or key with a dot or a bracket in it is quoted: \'["Catalog.preview"].summary\', \'Rollout["eu.west"]\'.',
      },
      paths: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 20,
        description: 'Several paths to read in one call; the result has each value by its path.',
      },
      depth: DEPTH,
      maxChars: MAX_CHARS,
    }),
    annotations: { title: 'Current state', ...READ_ONLY },
    _meta: LARGEST_RESULT,
  },
  {
    name: 'find_in_state',
    title: 'Find in the state',
    description:
      'Finds where a key or a value is in every label at once: "ada@example.com", "userId", an id. Give "text" (a part, in any case) or "pattern" (a regular expression, in any case). Returns each path that matches, whether its key or its value did, and a short excerpt of its value; read more of one with get_state.',
    inputSchema: objectSchema({
      text: { type: 'string', description: 'A part of a key or a value, in any case.' },
      pattern: {
        type: 'string',
        maxLength: 200,
        description: 'A regular expression (JavaScript), matched in any case, instead of "text".',
      },
      in: {
        type: 'string',
        enum: ['keys', 'values', 'both'],
        description: 'Match keys, values, or both (the default).',
      },
      path: { type: 'string', description: 'Search only inside this path ("Shop.users").' },
      maxResults: {
        type: 'integer',
        minimum: 1,
        maximum: 100,
        description: 'The most matches to return (default 20).',
      },
    }),
    annotations: { title: 'Find in the state', ...READ_ONLY },
  },
  {
    name: 'list_events',
    title: 'Events since a cursor',
    description:
      'Returns what happened in the app after a cursor, oldest first: each change of a store ("redux/Shop", "zustand/Cart", "useState/Filter") with the paths it changed and, where the library names one, its action; each write to a pod ("pod/Cart") with its origin; each reaction (a satellite, a computed pod, a rendering hook) with what triggered it; each event the app broadcast ("broadcast/checkout started", payload as "action", no state); each label whose report ended ("ended": true); and each thing that threw, with "error": a store\'s action (its label, the action, no change) or an uncaught error, unhandled rejection or failed reaction (source "error"). "changedInPlace": true marks a store\'s state mutated in place, which its subscribers missed. A change in a list whose items moved is reported by item: "inserted" and "removed" at their positions, and one "reordered". Filter with source, label, path, action, error and except. "detail": "changes" adds each change\'s value before and after. The result carries the next cursor, "hasMore" when more events follow, and "notHeld" when events after the cursor were dropped over the limit or never arrived.',
    inputSchema: objectSchema({
      since: SINCE,
      cursor: CURSOR,
      match: MATCH,
      ...FILTERS,
      detail: DETAIL,
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 100,
        description: 'The most events to return (default 20).',
      },
      maxChars: MAX_CHARS,
    }),
    annotations: { title: 'Events since a cursor', ...READ_ONLY },
    _meta: LARGEST_RESULT,
  },
  {
    name: 'get_event',
    title: 'One event in full',
    description:
      'Returns one event by its id, deeper than a list shows it: every path it changed with the value before and after, its whole action (a reducer\'s, the status and arguments of a request, a broadcast\'s payload), what triggered it, or what a reaction produced. The whole value after a change of state only with include: "value".',
    inputSchema: objectSchema(
      {
        id: { type: 'integer', minimum: 1, description: 'The id of an event from a list.' },
        depth: DEPTH,
        include: {
          type: 'string',
          enum: ['value'],
          description: '"value" adds the whole value the label held after the event.',
        },
        maxChars: MAX_CHARS,
      },
      ['id'],
    ),
    annotations: { title: 'One event in full', ...READ_ONLY },
    _meta: LARGEST_RESULT,
  },
  {
    name: 'wait_for_event',
    title: 'Wait for the next event',
    description:
      'Waits until an event arrives after a cursor (after now, when no cursor is given) and returns the events, shown as list_events shows them, or says that it timed out. Use it right after an action instead of pausing for a fixed time. Filters (source, label, path, action, error, except) say which event to wait for: action: "fulfilled" waits for a request to finish. "settleMs" keeps collecting until that long passes with no further event, so a click, its request and its answer come back together. On a timeout, "notMatching" counts the events the filters left out. Like list_events, it carries "notHeld" when events were dropped or never arrived.',
    inputSchema: objectSchema({
      since: SINCE,
      cursor: CURSOR,
      match: MATCH,
      ...FILTERS,
      detail: DETAIL,
      timeoutMs: {
        type: 'integer',
        minimum: 0,
        maximum: 30000,
        description: 'How long to wait for the first event, in milliseconds (default 5000).',
      },
      settleMs: {
        type: 'integer',
        minimum: 0,
        maximum: 10000,
        description:
          'After the first event, keep collecting until this many milliseconds pass with none (default 0). The whole call lasts 30 s at most.',
      },
      maxChars: MAX_CHARS,
    }),
    annotations: { title: 'Wait for the next event', ...READ_ONLY },
    _meta: LARGEST_RESULT,
  },
];

/** What a client is told about the server as a whole. Clients cut long ones: keep it short. */
export const SERVER_INSTRUCTIONS =
  'This server shows the state of a running app and what changed it: the stores of Redux, ' +
  'Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React ' +
  'hooks that a rocket-state adapter reports, Rocket State pods created with { identify }, ' +
  'each under its label, and ' +
  'what the app sends with broadcast(). Use it while you drive the app in a browser or a ' +
  'simulator, to know what an action did instead of judging from the screen. The loop: status ' +
  '(its cursor marks now), act in the app, then wait_for_event with that cursor; it returns ' +
  'the events, and with detail: "changes" each value before and after. get_event only for more ' +
  'of one event. Filters (source, label, path, action, error, except) and settleMs say what to wait ' +
  'for. get_state reads values, find_in_state finds where a key or value is. An event names ' +
  "its action where the library has one and its origin where the app gave one; a pod's " +
  'reaction names what triggered it. An event with "error" is something that threw (a ' +
  'store\'s action, a reaction, an uncaught error); status counts them. "changedInPlace" is ' +
  'state mutated in place, which subscribers miss. If the state is right and the screen is ' +
  'not, the fault is in rendering. If no event followed an action, the action did not reach the reported state, ' +
  'unless it changed the state in place, the field is not observed, or another instance of ' +
  'the store took it. status lists each label, says whether the server is listening, and ' +
  'counts reports that repeat unchanged content; stop_server and start_server turn listening ' +
  'off and on. A value shown as { "__type": "Redacted" } was kept in the app by the name of its ' +
  'key (a password, a token): that is no fault, and a change from one such value to another ' +
  'is not shown.';
