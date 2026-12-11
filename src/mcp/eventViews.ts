import { boundValue } from './bounded';
import type { EventStore, StoredEvent } from './eventStore';

/** What a tool says when no app has reported to this server yet. */
export const NOT_CONNECTED_HINT =
  'No app has reported to this server yet. The app must call ' +
  "rocketStateReduxDevTools.enable({ mcp: { port } }) with this server's port (or " +
  'rocketStateMcp.enable({ port }) of rocket-state/adapters, when its state is in another ' +
  'library), and only things created with { identify } or connected to an adapter report (a pod ' +
  'reports from its first write, a store as it is connected). Reload the page if the server was ' +
  'started after the app.';

/**
 * A place in the stream of events: the session it belongs to and the number of an
 * event in it. Given back as `since`, it asks for what came after.
 */
export interface Cursor {
  sessionNumber: number;
  eventId: number;
}

export function formatCursor(cursor: Cursor): string {
  return `${cursor.sessionNumber}-${cursor.eventId}`;
}

/** The cursor written by `formatCursor`, or `undefined` for anything else. */
export function parseCursor(text: string): Cursor | undefined {
  const parts = /^(\d+)-(\d+)$/.exec(text);
  if (parts === null) {
    return undefined;
  }
  return { sessionNumber: Number(parts[1]), eventId: Number(parts[2]) };
}

/** The cursor after everything the store has received. */
export function latestCursor(store: EventStore): string {
  return formatCursor({ sessionNumber: store.sessionNumber, eventId: store.lastEventId });
}

/** A reaction that read a thousand pods names twenty of them, and says how many more there are. */
const MOST_NAMES_SHOWN = 20;

/** The first names of a list, and how many were left out. */
export function boundNames(
  names: ReadonlyArray<string>,
  mostShown: number = MOST_NAMES_SHOWN,
): { shown: string[]; moreCount: number } {
  return {
    shown: names.slice(0, mostShown),
    moreCount: Math.max(0, names.length - mostShown),
  };
}

/** `get_event` is asked for one event, and names ten times as many of what woke it. */
const MOST_NAMES_OF_ONE_EVENT = 200;

/** After this long without a report, `status` says so: the app may be gone. */
const QUIET_AFTER_MS = 30000;

/** One event in a few lines: what it was, where it came from, what woke it, which paths it changed. */
export function summarizeEvent(event: StoredEvent, store: EventStore): Record<string, unknown> {
  const summary: Record<string, unknown> = {
    id: event.id,
    msSinceSessionStart: event.at - (store.session?.startedAt ?? event.at),
    type: event.type,
  };
  if (event.origin !== undefined) {
    summary.origin = event.origin;
  }
  if (event.triggeredBy !== undefined) {
    const { shown, moreCount } = boundNames(event.triggeredBy);
    summary.triggeredBy = shown;
    if (moreCount > 0) {
      summary.moreTriggers = moreCount;
    }
  }
  if (event.action !== undefined) {
    summary.action = boundValue(event.action, 2);
  }
  if (event.changes.length > 0) {
    summary.changed = event.changes.map((change) => change.path);
  }
  if (event.moreChanges > 0) {
    summary.moreChanges = event.moreChanges;
  }
  return summary;
}

/** One event in full: its summary, each changed path with the value before and after, and its value. */
export function describeEvent(
  event: StoredEvent,
  store: EventStore,
  depth: number,
): Record<string, unknown> {
  const description = summarizeEvent(event, store);
  delete description.changed;
  if (event.triggeredBy !== undefined) {
    const { shown, moreCount } = boundNames(event.triggeredBy, MOST_NAMES_OF_ONE_EVENT);
    description.triggeredBy = shown;
    delete description.moreTriggers;
    if (moreCount > 0) {
      description.moreTriggers = moreCount;
    }
  }
  if (event.action !== undefined) {
    // (A list shows two levels of it; one event shows as many as its value)
    description.action = boundValue(event.action, depth);
  }
  if (event.changes.length > 0) {
    description.changes = event.changes.map((change) => boundValue(change, depth + 1));
  }
  if (event.value !== undefined) {
    description.value = boundValue(event.value, depth);
  }
  return description;
}

/** What `status` says of pages that were turned away, so that a silent app is not a riddle. */
function describeRefusals(store: EventStore): Record<string, unknown> {
  if (store.refusedOrigins.size === 0) {
    return {};
  }
  return {
    refusedReportsFrom: Array.from(store.refusedOrigins),
    refusedHint:
      'Pages of these origins tried to report and were refused: only a page served from this ' +
      'machine or network may. If one is the app, start the server with --allow-origin <origin>.',
  };
}

/** Whether an app is connected, and what of it this server holds. */
export function describeStatus(
  store: EventStore,
  now: number = Date.now(),
): Record<string, unknown> {
  const session = store.session;
  if (session === undefined) {
    return { connected: false, hint: NOT_CONNECTED_HINT, ...describeRefusals(store) };
  }
  const labels = boundNames(Array.from(store.state.keys()));
  const status: Record<string, unknown> = {
    connected: true,
    app: session.name,
    sessionStarted: new Date(session.startedAt).toISOString(),
    lastReportReceived: new Date(store.lastReceivedAt).toISOString(),
    cursor: latestCursor(store),
    eventsHeld: store.events.length,
    eventLimit: store.eventLimit,
    eventsDroppedOverLimit: store.droppedCount,
    eventsNeverReceived: store.missedCount,
    labelledPods: labels.shown,
    ...describeRefusals(store),
  };
  if (labels.moreCount > 0) {
    status.moreLabelledPods = labels.moreCount;
  }
  const quietForMs = now - store.lastReceivedAt;
  if (quietForMs > QUIET_AFTER_MS) {
    // The server hears from the app only when the app reports: it cannot tell an app
    // that is doing nothing from one that was closed
    status.quiet = `Nothing has arrived for ${Math.round(quietForMs / 1000)} s: the app is idle, or no longer running`;
  }
  if (session.only !== undefined) {
    status.onlyReporting = session.only;
  }
  if (session.except !== undefined) {
    status.notReporting = session.except;
  }
  return status;
}
