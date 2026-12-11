import {
  DEFAULT_MCP_HOST,
  DEFAULT_MCP_PORT,
  hostInUrl,
  STATE_WANTED_STATUS,
  type WireBatch,
  type WireEvent,
  type WireSession,
} from '../mcp/wire';
import type { InstrumentationEvent, McpOptions } from '../types';
import { toRedactedKeyTest } from './redaction';
import { toWireJson } from './wireJson';

/** Takes the bridge's reports until `stopSending()`, which `disable()` calls. */
export interface McpSender {
  /** `updatesState` says that the event carries a pod's new value. */
  reportToServer(event: InstrumentationEvent, updatesState: boolean): void;
  /** Nothing is sent from here on, not even what was waiting to be. */
  stopSending(): void;
}

/**
 * The session that is on, if one is: a program has one session at a time. The bridge
 * starts it with `enable({ mcp })`, and an app without pods with `rocketStateMcp.enable()`
 * (`src/adapters/`); the adapters report to whichever it is. This module reaches nothing
 * of the engine, so that an adapter can load it alone.
 *
 * Kept as the sender's report function and not as the sender: `reportToServer` and
 * `stopSending` are among the names the build shortens, by how often each is used, and
 * a use of either here or in an adapter would shorten every other name differently
 * (the React entry grew by eleven bytes that way).
 */
let reportToActiveSession: ReportToSession | undefined;

/** Takes one report, as `McpSender.reportToServer` does. */
export type ReportToSession = (event: InstrumentationEvent, updatesState: boolean) => void;

/**
 * Told of every session as it starts, before it is the one that is on: the function that
 * reports to it, and the one that ends it. The adapters listen (`src/adapters/sessions.ts`):
 * they end the session it replaces, if they started that one, and tell the new one what
 * every connected store holds. An app that has no adapter sets no listener, and nothing
 * then holds on to a sender after it is stopped.
 */
export type SessionStartListener = (
  reportToSession: ReportToSession,
  stopSession: () => void,
) => void;

let sessionStartListener: SessionStartListener | undefined;

/** One listener, the adapters': set again, it replaces itself. */
export function listenForSessionStart(listener: SessionStartListener): void {
  sessionStartListener = listener;
}

/** What the adapters report with: `undefined` while no session is on. */
export function readActiveSession(): ReportToSession | undefined {
  return reportToActiveSession;
}

/**
 * The label of the root pod each name in a list of triggers starts with, noted by the
 * bridge (`describeCause` in `resolveEvent.ts`): `only` and `except` match a label
 * exactly, and a label may contain dots (`Catalog.preview`), so that cannot be read
 * back from the name.
 */
export const triggerLabels = new WeakMap<ReadonlyArray<string>, string[]>();

/** Another id for every `enable()`: the server starts afresh when it sees a new one. */
function createSessionId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** What stands in for a value that cannot be written down at all. */
const UNSERIALIZABLE = '{"__type":"Unserializable"}';
/**
 * What a pod that holds `undefined` is written as, in its report and in the whole
 * state alike. JSON has no `undefined`: a report would leave the value out, and the
 * state could only say `null`.
 */
const UNDEFINED = '{"__type":"Undefined"}';

/**
 * The JSON of one value, made when the value is reported. A pod may hold what cannot
 * be read at all (a getter that throws, a `Proxy` that was revoked): that value is
 * then written as a tag, and every other report goes on as before.
 */
function toSafeJson(value: unknown, redactedKeys: RegExp | undefined): string | undefined {
  try {
    return toWireJson(value, redactedKeys);
  } catch {
    return UNSERIALIZABLE;
  }
}

/** `{"a":1}` and `"b"`, `2` give `{"a":1,"b":2}`. A value there is none of adds nothing. */
function withField(objectJson: string, name: string, valueJson: string | undefined): string {
  return valueJson === undefined
    ? objectJson
    : `${objectJson.slice(0, -1)},${JSON.stringify(name)}:${valueJson}}`;
}

/** `{"Cart":<its JSON>}` from labels and the JSON of their values: a value there is none of is left out. */
function toObjectJson(valuesJson: Map<string, string | undefined>): string {
  const fields = Array.from(valuesJson).flatMap(([label, valueJson]) =>
    valueJson === undefined ? [] : [`${JSON.stringify(label)}:${valueJson}`],
  );
  return `{${fields.join(',')}}`;
}

/** After a request that did not arrive, the next one is made this much later, then twice that. */
const FIRST_RETRY_AFTER_MS = 1000;
const LONGEST_RETRY_AFTER_MS = 2000;
/** Reports that wait for the next request are let go of, oldest first, beyond this many. */
const MOST_REPORTS_WAITING = 100;

/**
 * Sends the bridge's reports to the MCP server (`npx rocket-state mcp`).
 *
 * Reports made in the same turn (one launch, usually) leave as one request, and requests
 * leave one after another, so the server gets them in the order they were made. Nothing
 * here can fail a write: a server that is not running only means the reports are lost,
 * and the next request that does arrive carries the whole state and says, by its
 * number, how many were. After a request that did not arrive, the reports made in the
 * next second or two wait and leave together: a browser prints every failed request,
 * and one line per report would fill its console.
 */
export function createMcpSender(mcpOptions: McpOptions, name: string): McpSender {
  const { only, except } = mcpOptions;
  if (only !== undefined && except !== undefined) {
    throw new Error('Rocket State: mcp takes "only" or "except", not both');
  }
  const url = `http://${hostInUrl(mcpOptions.host ?? DEFAULT_MCP_HOST)}:${mcpOptions.port ?? DEFAULT_MCP_PORT}/events`;
  const session: WireSession = {
    id: createSessionId(),
    name,
    startedAt: Date.now(),
    lru: mcpOptions.lru,
    only,
    except,
  };
  /**
   * The latest value of every labelled pod that was reported, as JSON: what the server
   * shows as the state. Kept as text, so that a value is written down once, when it is
   * reported, and never again when the whole state is sent.
   */
  const reportedState = new Map<string, string>();
  /**
   * What each pod that a waiting event reports held before the first of them (`undefined`
   * for a pod reported for the first time). Sent with the whole state: after reports that
   * never arrived, the server's value of a pod is older than that, and the difference
   * belongs to none of the events it is sent.
   */
  const stateBefore = new Map<string, string | undefined>();
  /** The JSON of every event that waits to be sent. */
  let queuedEvents: string[] = [];
  let reportedCount = 0;
  /** `true` for the first request and for the one after a request that did not arrive. */
  let sendsState = true;
  /** The request on its way: the next one waits for it. */
  let delivery: Promise<unknown> = Promise.resolve();
  /** A request is planned for when the one on its way has ended: it takes what waits then. */
  let isDeliveryPlanned = false;
  let isStopped = false;
  /** The server has been told of this session, or a request that does so is on its way. */
  let hasGreeted = false;
  /** Not before this moment is the server tried again, after a request that did not arrive. */
  let retryAt = 0;
  let retryAfterMs = FIRST_RETRY_AFTER_MS;
  /** Set while reports wait for `retryAt`. */
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const names = only ?? except;
  /** Asked of every key written, so that a value the server must not see never leaves. */
  const redactedKeys = toRedactedKeyTest(mcpOptions.redact);
  /**
   * `true` for a label or an origin that `only` / `except` leaves out. A name is matched
   * whole: `except: ['Catalog']` leaves `Catalog.preview` in, which may be a pod of its own.
   */
  function isLeftOut(text: string | undefined): boolean {
    if (names === undefined || text === undefined) {
      return false;
    }
    return names.includes(text) !== (only !== undefined);
  }

  /**
   * `only` and `except` hold `identify` labels and origin names. An error is no store that
   * `only` could have named: it is reported under `only` too, and `except` leaves one out
   * by its kind (`except: ['unhandled rejection']`).
   */
  function isReported(event: InstrumentationEvent): boolean {
    if (names === undefined) {
      return true;
    }
    if (only !== undefined) {
      if (event.source === 'error') {
        return true;
      }
      return !isLeftOut(event.identify) || (event.origin !== undefined && !isLeftOut(event.origin));
    }
    return !isLeftOut(event.identify) && !isLeftOut(event.origin);
  }

  function requestFailed(): void {
    // No server on that port (or no `fetch` here): the next request says what was lost
    sendsState = true;
    // What was reported while it was on its way waits now too, and at most a hundred wait
    queuedEvents = queuedEvents.slice(-MOST_REPORTS_WAITING);
    retryAt = Date.now() + retryAfterMs;
    retryAfterMs = Math.min(retryAfterMs * 2, LONGEST_RETRY_AFTER_MS);
  }

  /** The last request did not arrive: what is reported now leaves when `retryAt` has come. */
  function waitToRetry(waitMs: number): void {
    if (retryTimer === undefined) {
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        sendQueuedEvents();
      }, waitMs);
      // (In Node, a timer that is waited for keeps the process from ending)
      (retryTimer as { unref?: () => void }).unref?.();
    }
  }

  /**
   * Plans the next request. It is put together when the one on its way has ended, not
   * before: only then is it known whether that one arrived, and so whether this one
   * has to carry the whole state. (Put together earlier, a request that followed one
   * that failed left without the state, and the server showed nothing of what the
   * failed one had reported until the app wrote again.)
   */
  function sendQueuedEvents(): void {
    if (!isDeliveryPlanned) {
      isDeliveryPlanned = true;
      delivery = delivery.then(deliverQueuedEvents).catch(requestFailed);
    }
  }

  function deliverQueuedEvents(): Promise<void> | undefined {
    isDeliveryPlanned = false;
    if (isStopped || (queuedEvents.length === 0 && hasGreeted)) {
      // (The greeting found reports waiting, and took them along)
      return undefined;
    }
    const waitMs = retryAt - Date.now();
    if (waitMs > 0) {
      waitToRetry(waitMs);
      return undefined;
    }
    const events = queuedEvents;
    queuedEvents = [];
    hasGreeted = true;
    const batch: Omit<WireBatch, 'events' | 'state'> = {
      session,
      first: reportedCount - events.length + 1,
    };
    let body = withField(JSON.stringify(batch), 'events', `[${events.join(',')}]`);
    if (sendsState) {
      body = withField(
        withField(body, 'state', toObjectJson(reportedState)),
        'stateBefore',
        toObjectJson(stateBefore),
      );
      sendsState = false;
    }
    // (The events that wait from here on are the next batch's)
    stateBefore.clear();
    // `text/plain` keeps a browser from asking the server's permission first (a
    // "simple" request); the body is JSON all the same
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body }).then(
      (response) => {
        if (response.ok) {
          retryAfterMs = FIRST_RETRY_AFTER_MS;
        } else if (response.status === STATE_WANTED_STATUS) {
          // The server asks for the rest: another session had its attention in between
          // (a second tab of this app, say), and keeps these reports for when it has it
          sendsState = true;
          hasGreeted = false;
          sendQueuedEvents();
        } else {
          requestFailed();
        }
      },
    );
  }

  // The server hears of this session at once, with nothing in it yet: what it still
  // shows of the session before (a page that was reloaded) is then gone
  void Promise.resolve().then(sendQueuedEvents);

  function reportToServer(event: InstrumentationEvent, updatesState: boolean): void {
    if (!isReported(event)) {
      return;
    }
    const { value, action, ...described } = event;
    const wireEvent: Omit<WireEvent, 'value' | 'action'> = { at: Date.now(), ...described };
    const triggeredBy = event.triggeredBy;
    if (triggeredBy !== undefined) {
      // What is left out never leaves the page: not its value, and not its name either.
      // (A trigger is left out by the label of its root pod, which the name begins with;
      // a list that is not empty was made by `describeCause`, which noted the labels)
      const labels = triggerLabels.get(triggeredBy) as string[];
      wireEvent.triggeredBy = triggeredBy.map((trigger, index) =>
        isLeftOut(labels[index]) ? NOT_REPORTED : trigger,
      );
    }
    let valueJson = toSafeJson(value, redactedKeys);
    if (updatesState) {
      valueJson ??= UNDEFINED;
      if (!stateBefore.has(event.identify)) {
        stateBefore.set(event.identify, reportedState.get(event.identify));
      }
      reportedState.set(event.identify, valueJson);
    }
    reportedCount += 1;
    const eventJson = withField(
      withField(JSON.stringify(wireEvent), 'value', valueJson),
      'action',
      toSafeJson(action, redactedKeys),
    );
    if (queuedEvents.push(eventJson) === 1) {
      // Everything reported before this turn ends goes out together
      void Promise.resolve().then(sendQueuedEvents);
    } else if (sendsState && hasGreeted && queuedEvents.length > MOST_REPORTS_WAITING) {
      // The last request did not arrive (`sendsState` after the greeting), and no
      // server may ever answer: what waits for one is not kept without end. This
      // holds from the failure on, not only once the retry is planned: one launch
      // made in between sent every one of its reports
      queuedEvents.shift();
    }
  }

  function stopSending(): void {
    isStopped = true;
    queuedEvents = [];
    clearTimeout(retryTimer);
    // (Only the sender of the session that is on is ever stopped: the one a newer
    // session replaces is stopped by the listener below, before the newer one is on)
    reportToActiveSession = undefined;
  }

  // One session per program. The listener ends the session this one replaces and hands
  // this one the state of every store an adapter has connected; only then is it the
  // session that is on
  sessionStartListener?.(reportToServer, stopSending);
  reportToActiveSession = reportToServer;
  return { reportToServer, stopSending };
}

/** What a reaction's trigger is called when `only` or `except` leaves the pod out. */
const NOT_REPORTED = '(not reported)';
