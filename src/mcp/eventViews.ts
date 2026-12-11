import { boundValue } from './bounded';
import type { EventStore, StoredEvent } from './eventStore';
import { carriesState, isAdapterSource } from './wire';

/** What a tool says when no app has reported to this server yet. */
export const NOT_CONNECTED_HINT =
  "No app has reported to this server yet. The app turns reporting on with this server's " +
  'port: rocketStateMcp.enable({ port }) of rocket-state/adapters when its state is in other ' +
  'libraries, or rocketStateReduxDevTools.enable({ mcp: { port } }) of rocket-state/devtools ' +
  'when it has Rocket State pods. Then a store reports once an adapter is given it, and a pod ' +
  'created with { identify } from its first write. Reload the page if the server was started ' +
  'after the app.';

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

/** What `get_event` says of an event marked `changedInPlace`. */
const CHANGED_IN_PLACE_HINT =
  "The store's state is the same object as before the action, and its content changed: it " +
  'was mutated in place, so subscribers that compare the object were not told.';

/** `get_event` is asked for one event, and names ten times as many of what woke it. */
const MOST_NAMES_OF_ONE_EVENT = 200;

/** How many levels of an action a list of events shows: `meta.arg` of a request keeps its fields. */
export const LIST_DEPTH = 3;

/** What a list of events shows of each: the paths it changed, or each change with its values. */
export type EventDetail = 'paths' | 'changes';

/**
 * One event in a few lines: what it was, where it came from, what woke it, which paths
 * it changed (with `detail: 'changes'`, each change with the values before and after),
 * shown `depth` levels deep.
 */
export function summarizeEvent(
  event: StoredEvent,
  store: EventStore,
  depth: number = LIST_DEPTH,
  detail: EventDetail = 'paths',
): Record<string, unknown> {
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
    summary.action = boundValue(event.action, depth);
  }
  if (event.ended === true) {
    summary.ended = true;
  }
  if (event.error !== undefined) {
    // (A text, cut as any long text is)
    summary.error = boundValue(event.error, 0);
  }
  if (event.changedInPlace === true) {
    summary.changedInPlace = true;
  }
  if (event.changes.length > 0 && detail === 'changes') {
    // (A change is one level: its values before and after are shown `depth` levels deep)
    summary.changes = event.changes.map((change) => boundValue(change, depth + 1));
  } else if (event.changes.length > 0) {
    summary.changed = event.changes.map((change) => change.path);
  }
  if (event.moreChanges > 0) {
    summary.moreChanges = event.moreChanges;
  }
  return summary;
}

/**
 * One event in full: its summary, each changed path with the value before and after,
 * and what a reaction produced. The whole value a report of state carries, which for a
 * store is the whole state again, only when `includesValue`.
 */
export function describeEvent(
  event: StoredEvent,
  store: EventStore,
  depth: number,
  includesValue: boolean,
): Record<string, unknown> {
  const description = summarizeEvent(event, store, depth, 'changes');
  if (event.changedInPlace === true) {
    description.hint = CHANGED_IN_PLACE_HINT;
  }
  if (event.triggeredBy !== undefined) {
    const { shown, moreCount } = boundNames(event.triggeredBy, MOST_NAMES_OF_ONE_EVENT);
    description.triggeredBy = shown;
    delete description.moreTriggers;
    if (moreCount > 0) {
      description.moreTriggers = moreCount;
    }
  }
  if (event.value === undefined) {
    return description;
  }
  const isState = carriesState(event.source) || isAdapterSource(event.source);
  if (isState && !includesValue) {
    description.valueNotShown = 'The whole value after this event: include: "value" adds it';
    return description;
  }
  description.value = boundValue(event.value, depth);
  return description;
}
