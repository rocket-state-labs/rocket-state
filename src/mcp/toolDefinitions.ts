/**
 * The seven tools, as an MCP client lists them. Five only read what the app reported;
 * two start and stop the server's listening, and change nothing of the app. The
 * descriptions are written for the model that will call them: when to call, what comes back.
 */

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, unknown>;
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

const SINCE = {
  type: 'string',
  description:
    'A cursor from an earlier result. Only events after it are returned. A cursor of a session that is over returns everything of the new session.',
};

const MATCH = {
  type: 'string',
  description:
    'Part of an event type ("pod/Cart", "satellite/SaveCart", "broadcast/checkout started") or of an origin ("AddButton"), in any case. Only matching events are returned.',
};

const DEPTH = {
  type: 'integer',
  minimum: 0,
  maximum: 12,
  description: 'How many levels of nested values to show (default 4). Deeper levels are summed up.',
};

function objectSchema(properties: Record<string, unknown>, required: string[] = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

export const TOOL_DEFINITIONS: ReadonlyArray<ToolDefinition> = [
  {
    name: 'status',
    title: 'Connection status',
    description:
      'Says whether this server is running (listening for an app, and at which address), whether an app is reporting to it, since when, how many events are held, and which filters are in force. Call it first, and whenever a result is unexpectedly empty: it tells "nothing happened" apart from "the server is stopped", "no app is connected" or "that pod is filtered out".',
    inputSchema: objectSchema({}),
    annotations: { title: 'Connection status', ...READ_ONLY },
  },
  {
    name: 'start_server',
    title: 'Start listening',
    description:
      'Makes this server listen for an app again after stop_server, or moves it to another port. Give "port" when the usual one is taken by another program; the app must then be given the same port: enable({ mcp: { port } }). Returns the address apps report to. Does nothing when the server is already running there.',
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
      'Returns the current value of every labelled pod of the app, and of every store of another library an adapter reports (Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, React hooks), by label, and a cursor. Give "path" (for example "Cart.items[0]") to read one part, and "depth" to see deeper. Long lists and strings are cut, and say by how much. Call it before an action and keep the cursor; pass that cursor to list_events or wait_for_event afterwards.',
    inputSchema: objectSchema({
      path: {
        type: 'string',
        description:
          'A label, optionally followed by keys and positions: "Cart", "Cart.items[2].qty". Paths the other tools return work as they are; there a label or key with a dot or a bracket in it is quoted: \'["Catalog.preview"].summary\', \'Rollout["eu.west"]\'.',
      },
      depth: DEPTH,
    }),
    annotations: { title: 'Current state', ...READ_ONLY },
  },
  {
    name: 'list_events',
    title: 'Events since a cursor',
    description:
      'Returns what happened in the app after a cursor, oldest first: each write to a labelled pod ("pod/Cart") with its origin (who made it) and the paths it changed, each change of a store of another library ("redux/Shop", "zustand/Cart", "useReducer/Checkout form") with the paths it changed and, where the library names one, its action, each reaction (a satellite, a computed pod, a listener, a rendering hook) with the pods that triggered it, and each event the app broadcast itself ("broadcast/checkout started", with its payload as "action" and its origin; it changes no state). Use it after an action in the browser to see what that action really did. The result carries the next cursor, "hasMore" when more events follow the ones returned, and "notHeld" when events between the cursor and the end of what was returned were dropped over the limit or never arrived (the app reported them, and the request did not reach this server).',
    inputSchema: objectSchema({
      since: SINCE,
      match: MATCH,
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 100,
        description: 'The most events to return (default 20).',
      },
    }),
    annotations: { title: 'Events since a cursor', ...READ_ONLY },
  },
  {
    name: 'get_event',
    title: 'One event in full',
    description:
      'Returns one event by its id: every path it changed with the value before and after, the action of a reducer, the status and arguments of an async request, the payload of a broadcast (as "action"), or what a reaction produced.',
    inputSchema: objectSchema(
      {
        id: { type: 'integer', minimum: 1, description: 'The id of an event from list_events.' },
        depth: DEPTH,
      },
      ['id'],
    ),
    annotations: { title: 'One event in full', ...READ_ONLY },
  },
  {
    name: 'wait_for_event',
    title: 'Wait for the next event',
    description:
      'Waits until an event arrives after a cursor (after now, when no cursor is given) and returns it with the events that came with it, or says that it timed out. Use it right after an action instead of pausing for a fixed time: it returns as soon as the app has reacted. Like list_events, it carries "notHeld" when events between the cursor and what it returns were dropped or never arrived.',
    inputSchema: objectSchema({
      since: SINCE,
      match: MATCH,
      timeoutMs: {
        type: 'integer',
        minimum: 0,
        maximum: 30000,
        description: 'How long to wait at most, in milliseconds (default 5000).',
      },
    }),
    annotations: { title: 'Wait for the next event', ...READ_ONLY },
  },
];

/** What a client is told about the server as a whole. */
export const SERVER_INSTRUCTIONS =
  'This server shows what a running app is doing: the current value of its labelled state ' +
  '(Rocket State pods, and the stores of Redux, Zustand, MobX, Valtio, Jotai, Recoil, ' +
  'Legend-State or React hooks that a rocket-state adapter reports), and every write and ' +
  'reaction, each with its origin and with what triggered it, and every event the app ' +
  'broadcasts with broadcast(). Use it while you drive the app in a ' +
  'browser or a simulator, to know what an action did instead of judging from the screen. A good ' +
  'loop: get_state (keep the cursor), act in the app, wait_for_event with that cursor, then ' +
  'list_events with it, and get_event for anything to look at closely. If the state is right and ' +
  'the screen is not, the fault is in rendering; if no event followed the action, the action ' +
  'never reached the state. Only things created with { identify }, stores connected to an ' +
  'adapter, and broadcasts appear. ' +
  'status also says whether the server is listening; stop_server and start_server turn that off ' +
  'and on.';
