import { isSessionOn, reportState, type StateReport } from '../reportedState';
import type { AdapterSource } from '../../types';
import { isObject, type ReadSnapshot } from './actorTree';
import { describeEvent, isEvent } from './eventDescription';
import type { XStateEvent, XStateInspectionEvent, XStateInspectionObserver } from './xstateTypes';

/** How one inspection report reads and names what it is told. */
export interface InspectionSettings {
  source: AdapterSource;
  identify: string;
  ignoreEvent: ((event: XStateEvent) => boolean) | undefined;
  /** What the agent is shown, built from the root and the snapshots it is handed. */
  describe(root: object, readSnapshot: ReadSnapshot): unknown;
  /**
   * `true` for XState actors: an event that reaches an actor that no longer runs is
   * reported as it arrives, since nothing follows it, and an error the root's own action
   * threw is looked for after each event the root is sent.
   */
  watchesActors: boolean;
  /**
   * `true` for an inspector handed to `createActor()`, which learns its root from what it
   * is told: the actor whose session id is the `rootId` of a snapshot it is shown.
   */
  findsRoot: boolean;
}

export interface InspectionReport extends XStateInspectionObserver {
  /** Starts reporting under the label, with `root` as what is shown. */
  connect(root: object): void;
  /** Ends it: what the observer is told from then on is not read. */
  stop(): void;
}

/** What an actor holds now, read from it. A store has the same method. */
export function readLiveSnapshot(actorRef: object): unknown {
  // (Read by its name as a string: the build shortens `getSnapshot`)
  const getSnapshot = (actorRef as Record<string, unknown>)['getSnapshot'];
  return typeof getSnapshot === 'function' ? getSnapshot.call(actorRef) : undefined;
}

/**
 * The one handler of every inspection event, for an actor's system and for a store. It is
 * told of events before they are processed and of the snapshots they leave; the tree it
 * reports is built from the snapshots it was shown (an actor not shown yet is read once),
 * since XState processes a parent's reaction to its child inside the child's update, and
 * reading the children then would put the child's change under the parent's event.
 *
 * It never throws: XState 5 calls an inspector inside `send()`, unguarded.
 */
export function createInspectionReport(settings: InspectionSettings): InspectionReport {
  let root: object | undefined;
  let stateReport: StateReport | undefined;
  let isStopped = false;
  /** `true` while a report is made for an event, whose snapshots are the ones to show. */
  let isReportingEvent = false;
  let snapshotsSeen = new WeakMap<object, unknown>();
  /** The actor that sent each event, as `@xstate.event` named it before the snapshot. */
  const sendersOfEvents = new WeakMap<object, unknown>();
  let rootEventToCheck: XStateEvent | undefined;

  function readSnapshot(actorRef: object): unknown {
    if (!snapshotsSeen.has(actorRef)) {
      snapshotsSeen.set(actorRef, readLiveSnapshot(actorRef));
    }
    return snapshotsSeen.get(actorRef);
  }

  function readValue(): unknown {
    // Read outside an event (as the report connects, as a session starts), what each
    // actor holds now is what to show: events while no session was on were not seen
    if (!isReportingEvent) {
      snapshotsSeen = new WeakMap();
    }
    return settings.describe(root as object, readSnapshot);
  }

  function reportEvent(event: XStateEvent, changedNothing: boolean, notProcessedBy?: string): void {
    let isIgnored = false;
    try {
      isIgnored = settings.ignoreEvent?.(event) === true;
    } catch {
      // The event is named
    }
    if (isIgnored && changedNothing) {
      return;
    }
    const { action, origin } = describeEvent(event, sendersOfEvents.get(event), notProcessedBy);
    isReportingEvent = true;
    try {
      // (An ignored event's sender is still named: it is no part of the event)
      stateReport?.reportChange(isIgnored ? undefined : action, origin);
    } finally {
      isReportingEvent = false;
    }
  }

  // Run after the events sent with the root's last one are processed: an action or a
  // guard that threw puts the root in `error` with no snapshot for an inspector
  function checkRootForError(): void {
    const event = rootEventToCheck;
    rootEventToCheck = undefined;
    if (event === undefined) {
      return;
    }
    try {
      const snapshotNow = readLiveSnapshot(root as object);
      if (
        isObject(snapshotNow) &&
        snapshotNow['status'] === 'error' &&
        snapshotsSeen.get(root as object) !== snapshotNow
      ) {
        snapshotsSeen.set(root as object, snapshotNow);
        reportEvent(event, false);
      }
    } catch {
      // Nothing to report
    }
  }

  /** `@xstate.event`: an event on its way to an actor, which may never be processed. */
  function noteEvent(target: Record<string, unknown>, event: XStateEvent, sender: unknown): void {
    if (isObject(sender)) {
      sendersOfEvents.set(event, sender);
    }
    // (`xstate.init` reaches an actor whose status is already its first one)
    const status = event.type === 'xstate.init' ? 'active' : readStatus(target);
    if (status !== 'active') {
      // An error an earlier event left is reported first, as it came first
      checkRootForError();
      reportEvent(event, true, `${String(target['id'])} is ${String(status)}`);
      return;
    }
    if (target !== root) {
      return;
    }
    if (rootEventToCheck === undefined) {
      void Promise.resolve().then(checkRootForError);
    }
    rootEventToCheck = event;
  }

  function readStatus(actorRef: object): unknown {
    const snapshot = readLiveSnapshot(actorRef);
    return isObject(snapshot) ? snapshot['status'] : 'active';
  }

  /**
   * For an inspector handed to `createActor()`: takes the actor a snapshot is shown of
   * as the root when it is its system's root. The first is connected, and shown as it
   * is then (the event it started with is not reported again); a later one (the app
   * made the actor again) replaces it under the same report. Returns `true` when the
   * event was reported by connecting.
   */
  function findRoot(
    actorRef: Record<string, unknown>,
    snapshot: unknown,
    rootId: unknown,
  ): boolean {
    if (actorRef === root || actorRef['sessionId'] !== rootId) {
      return false;
    }
    root = actorRef;
    if (stateReport !== undefined) {
      return false;
    }
    snapshotsSeen.set(actorRef, snapshot);
    isReportingEvent = true;
    try {
      stateReport = reportState(settings.source, settings.identify, readValue);
    } finally {
      isReportingEvent = false;
    }
    return true;
  }

  function handle(inspectionEvent: XStateInspectionEvent): void {
    const { actorRef, event, snapshot } = inspectionEvent;
    // (A microstep carries an event and a snapshot too: the step of an event under way,
    // whose snapshot follows)
    if (!isObject(actorRef) || !isEvent(event) || inspectionEvent.type === '@xstate.microstep') {
      return;
    }
    if (
      settings.findsRoot &&
      snapshot !== undefined &&
      findRoot(actorRef, snapshot, inspectionEvent.rootId)
    ) {
      return;
    }
    if (
      !isSessionOn() ||
      root === undefined ||
      // (Another system's actor: an inspector handed to two actors follows the last root)
      actorRef['system'] !== (root as Record<string, unknown>)['system']
    ) {
      return;
    }
    if (snapshot === undefined) {
      if (settings.watchesActors && inspectionEvent.type === '@xstate.event') {
        noteEvent(actorRef, event, inspectionEvent.sourceRef);
      }
      return;
    }
    if (isObject(inspectionEvent.sourceRef)) {
      sendersOfEvents.set(event, inspectionEvent.sourceRef);
    }
    const snapshotBefore = snapshotsSeen.get(actorRef);
    snapshotsSeen.set(actorRef, snapshot);
    reportEvent(event, snapshot === snapshotBefore);
  }

  return {
    next(inspectionEvent) {
      if (isStopped) {
        return;
      }
      try {
        handle(inspectionEvent);
      } catch {
        // Never into the app's `send()`
      }
    },
    connect(rootToReport) {
      root = rootToReport;
      stateReport = reportState(settings.source, settings.identify, readValue);
    },
    stop() {
      isStopped = true;
      stateReport?.stopReporting();
    },
  };
}
