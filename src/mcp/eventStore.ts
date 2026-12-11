import { randomInt } from 'node:crypto';
import { findChanges, type ValueChange } from './changes';
import { matchesQuery, type EventFilter } from './eventFilters';
import { hasEnded, noteLabelEvent, noteUnchangedRepeat, type LabelRecord } from './labels';
import {
  carriesState,
  isAdapterSource,
  DEFAULT_EVENT_LIMIT,
  type WireBatch,
  type WireEvent,
  type WireSession,
} from './wire';

/** One report of the app, as the server keeps it. */
export interface StoredEvent extends WireEvent {
  /**
   * Its number: the app counts its reports from 1, and the server counts on from a
   * number of its own (drawn at random when it starts), and from where the
   * session before left off, so no two events share a number, in this run of the
   * server or another. A gap is an event that never arrived.
   */
  id: number;
  /** `pod/Cart`: the API that made the thing, then its label. */
  type: string;
  /** For a report that carries a pod's value: the paths that hold another value than before. */
  changes: ValueChange[];
  moreChanges: number;
  /**
   * Set on a report that says its store's state is the same object as before
   * (`sameObject`) and whose content changed all the same: it was changed in place, and
   * the store's subscribers, which compare the object, were not told.
   */
  changedInPlace?: true;
}

/** Which events are asked for: those after `afterId` of session `sessionNumber`, oldest first. */
export interface EventQuery {
  /** The session `afterId` belongs to. Of another session than the current one, every event is "after". */
  sessionNumber: number;
  afterId: number;
  /** Part of an event's type or origin, in any case. */
  match?: string;
  /** What an event must be (`source`, `label`, `path`, `action`), and what it must not (`except`). */
  filter?: EventFilter;
  limit: number;
}

/** How many numbers a server may start from: with a thousand events each, they stay whole numbers of 14 digits. */
const STARTING_NUMBERS = 2 ** 36;

/** The ids of the sessions replaced last are remembered, up to this many. */
const MOST_REPLACED_SESSIONS = 100;

/** The batches held for one replaced session, newest kept (see `heldBatches`). */
const MOST_HELD_BATCHES = 10;

function isBatch(body: unknown): body is WireBatch {
  const batch = body as Partial<WireBatch> | null;
  return (
    typeof batch === 'object' &&
    batch !== null &&
    typeof batch.session?.id === 'string' &&
    typeof batch.first === 'number' &&
    Array.isArray(batch.events)
  );
}

/**
 * Everything the server knows about the app: the session in progress, the latest
 * value of every labelled pod, and the newest events (the oldest are dropped beyond
 * the session's limit, `lru`). A batch of another session empties it first.
 */
export class EventStore {
  session: WireSession | undefined = undefined;
  /**
   * The number of the session in progress: one more for every session this server
   * sees. Part of every cursor, so an old cursor is recognised. It starts from a
   * number of this server's own, so that a cursor kept from before a restart is not
   * taken for one of the server that runs now.
   */
  sessionNumber: number;
  /** The session number this server started from: no session yet. */
  readonly noSessionNumber: number;
  /**
   * The number of the last event of the sessions before this one (see
   * `StoredEvent.id`). Before the first session it is this server's own starting
   * number, so that a number kept from before a restart finds no event of the
   * server that runs now.
   */
  idsBefore: number;
  events: StoredEvent[] = [];
  /** The latest value of every label (a pod, a store), by label. */
  state = new Map<string, unknown>();
  /** What is known of every label that reported, by label (`status` lists them). */
  labels = new Map<string, LabelRecord>();
  /**
   * Reports of another library's store that changed nothing, named no action and no
   * origin, and were not their label's first: not stored, only counted, here and per
   * label (`LabelRecord.unchangedRepeats`).
   */
  unchangedReportsLeftOut = 0;
  /** The ids of those reports, from the first event held on: they are not missing either. */
  private leftOutIds: number[] = [];
  eventLimit = DEFAULT_EVENT_LIMIT;
  /** The number of the newest event received in this session. */
  lastEventId = 0;
  /** Events let go of because there were more than the limit. */
  droppedCount = 0;
  /** Events the app reported that never arrived (the server was not running, say). */
  missedCount = 0;
  lastReceivedAt = 0;
  /** Origins of pages that tried to report and were refused (see `mayReport` in `httpServer.ts`). */
  refusedOrigins = new Set<string>();
  private waiting = new Set<() => void>();
  /** The ids of sessions another one took the server over from, oldest first. */
  private replacedSessionIds = new Set<string>();
  /**
   * The batches of replaced sessions that came back without their state, by session:
   * kept aside, and stored before that session's next batch if that one brings the
   * state. Every session has its own, so two that come back at once lose nothing. A
   * session that is no longer remembered as replaced has nothing held either.
   */
  private heldBatches = new Map<string, WireBatch[]>();

  /**
   * `startingNumber` is what this server counts on from: by default a number drawn
   * at random out of 68 thousand million. Sessions are numbered from it, and events
   * from a thousand times it, so that a number or a cursor kept from a server that ran
   * before is not one of this server's: nine hundred restarts meet a number twice
   * once in a hundred and seventy thousand tries. (Not taken from the clock, as it
   * was for a day: a clock that is set back starts a server from an earlier number.)
   */
  constructor(startingNumber: number = randomInt(1, STARTING_NUMBERS)) {
    this.sessionNumber = startingNumber;
    this.noSessionNumber = startingNumber;
    this.idsBefore = startingNumber * 1000;
    this.lastEventId = this.idsBefore;
  }

  /**
   * Takes the body of one `POST /events`. Throws for a body that is not a batch.
   *
   * Returns `true` when the app is to send its whole state again: a session that is
   * not the one in progress sent a batch that does not carry it.
   *
   * A session the server has never seen takes it over at once (a server started after
   * the app, which never heard the greeting). A session the server has seen replaced
   * does not: its batch is held, and stored only when the same session sends its
   * state, which only a sender that is still running does (another tab of the app
   * that reports in turn). A request of a session that was disabled since, still on
   * its way when the next session began, therefore changes nothing: it carries no
   * state, since every request after the first leaves without it, and the sender
   * that made it no longer answers.
   */
  receive(body: unknown, receivedAt: number = Date.now()): boolean {
    if (!isBatch(body)) {
      throw new Error('not a batch of Rocket State events');
    }
    const sessionId = body.session.id;
    const isAnotherSession = sessionId !== this.session?.id;
    if (isAnotherSession && body.state === undefined && this.replacedSessionIds.has(sessionId)) {
      this.hold(body);
      return true;
    }
    if (isAnotherSession) {
      // (Taken before the session starts, which may forget the oldest replaced session: this one)
      const heldBatches = this.heldBatches.get(sessionId) ?? [];
      this.heldBatches.delete(sessionId);
      this.startSession(body.session);
      // What it reported in the batches that were held came before this batch
      for (const heldBatch of heldBatches) {
        this.storeEvents(heldBatch, receivedAt);
      }
    }
    this.lastReceivedAt = receivedAt;
    for (const [label, value] of Object.entries(body.stateBefore ?? {})) {
      // What came between the value the server last had and this one was reported in
      // reports that never arrived: the change is not the next event's to show
      this.state.set(label, value);
    }
    this.storeEvents(body, receivedAt);
    if (body.state !== undefined) {
      // The app's own account of the whole state: right even where events were missed. (A
      // label that ended stays in it, since its last event changes nothing the app keeps)
      const liveLabels = Object.entries(body.state).filter(
        ([label]) => !hasEnded(this.labels, label),
      );
      this.state = new Map(liveLabels);
    }
    for (const lookAgain of Array.from(this.waiting)) {
      lookAgain();
    }
    return isAnotherSession && body.state === undefined;
  }

  private hold(batch: WireBatch): void {
    const sessionId = batch.session.id;
    const held = this.heldBatches.get(sessionId) ?? [];
    // (A sender keeps one request on its way at a time and answers a 409 with its state,
    // so a session has one batch held, two at most; more would be a sender that never does)
    this.heldBatches.set(sessionId, [...held, batch].slice(-MOST_HELD_BATCHES));
  }

  private storeEvents(batch: WireBatch, receivedAt: number): void {
    const firstId = this.idsBefore + batch.first;
    this.missedCount += Math.max(0, firstId - this.lastEventId - 1);
    batch.events.forEach((event, index) => this.store(event, firstId + index, receivedAt));
  }

  private startSession(session: WireSession): void {
    const limit = session.lru;
    if (this.session !== undefined) {
      this.replacedSessionIds.delete(this.session.id);
      this.replacedSessionIds.add(this.session.id);
      if (this.replacedSessionIds.size > MOST_REPLACED_SESSIONS) {
        const forgotten = this.replacedSessionIds.values().next().value as string;
        this.replacedSessionIds.delete(forgotten);
        this.heldBatches.delete(forgotten);
      }
    }
    this.session = session;
    this.sessionNumber += 1;
    this.events = [];
    this.state = new Map();
    this.labels = new Map();
    this.unchangedReportsLeftOut = 0;
    this.leftOutIds = [];
    this.eventLimit =
      Number.isInteger(limit) && (limit as number) > 0 ? (limit as number) : DEFAULT_EVENT_LIMIT;
    // (The new session's first event follows the last one of the session before)
    this.idsBefore = this.lastEventId;
    this.droppedCount = 0;
    this.missedCount = 0;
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
    // (Something that threw is an event to list, and changes no state: the error of a
    // store's action carries no value)
    const reportsState =
      event.error === undefined && (carriesState(event.source) || isAdapterSource(event.source));
    if (event.ended === true) {
      // The report under this label was stopped: what it last held is no state of the app now
      this.state.delete(event.identify);
      noteLabelEvent(this.labels, event, id, receivedAt, true);
    } else if (reportsState) {
      // (A pod seen for the first time has no value before: its whole value is the change)
      const { changes, moreChanges } = findChanges(
        event.identify,
        this.state.get(event.identify),
        event.value,
      );
      const changedValue = changes.length > 0 || moreChanges > 0;
      if (changes.length === 0 && this.saysNothing(event)) {
        this.unchangedReportsLeftOut += 1;
        this.leftOutIds.push(id);
        // (A store that says its state is the same object, after a dispatch that changed
        // nothing, is not a value made anew: no repeat to warn of)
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
    if (this.events.length > this.eventLimit) {
      this.events.shift();
      this.droppedCount += 1;
      const firstHeldId = this.events[0].id;
      this.leftOutIds = this.leftOutIds.filter((leftOutId) => leftOutId > firstHeldId);
    }
  }

  /**
   * Whether a report that changed nothing tells nothing either: one of another
   * library's store (a component that reports an object it makes anew on every render,
   * a memo that Fast Refresh runs again) that names no action and no origin, and is not
   * the first of its label, which says the label is connected. Stored, these filled the
   * buffer and woke `wait_for_event` with nothing. A pod's report is always kept: a pod
   * reports a write, and a write that changed nothing is worth seeing.
   */
  private saysNothing(event: WireEvent): boolean {
    return (
      isAdapterSource(event.source) &&
      event.action === undefined &&
      event.origin === undefined &&
      (this.labels.get(event.identify)?.eventCount ?? 0) > 0
    );
  }

  /** The number `afterId` stands for now: an id of a session that is over means "before everything". */
  private firstIdWanted(query: EventQuery): number {
    return query.sessionNumber === this.sessionNumber ? query.afterId + 1 : this.idsBefore + 1;
  }

  findEvents(query: EventQuery): StoredEvent[] {
    const firstId = this.firstIdWanted(query);
    return this.events
      .filter((event) => event.id >= firstId && matchesQuery(event, query))
      .slice(0, query.limit);
  }

  /** How many events after the cursor of `query` are held and do not match it. */
  countNotMatching(query: EventQuery): number {
    const firstId = this.firstIdWanted(query);
    return this.events.filter((event) => event.id >= firstId && !matchesQuery(event, query)).length;
  }

  findEvent(id: number): StoredEvent | undefined {
    return this.events.find((event) => event.id === id);
  }

  /**
   * How many events after `afterId`, up to `lastId`, the store no longer has or never
   * had. The app numbers every report it makes, one after another, so each number in
   * that range is an event held, one let go of over the limit, or one that never
   * arrived: those that are not held are counted, wherever they are, also between
   * two that are (a request that did not arrive) and also once the events around
   * such a gap have been let go of.
   */
  countNotHeld(query: EventQuery, lastId: number = this.lastEventId): number {
    const firstId = this.firstIdWanted(query);
    const isInRange = (id: number): boolean => id >= firstId && id <= lastId;
    const heldCount = this.events.filter((event) => isInRange(event.id)).length;
    // (A report left out because it said nothing did arrive, and is not missing)
    const leftOutCount = this.leftOutIds.filter(isInRange).length;
    return Math.max(0, lastId - firstId + 1 - heldCount - leftOutCount);
  }

  /** Whether an event that `query` asks for follows event `afterId` of the session in progress. */
  hasEventsAfter(query: EventQuery, afterId: number): boolean {
    return (
      this.findEvents({ ...query, sessionNumber: this.sessionNumber, afterId, limit: 1 }).length > 0
    );
  }

  /**
   * Resolves with the events `query` asks for as soon as there is one, and with
   * none when `timeoutMs` have passed or `signal` says the caller gave up.
   */
  waitForEvents(
    query: EventQuery,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<StoredEvent[]> {
    return new Promise((resolveWait) => {
      const finish = (): void => {
        clearTimeout(timer);
        this.waiting.delete(lookAgain);
        signal?.removeEventListener('abort', finish);
        resolveWait(this.findEvents(query));
      };
      const lookAgain = (): void => {
        if (this.findEvents(query).length > 0) {
          finish();
        }
      };
      const timer = setTimeout(finish, timeoutMs);
      signal?.addEventListener('abort', finish);
      this.waiting.add(lookAgain);
      lookAgain();
    });
  }
}
