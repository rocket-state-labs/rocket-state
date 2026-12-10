import { boundValue, DEFAULT_DEPTH } from './bounded';
import type { EventQuery, EventStore, StoredEvent } from './eventStore';
import { readPath, readQuotedName, type PathRead } from './paths';
import {
  boundNames,
  describeEvent,
  describeStatus,
  formatCursor,
  latestCursor,
  NOT_CONNECTED_HINT,
  parseCursor,
  summarizeEvent,
} from './eventViews';
import { NO_CONTROL_MESSAGE, STOPPED_HINT, type ServerControl } from './serverControl';

/** A call the caller can put right: a wrong argument, an id that is not held. Its message goes to the model. */
export class ToolInputError extends Error {}

type ToolArguments = Record<string, unknown>;
type ToolResult = Record<string, unknown>;

const DEFAULT_EVENT_COUNT = 20;
const MOST_EVENTS_RETURNED = 100;
const DEFAULT_WAIT_MS = 5000;
const LONGEST_WAIT_MS = 30000;

function readInteger(
  toolArguments: ToolArguments,
  name: string,
  fallback: number,
  lowest: number,
  highest: number,
): number {
  const value = toolArguments[name];
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < lowest || value > highest) {
    throw new ToolInputError(`"${name}" must be a whole number from ${lowest} to ${highest}`);
  }
  return value;
}

function readText(toolArguments: ToolArguments, name: string): string | undefined {
  const value = toolArguments[name];
  if (value !== undefined && typeof value !== 'string') {
    throw new ToolInputError(`"${name}" must be a string`);
  }
  return value;
}

/** The query `since` and `match` ask for. Without `since`, events are wanted from `defaultAfterId` on. */
function readQuery(
  store: EventStore,
  toolArguments: ToolArguments,
  defaultAfterId: number,
  limit: number,
): EventQuery {
  const since = readText(toolArguments, 'since');
  const match = readText(toolArguments, 'match');
  if (since === undefined) {
    return { sessionNumber: store.sessionNumber, afterId: defaultAfterId, match, limit };
  }
  const cursor = parseCursor(since);
  if (cursor === undefined) {
    throw new ToolInputError(`"since" must be a cursor from an earlier result, not "${since}"`);
  }
  return { sessionNumber: cursor.sessionNumber, afterId: cursor.eventId, match, limit };
}

/** The events found, the cursor to go on from, and what the caller should know about gaps. */
function describeEvents(store: EventStore, query: EventQuery, events: StoredEvent[]): ToolResult {
  const lastReturnedId = events.length > 0 ? events[events.length - 1].id : store.lastEventId;
  // (A full page has more only if an event it would have taken follows it)
  const hasMore = events.length === query.limit && store.hasEventsAfter(query, lastReturnedId);
  const pageEndId = hasMore ? lastReturnedId : store.lastEventId;
  const result: ToolResult = {
    events: events.map((event) => summarizeEvent(event, store)),
    // With more to come the next call goes on after the last event returned
    cursor: formatCursor({ sessionNumber: store.sessionNumber, eventId: pageEndId }),
  };
  if (hasMore) {
    result.hasMore = true;
  }
  // What did not arrive is told on the page whose range it falls in: an agent that
  // goes on from this cursor would otherwise never hear of it
  const notHeldCount = store.countNotHeld(query, pageEndId);
  if (notHeldCount > 0) {
    result.notHeld = `${notHeldCount} events after the cursor are no longer held or never arrived`;
  }
  // (A cursor from before any app reported: the first session after it restarts nothing)
  if (
    query.sessionNumber !== store.sessionNumber &&
    query.sessionNumber !== store.noSessionNumber
  ) {
    result.sessionRestarted =
      'The app started a new session after that cursor (a reload, or enable() again): these are the events of the new session';
  }
  return result;
}

function getState(store: EventStore, toolArguments: ToolArguments): ToolResult {
  const depth = readInteger(toolArguments, 'depth', DEFAULT_DEPTH, 0, 12);
  const path = readText(toolArguments, 'path');
  if (path === undefined || path === '') {
    const wholeState = Object.fromEntries(store.state);
    return { cursor: latestCursor(store), state: boundValue(wholeState, depth) };
  }
  const { wasFound, value } = readLabelledPath(store, path);
  if (!wasFound) {
    const { shown, moreCount } = boundNames(Array.from(store.state.keys()));
    const labels = shown.join(', ') || 'none yet';
    const more = moreCount > 0 ? ` and ${moreCount} more` : '';
    throw new ToolInputError(`Nothing at "${path}". Labelled pods: ${labels}${more}`);
  }
  return { cursor: latestCursor(store), path, state: boundValue(value, depth) };
}

/**
 * The value at a path as the tools write one (`labelInPath`): a quoted first step is a
 * label exactly (`["Catalog.preview"].summary`), and a bare one is the label up to the
 * first `.` or `[` (`Catalog.preview` is the field `preview` of `Catalog`).
 *
 * Only when no pod has that bare label at all is the path taken to begin with the
 * longest label that fits it, dots and brackets included: a path written before labels
 * were quoted, or typed by a person (`app.config.theme`). That can never hide a pod
 * whose label is the bare first step.
 */
function readLabelledPath(store: EventStore, path: string): PathRead {
  const label = findLabel(store, path);
  if (label === undefined) {
    return { wasFound: false, value: undefined };
  }
  return readPath(store.state.get(label.name), path.slice(label.length));
}

/** The label a path begins with, and how many characters of the path it takes. */
function findLabel(store: EventStore, path: string): { name: string; length: number } | undefined {
  const quoted = /^\[("(?:[^"\\]|\\.)*")\]/.exec(path);
  if (quoted !== null) {
    const name = readQuotedName(quoted[1]);
    return name !== undefined && store.state.has(name)
      ? { name, length: quoted[0].length }
      : undefined;
  }
  const bareName = (/^[^.[]*/.exec(path) as RegExpExecArray)[0];
  if (store.state.has(bareName)) {
    return { name: bareName, length: bareName.length };
  }
  const longestLabel = Array.from(store.state.keys())
    .filter(
      (candidate) =>
        path === candidate || path.startsWith(`${candidate}.`) || path.startsWith(`${candidate}[`),
    )
    .sort((first, second) => second.length - first.length)[0];
  return longestLabel === undefined
    ? undefined
    : { name: longestLabel, length: longestLabel.length };
}

function getEvent(store: EventStore, toolArguments: ToolArguments): ToolResult {
  const id = readInteger(toolArguments, 'id', 0, 1, Number.MAX_SAFE_INTEGER);
  const depth = readInteger(toolArguments, 'depth', DEFAULT_DEPTH, 0, 12);
  const event = store.findEvent(id);
  if (event === undefined) {
    const held =
      store.events.length === 0
        ? 'no events are held'
        : `events ${store.events[0].id} to ${store.lastEventId} are held`;
    throw new ToolInputError(`Event ${id} is not held (${held})`);
  }
  return describeEvent(event, store, depth);
}

async function waitForEvent(
  store: EventStore,
  toolArguments: ToolArguments,
  signal: AbortSignal | undefined,
): Promise<ToolResult> {
  const timeoutMs = readInteger(toolArguments, 'timeoutMs', DEFAULT_WAIT_MS, 0, LONGEST_WAIT_MS);
  // Without a cursor, what is wanted is what happens from now on
  const query = readQuery(store, toolArguments, store.lastEventId, DEFAULT_EVENT_COUNT);
  const events = await store.waitForEvents(query, timeoutMs, signal);
  const result = describeEvents(store, query, events);
  result.timedOut = events.length === 0;
  if (store.session === undefined) {
    result.hint = NOT_CONNECTED_HINT;
  }
  return result;
}

/** Whether the server is listening for an app, and where. */
function describeServer(control: ServerControl): ToolResult {
  if (control.url === undefined) {
    return { running: false, stopped: STOPPED_HINT };
  }
  return { running: true, url: control.url, appsReportTo: `${control.url}/events` };
}

async function startServer(
  control: ServerControl | undefined,
  toolArguments: ToolArguments,
): Promise<ToolResult> {
  if (control === undefined) {
    throw new ToolInputError(NO_CONTROL_MESSAGE);
  }
  const port =
    toolArguments.port === undefined ? undefined : readInteger(toolArguments, 'port', 0, 1, 65535);
  const wasRunningAt = control.url;
  try {
    await control.start(port);
  } catch (error) {
    // The port is taken, or may not be used: something the caller can act on
    throw new ToolInputError((error as Error).message);
  }
  const result = describeServer(control);
  if (wasRunningAt !== undefined && wasRunningAt === control.url) {
    result.note = 'It was already running.';
  }
  return result;
}

async function stopServer(control: ServerControl | undefined): Promise<ToolResult> {
  if (control === undefined) {
    throw new ToolInputError(NO_CONTROL_MESSAGE);
  }
  const wasRunningAt = control.url;
  await control.stop();
  const result = describeServer(control);
  if (wasRunningAt === undefined) {
    result.note = 'It was already stopped.';
  }
  return result;
}

/**
 * Runs one tool and returns what it found. Throws `ToolInputError` for a call the
 * caller can put right, and an ordinary `Error` for a tool that does not exist.
 * `control` is the server the tools are served by; without it (a store on its own,
 * as in a test) `status` says nothing about the server and it cannot be started or stopped.
 */
export async function callTool(
  store: EventStore,
  name: string,
  toolArguments: ToolArguments,
  signal?: AbortSignal,
  control?: ServerControl,
): Promise<ToolResult> {
  if (name === 'status') {
    const serverStatus = control === undefined ? {} : describeServer(control);
    return { ...serverStatus, ...describeStatus(store) };
  }
  if (name === 'start_server') {
    return startServer(control, toolArguments);
  }
  if (name === 'stop_server') {
    return stopServer(control);
  }
  if (name === 'wait_for_event') {
    return waitForEvent(store, toolArguments, signal);
  }
  if (name !== 'get_state' && name !== 'list_events' && name !== 'get_event') {
    throw new Error(`Unknown tool: ${name}`);
  }
  if (store.session === undefined) {
    return { connected: false, hint: NOT_CONNECTED_HINT };
  }
  if (name === 'get_state') {
    return getState(store, toolArguments);
  }
  if (name === 'get_event') {
    return getEvent(store, toolArguments);
  }
  const limit = readInteger(toolArguments, 'limit', DEFAULT_EVENT_COUNT, 1, MOST_EVENTS_RETURNED);
  // (Without a cursor: every event of this session, which starts after `idsBefore`)
  const query = readQuery(store, toolArguments, store.idsBefore, limit);
  return describeEvents(store, query, store.findEvents(query));
}
