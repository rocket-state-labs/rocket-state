import { boundValue } from './bounded';
import type { EventStore } from './eventStore';
import { boundNames, latestCursor, NOT_CONNECTED_HINT } from './eventViews';
import type { LabelRecord } from './labels';

/**
 * What `status` says of the app: whether one reports, what it reports under which label,
 * and what the server did not get or did not keep.
 */

/** After this long without a report, `status` says so: the app may be gone. */
const QUIET_AFTER_MS = 30000;

/** `status` lists this many labels, the most recently changed first, and counts the rest. */
const MOST_LABELS_LISTED = 20;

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

function inSeconds(milliseconds: number): string {
  return `${Math.round(milliseconds / 1000)} s`;
}

/** One label as `status` lists it. A label known only from the app's whole state has no record. */
function describeLabel(
  label: string,
  record: LabelRecord | undefined,
  now: number,
): Record<string, unknown> {
  if (record === undefined) {
    return { label, events: 0 };
  }
  const description: Record<string, unknown> = {
    label,
    source: record.source,
    events: record.eventCount,
    msSinceLastChange: now - record.lastChangedAt,
  };
  if (record.endedAtEventId !== undefined) {
    description.ended = `at event ${record.endedAtEventId}: its report was stopped, and get_state no longer shows it`;
  }
  if (record.sources.size > 1) {
    const sources = Array.from(record.sources).join(' and ');
    description.warning = `Reported by ${sources}: stores under one label overwrite each other. Give each a label of its own.`;
  }
  if (record.unchangedRepeats > 0) {
    const since = inSeconds(now - (record.lastRepeatReceivedAt as number));
    description.unchangedRepeats = `Reported ${record.unchangedRepeats} more times with the same content since its last change, the last ${since} ago (not stored as events): a value made anew on every render, an unstable memo or dependency, reads like this`;
  }
  return description;
}

/**
 * How many of the events held carry an error, and the latest of them: an agent that
 * calls `status` after acting learns that something threw, and which event to read.
 */
function describeErrors(store: EventStore): Record<string, unknown> {
  const errorEvents = store.events.filter((event) => event.error !== undefined);
  const latest = errorEvents[errorEvents.length - 1];
  if (latest === undefined) {
    return { errorEvents: 0 };
  }
  return {
    errorEvents: errorEvents.length,
    latestError: { id: latest.id, type: latest.type, error: boundValue(latest.error, 0) },
  };
}

/** Every label the app reported or holds, the most recently changed first. */
function describeLabels(store: EventStore, now: number): Record<string, unknown> {
  const names = new Set([...store.labels.keys(), ...store.state.keys()]);
  const lastChangedAt = (label: string): number => store.labels.get(label)?.lastChangedAt ?? 0;
  const sorted = Array.from(names).sort(
    (first, second) => lastChangedAt(second) - lastChangedAt(first),
  );
  const { shown, moreCount } = boundNames(sorted, MOST_LABELS_LISTED);
  const listing: Record<string, unknown> = {
    labels: shown.map((label) => describeLabel(label, store.labels.get(label), now)),
  };
  if (moreCount > 0) {
    listing.moreLabels = moreCount;
  }
  return listing;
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
  const labelNames = boundNames(Array.from(store.state.keys()));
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
    unchangedReportsNotStored: store.unchangedReportsLeftOut,
    ...describeErrors(store),
    ...describeLabels(store, now),
    // (The names of `labels`, under the name this field had before it: kept for now)
    labelledPods: labelNames.shown,
    ...describeRefusals(store),
  };
  if (labelNames.moreCount > 0) {
    status.moreLabelledPods = labelNames.moreCount;
  }
  const quietForMs = now - store.lastReceivedAt;
  if (quietForMs > QUIET_AFTER_MS) {
    // The server hears from the app only when the app reports: it cannot tell an app
    // that is doing nothing from one that was closed
    status.quiet = `Nothing has arrived for ${inSeconds(quietForMs)}: the app is idle, or no longer running`;
  }
  if (session.only !== undefined) {
    status.onlyReporting = session.only;
  }
  if (session.except !== undefined) {
    status.notReporting = session.except;
  }
  return status;
}
