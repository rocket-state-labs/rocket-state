/**
 * What the MCP server makes of a session's requests, for a live stage in the browser: the
 * events it holds, each with what it changed, as `list_events` shows them.
 *
 * The server's own `EventStore` cannot load in a browser (it draws its starting number
 * with `node:crypto`), so this follows its `receive()` and `store()` step for step, and
 * every decision it makes is the server's own function: `findChanges` (what an event
 * changed), `noteLabelEvent` / `hasEnded` (what is known of a label), `summarizeEvent`
 * (what a list shows of an event). `tests/docs.hubStage.test.ts` sends one session to this
 * and to the real server and expects the same events from both: change one, and the test
 * says where they part.
 *
 * It keeps what a stage needs and no more: one session at a time, the newest hundred events
 * (the server's default limit), no cursors, no filters, no session that comes back.
 */
import { findChanges } from '../../../../../src/mcp/changes';
import type { EventStore, StoredEvent } from '../../../../../src/mcp/eventStore';
import { LIST_DEPTH, summarizeEvent } from '../../../../../src/mcp/eventViews';
import { hasEnded, noteLabelEvent, noteUnchangedRepeat, type LabelRecord } from '../../../../../src/mcp/labels';
import {
  carriesState,
  DEFAULT_EVENT_LIMIT,
  isAdapterSource,
  type WireBatch,
  type WireEvent,
} from '../../../../../src/mcp/wire';

export class StageReader {
  private session: WireBatch['session'] | undefined = undefined;
  private idsBefore: number;
  private lastEventId: number;
  private events: StoredEvent[] = [];
  private state = new Map<string, unknown>();
  private labels = new Map<string, LabelRecord>();

  /** `startingNumber` stands for the one a server draws: events are numbered from a thousand times it. */
  constructor(startingNumber: number) {
    this.idsBefore = startingNumber * 1000;
    this.lastEventId = this.idsBefore;
  }

  /** Takes the body of one request, as the server's `receive()` does. Returns the id of its first event. */
  receive(batch: WireBatch, receivedAt: number = Date.now()): number {
    if (batch.session.id !== this.session?.id) {
      this.startSession(batch.session);
    }
    for (const [label, value] of Object.entries(batch.stateBefore ?? {})) {
      this.state.set(label, value);
    }
    const firstId = this.idsBefore + batch.first;
    batch.events.forEach((event, index) => this.store(event, firstId + index, receivedAt));
    if (batch.state !== undefined) {
      const liveLabels = Object.entries(batch.state).filter(([label]) => !hasEnded(this.labels, label));
      this.state = new Map(liveLabels);
    }
    return firstId;
  }

  /** Every event held, oldest first, as a list of events shows each with `detail: "changes"`. */
  readEvents(): Array<Record<string, unknown>> {
    // (`summarizeEvent` reads only when the session started, to count each event's time from it)
    const sessionOnly = { session: this.session } as unknown as EventStore;
    return this.events.map((event) => summarizeEvent(event, sessionOnly, LIST_DEPTH, 'changes'));
  }

  private startSession(session: WireBatch['session']): void {
    this.session = session;
    this.events = [];
    this.state = new Map();
    this.labels = new Map();
    this.idsBefore = this.lastEventId;
  }

  private store(event: WireEvent, id: number, receivedAt: number): void {
    const stored: StoredEvent = {
      ...event,
      id,
      type: `${event.source}/${event.identify}`,
      changes: [],
      moreChanges: 0,
    };
    this.lastEventId = id;
    const reportsState =
      event.error === undefined && (carriesState(event.source) || isAdapterSource(event.source));
    if (event.ended === true) {
      this.state.delete(event.identify);
      noteLabelEvent(this.labels, event, id, receivedAt, true);
    } else if (reportsState) {
      const { changes, moreChanges } = findChanges(
        event.identify,
        this.state.get(event.identify),
        event.value,
      );
      const changedValue = changes.length > 0 || moreChanges > 0;
      if (changes.length === 0 && this.saysNothing(event)) {
        // Counted by the server, not held: no list ever shows it
        if (event.sameObject !== true) {
          noteUnchangedRepeat(this.labels, event.identify, receivedAt);
        }
        return;
      }
      stored.changes = changes;
      stored.moreChanges = moreChanges;
      if (changedValue && event.sameObject === true) {
        stored.changedInPlace = true;
      }
      this.state.set(event.identify, event.value);
      noteLabelEvent(this.labels, event, id, receivedAt, changedValue);
    }
    this.events.push(stored);
    // (The server lets the oldest go beyond the session's limit, as here)
    if (this.events.length > DEFAULT_EVENT_LIMIT) {
      this.events.shift();
    }
  }

  /** A store's report that changed nothing and names no cause, after its label's first. */
  private saysNothing(event: WireEvent): boolean {
    return (
      isAdapterSource(event.source) &&
      event.action === undefined &&
      event.origin === undefined &&
      (this.labels.get(event.identify)?.eventCount ?? 0) > 0
    );
  }
}
