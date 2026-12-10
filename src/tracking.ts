/**
 * Dependency tracking and batching — the scheduler at the heart of Rocket State.
 *
 * Two roles exist in the reactive graph:
 *  - A `TrackableSource` holds a value that can be read (every `PodNode`).
 *  - A `ReactiveSubscriber` reads sources and reacts when they change
 *    (satellites and computed pods).
 */

import type { ComputedPodNode } from './computed';
import type { PodNode } from './node';
import { Origin } from './origin';

export interface TrackableSource {
  /** Incremented every time the source's value actually changes. */
  version: number;
  /** Brings a lazily computed source up to date. A no-op for plain pods. */
  refresh(): void;
  addSubscriber(subscriber: ReactiveSubscriber): void;
  removeSubscriber(subscriber: ReactiveSubscriber): void;
}

/**
 * Something whose reads are recorded while it runs: every subscriber, and also a
 * `<Satellite.Each>` row, which records what it reads but is never attached to it
 * (its list is told of changes instead).
 */
export interface ReadRecorder {
  /** Every source read during the latest run, with the version seen at that read. */
  dependencies: Map<TrackableSource, number>;
  /** While `true`, each source read is told to notify this subscriber on change. */
  isSubscribed: boolean;
}

export interface ReactiveSubscriber extends ReadRecorder {
  /** Called by a source this subscriber is attached to, with itself, when its value changed. */
  onDependencyChanged(source: TrackableSource): void;
}

/** Work deferred until the outermost launch closes (satellites, change listeners). */
export interface QueuedSubscriber {
  run(): void;
}

/**
 * The satellite / computed pod / hook whose `.get()` calls are being recorded
 * right now, or `undefined` outside of any (or inside an untracked region).
 *
 * Tracking contexts nest like a stack, and the stack lives in the call stack:
 * every function below that changes `activeSubscriber` remembers the previous one
 * and restores it in a `finally` block, so an inner satellite never clobbers the
 * frame of the satellite or computed pod that created it.
 */
export let activeSubscriber: ReadRecorder | undefined;

/**
 * Who the writes being made right now are attributed to in DevTools: the
 * `origin(...)` given to the write or launch in progress, or else the satellite
 * (or other subscriber) that is running. The engine only carries the value; giving
 * it a name is the DevTools bridge's job.
 */
let activeOrigin: unknown;

let launchDepth = 0;
let isFlushing = false;
/** Subscribers waiting for the outermost launch to close (`holdSubscribers` swaps this set). */
let pendingSubscribers = new Set<QueuedSubscriber>();
/**
 * The set a flush runs, while new arrivals wait in `pendingSubscribers`: the two take
 * turns, so a pass copies nothing out of the set.
 */
let spareSubscribers = new Set<QueuedSubscriber>();
const flushErrors: unknown[] = [];

/**
 * Shared starting value for a subscriber's `dependencies`. The first tracked run
 * swaps in a real Map, so this one is never written to and costs nothing per subscriber.
 */
export const NO_DEPENDENCIES: Map<TrackableSource, number> = /* @__PURE__ */ new Map();

/** A satellite that keeps re-triggering itself is stopped after this many runs in one flush. */
const MAX_RUNS_PER_FLUSH = 100;

/** Called by every `.get()`: records the read for the active subscriber, if any. */
export function trackRead(source: TrackableSource): void {
  const subscriber = activeSubscriber;
  if (subscriber === undefined) {
    return;
  }
  subscriber.dependencies.set(source, source.version);
  if (subscriber.isSubscribed) {
    // Only a real subscriber ever sets `isSubscribed`
    source.addSubscriber(subscriber as ReactiveSubscriber);
  }
}

/**
 * Runs `work` while recording every source it reads as a dependency of `subscriber`.
 * Sources read by the previous run but not by this one are unsubscribed afterwards,
 * so a conditional read never leaves a stale subscription behind.
 *
 * Up to two arguments are forwarded to `work`, which lets callers pass an existing
 * function (a list row's render function, say) without wrapping it in a closure.
 */
export function runWithTracking<T>(
  subscriber: ReadRecorder,
  work: (firstArgument: never, secondArgument: never) => T,
  firstArgument?: unknown,
  secondArgument?: unknown,
): T {
  const previousDependencies = subscriber.dependencies;
  const previousSubscriber = activeSubscriber;
  const previousOrigin = activeOrigin;
  // (A reaction that reads the same pods on every run, an `onChange` listener, records
  // into the map it has: what it read before is all read again)
  subscriber.dependencies =
    (subscriber as { readsAlike?: boolean }).readsAlike && previousDependencies !== NO_DEPENDENCIES
      ? previousDependencies
      : new Map();
  activeSubscriber = subscriber;
  // Whatever this run writes was written by this subscriber, unless the write says
  // otherwise. One case apart: a subscriber without a label has no name to give, so
  // inside a launch the developer named it leaves that name standing. A satellite
  // created inside `launchPods(..., origin('Open workspace'))` makes its first run
  // there, and what it writes then is that launch's; one with a label of its own is
  // still named itself.
  activeOrigin =
    previousOrigin instanceof Origin &&
    (subscriber as { identify?: unknown }).identify === undefined
      ? previousOrigin
      : subscriber;
  try {
    return work(firstArgument as never, secondArgument as never);
  } finally {
    // Always restore in `finally` so an error inside a satellite never corrupts tracking
    activeSubscriber = previousSubscriber;
    activeOrigin = previousOrigin;
    // (Nothing to compare with on a first run, which is every run of a new list row)
    if (previousDependencies.size > 0 && previousDependencies !== subscriber.dependencies) {
      for (const source of previousDependencies.keys()) {
        if (!subscriber.dependencies.has(source)) {
          // (For a recorder that was never attached, this finds nothing to remove)
          source.removeSubscriber(subscriber as ReactiveSubscriber);
        }
      }
    }
  }
}

/** Runs `work` with tracking paused: `.get()` calls inside behave like `.peek()`. */
export function runUntracked<T>(work: () => T): T {
  const previousSubscriber = activeSubscriber;
  activeSubscriber = undefined;
  try {
    return work();
  } finally {
    activeSubscriber = previousSubscriber;
  }
}

/**
 * Returns `true` if any dependency changed since the subscriber last read it.
 * Dependencies are checked in read order, so a computed pod that the subscriber
 * would no longer reach is not recomputed needlessly.
 */
export function haveDependenciesChanged(subscriber: ReadRecorder): boolean {
  try {
    for (const [source, versionSeen] of subscriber.dependencies) {
      source.refresh();
      if (source.version !== versionSeen) {
        return true;
      }
    }
  } catch {
    // A computed pod that was read fails now. That is a change, and the error belongs
    // to the reader: its next read of that pod throws it, inside the reader's own
    // code, where a `try` / `catch` around the read can catch it.
    return true;
  }
  return false;
}

/** Defers a subscriber until the outermost launch closes. Duplicates collapse into one run. */
export function queueSubscriber(subscriber: QueuedSubscriber): void {
  pendingSubscribers.add(subscriber);
}

/**
 * Opens a launch whose writes come from `writeOrigin` (when one is given; the
 * enclosing origin stays otherwise). Internal: always paired with `endLaunch` in a
 * `finally` block, which must be handed the value returned here.
 */
export function beginLaunch(writeOrigin: unknown): unknown {
  const outerOrigin = activeOrigin;
  launchDepth += 1;
  activeOrigin = writeOrigin || outerOrigin;
  return outerOrigin;
}

export function endLaunch(outerOrigin: unknown): void {
  // Put back before the flush: a reaction woken by this launch is not part of it
  activeOrigin = outerOrigin;
  launchDepth -= 1;
  if (launchDepth === 0) {
    // (Copies are not let go of here: one nobody has been handed yet may still take
    // the next write, of this launch or of a later one. Unless a write of the launch
    // gave a list a named field: see `claimCopy`)
    if (unseenCopies === LIST_WITH_FIELD) {
      forgetCopies();
    }
    // (Asked before the call: a write that wakes nobody, which a write with no
    // listener is, was a tenth slower for the call to a flush with nothing to run)
    if (pendingSubscribers.size > 0) {
      flushPendingSubscribers();
    }
  }
}

/**
 * A value is copied once until somebody is handed it: a later write puts its change
 * into the copy an earlier write made, instead of copying again, in the same launch
 * or in a later one. A hundred writes to the items of one list copy the list once, not
 * a hundred times, also when each is a launch of its own and nobody reads in between.
 *
 * That is only right while nothing outside the engine has seen the copy. A node
 * whose value is such a copy carries the number below (`copiedIn`), and the number
 * moves on as soon as any value is given to outside code (`handOut`): every copy made
 * before that is then left alone for good. (Until 2026-11-30 it also moved on when the
 * outermost launch closed; nothing outside the engine can see a copy then either.)
 */
export let copyEpoch = 1;
/**
 * What the nodes that carry the current number hold: 0 while there is none, which is
 * the usual state; `COPIES_MADE` once a write left one holding a copy of the engine's
 * own; `LIST_WITH_FIELD` once such a copy is a list that a write gave a named field.
 */
export let unseenCopies = 0;
const COPIES_MADE = 1;
/** (Copies made, and one of them a list with a named field: both bits) */
export const LIST_WITH_FIELD = 3;

/**
 * Called by a write that leaves a node holding a copy of the engine's own, made now or
 * made earlier and changed in place: returns what the node is to carry.
 *
 * `isListWithField`: the write gave a list a field with a name (`note`, not a
 * position). Such a field is not state: a copy of the list leaves it out, and a change
 * made in place keeps it. Which write copies such a list must not depend on whether
 * anybody read in between, so it is copied where it was until 2026-11-30, whoever
 * reads: by a `push` (`concat`) and by the first write of a later launch, the
 * outermost launch closing then letting go of every copy (`endLaunch`). A named field
 * on a list is rare, and all it costs is copies made again.
 */
export function claimCopy(isListWithField?: boolean): number {
  unseenCopies |= isListWithField ? LIST_WITH_FIELD : COPIES_MADE;
  return copyEpoch;
}

export function forgetCopies(): void {
  if (unseenCopies !== 0) {
    unseenCopies = 0;
    copyEpoch += 1;
  }
}

/**
 * Every value the engine gives to code outside it passes through here. Whoever
 * receives it may keep it, and it may contain any of the copies, so from here on
 * none of them may change. A string, number or boolean cannot contain one.
 */
export function handOut<T>(value: T): T {
  // (Asked here first: nearly every value is handed out while there is no copy to protect)
  if (unseenCopies !== 0 && typeof value === 'object') {
    forgetCopies();
  }
  return value;
}

/**
 * How the state was at one moment, kept from that moment on. Nothing is copied when
 * it starts: starting one lets go of every copy the engine still owns (`forgetCopies`),
 * so no value a pod holds at that moment is ever changed in place, and all it takes is
 * to note, at the first write to a root after that moment, the value the root held
 * until then. A list's item pods follow their items, so where they were is noted too.
 */
export interface StateRecord extends HeldStateRecord {
  /** For each root pod written since: the value it held before that write. */
  rootValuesBefore: WeakMap<object, unknown>;
  /** For each list whose item pods have moved since: the nodes of its items as they were, by position. */
  itemNodesBefore: WeakMap<object, ReadonlyArray<unknown>>;
  /** For each item pod that has left its list since: the node of that list. */
  parentsBefore: WeakMap<object, unknown>;
  /** `true` once anything was noted: until then, the state is as it was. */
  hasRecordedChange: boolean;
  // What the engine does with a record is the record's own (`src/stateRecord.ts`), so
  // that the code exists only in a bundle that can start one: a write or a read asks
  // for the record (one comparison) and calls none of these while there is none.
  /** The value `node` had when the record was started (see `earlierState`). */
  readValueThen(node: PodNode<unknown>): unknown;
  /** The pod at position `key` of `listNode` then, or `undefined` (see `PodNode.getChild`). */
  findItemNodeThen(listNode: PodNode<unknown>, key: string | number): PodNode<unknown> | undefined;
  /** What a computed pod gives as of then: worked out from its sources as they were. */
  readComputedThen(node: ComputedPodNode<unknown>): unknown;
  /** A root is written: notes what it held until now, the first time. */
  noteRootValue(node: PodNode<unknown>, valueBefore: unknown): void;
  /** A list's item pods are about to move: notes where they were, the first time. */
  noteItemNodes(listNode: PodNode<unknown>, itemNodes: ReadonlyArray<unknown>): void;
  /** A computed pod takes another value: notes what it held, if it has a comparator. */
  noteHeldValue(node: ComputedPodNode<unknown>): void;
}

/**
 * How a record is held: by itself (strongly), or by a `WeakRef` to it. Both give it
 * with `deref()`, a `WeakRef` only for as long as the garbage collector leaves it.
 */
export interface HeldStateRecord {
  deref(): StateRecord | undefined;
}

/**
 * The record being kept, or `undefined`, which is the usual state: a write then pays
 * one comparison for it. Only the React bindings keep one, from the moment a page
 * starts to hydrate (`src/react/hydration.ts`), and they may hold it only weakly: a
 * write asks it for the record (`stateRecord?.deref()`), which is not there once the
 * garbage collector has taken it. (The empty reference is then asked at every write
 * until hydration starts again: one more call, where clearing it would take a
 * function in every bundle.)
 */
export let stateRecord: HeldStateRecord | undefined;

/**
 * Called by a cache (a computed pod, a `usePodValue` store, the copy of a computed
 * list) as it takes another value, with what it held: present only while a synced pod
 * holds a value React has not committed yet, which is nearly never, so the caller
 * asks for it before the call. If React never commits that value, every cache worked
 * out from it is given back what it held (`useSyncedPod`).
 */
export let notePreviewCache:
  ((cache: object, valueBefore: unknown, stateBefore: unknown) => void) | undefined;

export function setPreviewCacheNoter(noter: typeof notePreviewCache): void {
  notePreviewCache = noter;
}

/** Keeps `record` from now on, held strongly. (Records are made in `src/stateRecord.ts`.) */
export function keepStateRecord(record: StateRecord): StateRecord {
  stateRecord = record;
  return record;
}

/**
 * Holds the record being kept only weakly from now on: what it noted can be let go
 * of whenever memory is wanted, and until then it is kept up to date, and can be held
 * strongly again (`holdStateRecord`). An engine without `WeakRef` ends it at once.
 */
export function releaseStateRecord(): void {
  const record = stateRecord?.deref();
  stateRecord =
    record !== undefined && typeof WeakRef === 'function' ? new WeakRef(record) : undefined;
}

/**
 * Runs `work` with nothing it writes noted in the record. For a write that is no
 * change of the state: one that finishes creating a pod (which had no value before
 * to keep), or that brings a copy of another pod's value up to date.
 */
export function writeUnrecorded(work: () => void): void {
  const record = stateRecord;
  stateRecord = undefined;
  try {
    work();
  } finally {
    stateRecord = record;
  }
}

/**
 * While this is set, every read answers with the value its pod had at the moment
 * the record was started. A root the record knows nothing of is read as it is now:
 * it has not been written since.
 *
 * Only the React bindings set it, for the length of one selector run: a part of a
 * server-rendered page that is hydrated after a pod changed must render what its
 * HTML shows.
 */
export let earlierState: StateRecord | undefined;

/** Runs `work` with every pod read as it was when `record` was started. */
export function readAsOf<T>(record: StateRecord, work: () => T): T {
  const outerState = earlierState;
  earlierState = record;
  try {
    return work();
  } finally {
    earlierState = outerState;
  }
}

/** For the DevTools bridge and async pods; the core itself never needs to ask. */
export function readActiveOrigin(): unknown {
  return activeOrigin;
}

/**
 * A launch is a batch: a group of pod updates whose satellites, listeners and
 * components react once, when the outermost launch completes. A second argument,
 * `origin('Checkout')`, says where every write inside it came from.
 */
export function launchPods<T>(work: () => T, writeOrigin?: Origin): T {
  const outerOrigin = beginLaunch(writeOrigin);
  let result: T;
  try {
    result = work();
  } catch (error) {
    // The launch is closed all the same, so the launch counter is never left stuck.
    // A reaction that throws while it closes must not take the place of the error
    // of `work`, which is the one the caller is owed.
    try {
      endLaunch(outerOrigin);
    } catch {}
    throw error;
  }
  endLaunch(outerOrigin);
  return result;
}

/**
 * Runs `work` as a launch whose woken subscribers are collected in `heldSubscribers`
 * instead of being run when it closes. The pods themselves are updated (and marked
 * as changed) right away, so every read is up to date; only the reactions wait
 * until the caller passes the held subscribers to `queueSubscriber` itself.
 *
 * `useSyncedPod` needs this split: it updates its pod during React's render, where
 * reads must already be current, but may only notify other components at commit.
 */
export function holdSubscribers(heldSubscribers: Set<QueuedSubscriber>, work: () => void): void {
  const outerSubscribers = pendingSubscribers;
  pendingSubscribers = heldSubscribers;
  launchDepth += 1;
  try {
    work();
  } finally {
    // Restored in `finally` so an error can never leave the scheduler holding everything
    launchDepth -= 1;
    pendingSubscribers = outerSubscribers;
  }
}

/**
 * Counts a run of `subscriber` in this flush, and says whether it has run too often:
 * it is not run again in this flush, and that is all. Every other subscriber that is
 * waiting still runs (a listener that stores what another reaction wrote must not
 * lose it to someone else's loop). Out of line: a flush that carries it is too large
 * for the engine to inline what it runs.
 */
function hasRunTooOften(
  subscriber: QueuedSubscriber,
  runCounts: Map<QueuedSubscriber, number>,
  errors: unknown[],
): boolean {
  const runCount = runCounts.get(subscriber) ?? 0;
  runCounts.set(subscriber, runCount + 1);
  if (runCount === MAX_RUNS_PER_FLUSH + 1) {
    errors.push(new Error('Rocket State: a satellite keeps updating a pod it reads'));
  }
  return runCount > MAX_RUNS_PER_FLUSH;
}

function flushPendingSubscribers(): void {
  // A pod updated by a running satellite re-enters here; the outer loop picks it up.
  // (Called only when something waits: `endLaunch` asks.)
  if (isFlushing) {
    return;
  }
  isFlushing = true;
  // Subscribers flush outside whichever satellite or computed pod performed the update
  const previousSubscriber = activeSubscriber;
  activeSubscriber = undefined;
  // (One list for every flush, emptied below: a flush never runs inside another)
  const errors = flushErrors;
  /**
   * How often each subscriber has run since the first pass. Only one that keeps
   * waking itself runs again and again; a long chain, each link of which wakes the
   * next, takes many passes and runs every link once. (No map while one pass is
   * enough, which is nearly every flush.)
   */
  let runCounts: Map<QueuedSubscriber, number> | undefined;
  try {
    while (pendingSubscribers.size > 0) {
      // The two sets take turns: this pass runs the one that was filled, and updates
      // triggered during it are queued in the other, for the next pass
      const subscribersToRun = pendingSubscribers;
      pendingSubscribers = spareSubscribers;
      spareSubscribers = subscribersToRun;
      for (const subscriber of subscribersToRun) {
        // (From the second pass on, which few flushes have)
        if (runCounts !== undefined && hasRunTooOften(subscriber, runCounts, errors)) {
          continue;
        }
        try {
          subscriber.run();
        } catch (error) {
          // Keep going so one failing satellite cannot leave the others stale
          errors.push(error);
        }
      }
      subscribersToRun.clear();
      // (Made only for a second pass: a `Map` per flush was an eighth of a write
      // that wakes one listener)
      if (runCounts === undefined && pendingSubscribers.size > 0) {
        runCounts = new Map();
      }
    }
  } finally {
    activeSubscriber = previousSubscriber;
    isFlushing = false;
  }
  if (errors.length > 0) {
    const firstError = errors[0];
    errors.length = 0;
    // The first failure is the one reported to whoever made the update
    throw firstError;
  }
}
