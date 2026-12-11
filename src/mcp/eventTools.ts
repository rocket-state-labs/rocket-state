import { DEFAULT_DEPTH } from './bounded';
import { describeShallower, fitDepth, readMostCharacters, resultSize } from './budget';
import type { EventQuery, EventStore, StoredEvent } from './eventStore';
import {
  describeEvent,
  formatCursor,
  LIST_DEPTH,
  NOT_CONNECTED_HINT,
  summarizeEvent,
  type EventDetail,
} from './eventViews';
import {
  readChoice,
  readInteger,
  readQuery,
  readText,
  ToolInputError,
  type ToolArguments,
} from './toolArguments';

/** `list_events`, `wait_for_event` and `get_event`: what happened, page by page or one event in full. */

type ToolResult = Record<string, unknown>;

const DEFAULT_EVENT_COUNT = 20;
const MOST_EVENTS_RETURNED = 100;
const DEFAULT_WAIT_MS = 5000;
/** The longest a `wait_for_event` call lasts, its settling included. */
const LONGEST_WAIT_MS = 30000;
const LONGEST_SETTLE_MS = 10000;
/** What a page keeps aside of `maxChars` for its cursor and its notes. */
const ROOM_FOR_NOTES = 1000;

/** How a page of events is shown: with the paths or the changes, in at most this many characters. */
interface PageView {
  detail: EventDetail;
  mostCharacters: number;
}

function readPageView(toolArguments: ToolArguments): PageView {
  return {
    detail: readChoice<EventDetail>(toolArguments, 'detail', ['paths', 'changes'], 'paths'),
    mostCharacters: readMostCharacters(toolArguments),
  };
}

/**
 * The events shown on a page: as deep as fits, down to one level, and when even that is
 * too large, the first of them that fit (always one). The rest are the next page's.
 */
function fitEvents(store: EventStore, events: StoredEvent[], view: PageView) {
  const room = view.mostCharacters - ROOM_FOR_NOTES;
  const render = (depth: number) =>
    events.map((event) => summarizeEvent(event, store, depth, view.detail));
  const fitted = fitDepth(render, LIST_DEPTH, room, 1);
  if (fitted.fits) {
    return { summaries: fitted.result, depth: fitted.depth };
  }
  const summaries: ToolResult[] = [];
  let usedSize = 0;
  for (const summary of fitted.result) {
    const size = resultSize(summary);
    if (summaries.length > 0 && usedSize + size > room) {
      break;
    }
    summaries.push(summary);
    usedSize += size;
  }
  return { summaries, depth: fitted.depth };
}

/** The events found, the cursor to go on from, and what the caller should know about gaps. */
function describeEvents(
  store: EventStore,
  query: EventQuery,
  found: StoredEvent[],
  view: PageView,
): ToolResult {
  const { summaries, depth } = fitEvents(store, found, view);
  const events = found.slice(0, summaries.length);
  const wasCut = events.length < found.length;
  const lastReturnedId = events.length > 0 ? events[events.length - 1].id : store.lastEventId;
  // (A full page has more only if an event it would have taken follows it)
  const mayHaveMore = wasCut || events.length === query.limit;
  const hasMore = mayHaveMore && store.hasEventsAfter(query, lastReturnedId);
  const pageEndId = hasMore ? lastReturnedId : store.lastEventId;
  const result: ToolResult = {
    events: summaries,
    // With more to come the next call goes on after the last event returned
    cursor: formatCursor({ sessionNumber: store.sessionNumber, eventId: pageEndId }),
  };
  if (hasMore) {
    result.hasMore = true;
  }
  if (depth < LIST_DEPTH) {
    result.shallower = describeShallower(LIST_DEPTH, depth, 'get_event shows one event in full');
  }
  if (wasCut) {
    result.cut = `${found.length - events.length} more events did not fit "maxChars": go on from the cursor`;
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

export function listEvents(store: EventStore, toolArguments: ToolArguments): ToolResult {
  const limit = readInteger(toolArguments, 'limit', DEFAULT_EVENT_COUNT, 1, MOST_EVENTS_RETURNED);
  // (Without a cursor: every event of this session, which starts after `idsBefore`)
  const query = readQuery(store, toolArguments, store.idsBefore, limit);
  return describeEvents(store, query, store.findEvents(query), readPageView(toolArguments));
}

/**
 * After the first event, waits on while more keep coming: until `settleMs` pass with
 * none, the page is full, or `deadline` comes. A click often makes a write, then a
 * request, then its answer: one call can return them all.
 */
async function settle(
  store: EventStore,
  query: EventQuery,
  settleMs: number,
  deadline: number,
  signal: AbortSignal | undefined,
): Promise<StoredEvent[]> {
  let found = store.findEvents(query);
  while (found.length < query.limit && !signal?.aborted) {
    const waitMs = Math.min(settleMs, deadline - Date.now());
    const afterLast = {
      ...query,
      sessionNumber: store.sessionNumber,
      afterId: found[found.length - 1].id,
    };
    if (waitMs <= 0 || (await store.waitForEvents(afterLast, waitMs, signal)).length === 0) {
      return found;
    }
    found = store.findEvents(query);
  }
  return found;
}

export async function waitForEvent(
  store: EventStore,
  toolArguments: ToolArguments,
  signal: AbortSignal | undefined,
): Promise<ToolResult> {
  const startedAt = Date.now();
  const timeoutMs = readInteger(toolArguments, 'timeoutMs', DEFAULT_WAIT_MS, 0, LONGEST_WAIT_MS);
  const settleMs = readInteger(toolArguments, 'settleMs', 0, 0, LONGEST_SETTLE_MS);
  const view = readPageView(toolArguments);
  // Without a cursor, what is wanted is what happens from now on
  const query = readQuery(store, toolArguments, store.lastEventId, DEFAULT_EVENT_COUNT);
  let events = await store.waitForEvents(query, timeoutMs, signal);
  if (events.length > 0 && settleMs > 0) {
    events = await settle(store, query, settleMs, startedAt + LONGEST_WAIT_MS, signal);
  }
  const result = describeEvents(store, query, events, view);
  result.timedOut = events.length === 0;
  const notMatchingCount = events.length === 0 ? store.countNotMatching(query) : 0;
  if (notMatchingCount > 0) {
    result.notMatching = `${notMatchingCount} events arrived after the cursor that the filters left out: the app did act`;
  }
  if (store.session === undefined) {
    result.hint = NOT_CONNECTED_HINT;
  }
  return result;
}

export function getEvent(store: EventStore, toolArguments: ToolArguments): ToolResult {
  const id = readInteger(toolArguments, 'id', 0, 1, Number.MAX_SAFE_INTEGER);
  const depth = readInteger(toolArguments, 'depth', DEFAULT_DEPTH, 0, 12);
  const include = readText(toolArguments, 'include');
  if (include !== undefined && include !== 'value') {
    throw new ToolInputError('"include" can only be "value": the whole value after the event');
  }
  const mostCharacters = readMostCharacters(toolArguments);
  const event = store.findEvent(id);
  if (event === undefined) {
    const held =
      store.events.length === 0
        ? 'no events are held'
        : `events ${store.events[0].id} to ${store.lastEventId} are held`;
    throw new ToolInputError(`Event ${id} is not held (${held})`);
  }
  const fitted = fitDepth(
    (tried) => describeEvent(event, store, tried, include === 'value'),
    depth,
    mostCharacters,
  );
  if (fitted.depth < depth) {
    fitted.result.shallower = describeShallower(
      depth,
      fitted.depth,
      'get_state with a path reads one part of the value now',
    );
  }
  return fitted.result;
}
