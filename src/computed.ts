import { emitInstrumentationEvent } from './instrumentation';
import { acceptsUpdate, notifySubscribers, PodNode, type PodNodeOptions } from './node';
import { createComputedHandle, rejectReadonlyWrite } from './proxy';
import {
  earlierState,
  haveDependenciesChanged,
  notePreviewCache,
  stateRecord,
  NO_DEPENDENCIES,
  runWithTracking,
  trackRead,
  type ReactiveSubscriber,
  type TrackableSource,
} from './tracking';
import { readChildValue } from './values';

/**
 * A lazy, memoized pod derived from other pods: `pod(() => a$.get() + b$.get())`.
 *
 * It is both a source (others read it) and a subscriber (it reads others):
 *  - Nothing is computed until someone reads it.
 *  - When a dependency changes it only marks itself stale and passes the "may have
 *    changed" signal on. The recalculation happens on the next read, after every
 *    pod in the graph already holds its new value — so a diamond-shaped graph is
 *    never observed half-updated.
 *  - It subscribes to its dependencies only while something subscribes to it.
 *    An abandoned computed pod is therefore not kept alive by the pods it read.
 *
 * A field of its value (`summary$.total`) is a computed pod of its own, made on
 * first access and kept on this node: it reads this pod and picks the field out.
 * Everything above therefore holds for a field too, and a reader of one field is
 * not woken when this pod's value changes in another.
 */
export class ComputedPodNode<T> extends PodNode<T> implements ReactiveSubscriber {
  dependencies: Map<TrackableSource, number>;
  /** `true` while at least one satellite / computed pod / hook is subscribed to this pod. */
  isSubscribed: boolean;
  /** The cached value must be verified against the dependencies before it is used. */
  isStale: boolean;
  /** Our subscribers were told we may have changed and have not read us since. */
  private hasAnnouncedChange: boolean;
  /** The last run of the compute function threw: the cached value cannot be trusted. */
  hasFailed: boolean;
  readonly compute: () => T;

  constructor(
    compute: () => T,
    options: PodNodeOptions<T> | undefined,
    /** For a field: the computed pod it is a field of, and its name there. */
    parent: PodNode<unknown> | undefined,
    key: string,
  ) {
    super(undefined as T, parent, key, options);
    this.handle = createComputedHandle(this);
    this.dependencies = NO_DEPENDENCIES;
    this.isSubscribed = false;
    this.isStale = true;
    this.hasAnnouncedChange = false;
    this.hasFailed = false;
    this.compute = compute;
  }

  override get(): T {
    if (earlierState !== undefined) {
      return this.peek();
    }
    // (A pod that is up to date, which a satellite's check has just made it, is read
    // without a `try`: a tenth of a chain of computed pods was the `finally` here)
    if (this.isStale) {
      try {
        this.refresh();
      } catch (error) {
        // Also when the compute function threw: a reader that caught the error must
        // still be woken when this pod can be worked out again
        trackRead(this);
        throw error;
      }
    }
    trackRead(this);
    return this.currentValue;
  }

  override peek(): T {
    if (earlierState !== undefined) {
      // Read as of an earlier moment (see `earlierState`): worked out from its sources
      // as they were then, and not kept (`stateRecord.ts`)
      return earlierState.readComputedThen(this) as T;
    }
    this.refresh();
    return this.currentValue;
  }

  /** Brings the cached value up to date, recomputing only if a dependency really changed. */
  override refresh(): void {
    if (!this.isStale) {
      return;
    }
    // A reader is looking at us again, so the next dependency change must be announced anew.
    // (If the compute function throws below, we stay stale and the next read retries.)
    this.hasAnnouncedChange = false;
    const hasNeverComputed = this.version === 0;
    if (hasNeverComputed || this.hasFailed || haveDependenciesChanged(this)) {
      recompute(this);
    }
    // Without subscribers nobody tells us about changes, so the next read must re-check
    this.isStale = !this.isSubscribed;
  }

  onDependencyChanged(): void {
    this.isStale = true;
    if (this.hasAnnouncedChange) {
      // Our readers already know and will re-read us when the launch closes
      return;
    }
    this.hasAnnouncedChange = true;
    // Told through a list, not from inside one another: a long chain of computed pods
    // would otherwise be as many calls deep as it is long
    if (isAnnouncing) {
      // (The loop below is running further up the call stack, and will come to this one)
      computedPodsToAnnounce[announceCount] = this;
      announceCount += 1;
      return;
    }
    isAnnouncing = true;
    try {
      // The first one is told at once: a computed pod read by a satellite or a
      // component, which is nearly every one, never goes into the list. And the list
      // is never cut short (`length = 0` gives its storage up, and the next push
      // allocates it again): each slot is emptied as it is taken, so the list keeps
      // no pod alive. (Unless a reader throws as it is told: the slots after it keep
      // their pods until later announcements fill them again.)
      notifySubscribers(this);
      for (let index = 0; index < announceCount; index += 1) {
        const computedPod = computedPodsToAnnounce[index] as PodNode<unknown>;
        computedPodsToAnnounce[index] = undefined;
        notifySubscribers(computedPod);
      }
    } finally {
      isAnnouncing = false;
      announceCount = 0;
    }
  }

  override addSubscriber(subscriber: ReactiveSubscriber): void {
    super.addSubscriber(subscriber);
    if (this.isSubscribed) {
      return;
    }
    // First subscriber: start listening to our own dependencies. A subscriber is
    // only ever added right after reading (and thus refreshing) this pod, so the
    // cached value is known to be current at this moment, unless that read failed.
    this.isSubscribed = true;
    this.isStale = this.hasFailed;
    this.hasAnnouncedChange = false;
    for (const source of this.dependencies.keys()) {
      source.addSubscriber(this);
    }
  }

  override removeSubscriber(subscriber: ReactiveSubscriber): void {
    super.removeSubscriber(subscriber);
    if (!this.isSubscribed || this.subscribers !== undefined) {
      return;
    }
    // Last subscriber left: stop listening so this pod can be garbage collected
    this.isSubscribed = false;
    this.isStale = true;
    for (const source of this.dependencies.keys()) {
      source.removeSubscriber(this);
    }
  }

  /** The computed pod of one field of this pod's value, created on first access. */
  override getChild(key: string | number): PodNode<unknown> {
    const name = String(key);
    let fieldNode = this.namedChildren?.get(name);
    if (fieldNode === undefined) {
      fieldNode = new ComputedPodNode(
        () => readChildValue(this.get(), name),
        undefined,
        this,
        name,
      );
      (this.namedChildren ??= new Map()).set(name, fieldNode);
    }
    return fieldNode;
  }

  // A computed pod's handle has no write methods, so nothing a user holds can reach
  // the two below. They are what the engine's own code meets on this node.

  /** Every write of a `PodNode` ends here: one that got this far is a bug in the engine. */
  override replaceValue(): never {
    return rejectReadonlyWrite();
  }

  /**
   * `restorePods({ only: [total$] })` and `{ except: [summary$.total] }` reset and
   * restore through here. There is nothing to put back: this pod follows its sources.
   */
  override hydrate(): void {}
}

/** The computed pods that have gone stale and whose readers are still to be told. */
const computedPodsToAnnounce: Array<PodNode<unknown> | undefined> = [];
/** How many of `computedPodsToAnnounce` wait, from the start. */
let announceCount = 0;
/** `true` while a computed pod tells its readers: one it wakes waits in the list. */
let isAnnouncing = false;

/** Runs the compute function now and stores the result if the comparator accepts it. */
function recompute<T>(node: ComputedPodNode<T>): void {
  const hadFailed = node.hasFailed;
  // Stays set if the compute function throws, so the next read runs it again
  // instead of quietly serving the value from before the failure
  node.hasFailed = true;
  const previousDependencies = node.dependencies;
  const nextValue = runWithTracking(node, node.compute);
  const hasNeverComputed = node.version === 0;
  // (After a failure every reader is told, also of a value equal to the one from
  // before it: what a reader saw last was the error. The comparator is asked all the
  // same, because it may be what failed, and then fails again until it can answer.)
  const isAccepted =
    hasNeverComputed || acceptsUpdate(node, nextValue, node.currentValue) || hadFailed;
  // Only now: a comparator that throws is a failure like one of the compute function
  node.hasFailed = false;
  if (!isAccepted) {
    return;
  }
  // (Each asked before the call: only the React bindings ever set either)
  // A record of the state is kept: notes what a pod with a comparator held (`stateRecord.ts`)
  stateRecord?.deref()?.noteHeldValue(node);
  if (notePreviewCache !== undefined) {
    notePreviewCache(node, node.currentValue, node.version);
  }
  node.currentValue = nextValue;
  node.version += 1;
  const identify = node.podOptions?.identify;
  if (identify !== undefined) {
    emitInstrumentationEvent('computedPod', identify, previousDependencies, nextValue);
  }
}
