import { findPodNode } from '../handle';
import { emitInstrumentationEvent } from '../instrumentation';
import {
  haveDependenciesChanged,
  notePreviewCache,
  queueSubscriber,
  runWithTracking,
} from '../tracking';
import type { EqualityComparator, PodSource } from '../types';
import { readValueWhenHydrating } from './hydration';
import { ReactStore, readGet } from './readerStore';

/**
 * The external store behind one `usePodValue()` call: it evaluates a pod or selector,
 * remembers which pods were read, and tells React when the result changes.
 *
 * A store is for one source, one equality function and one label, for good (see
 * `ReactStore`): still running the selector it was rendered with, still attached to
 * the pods that selector read, whatever a render React never commits passed.
 *
 * It is deliberately a single small object (not a computed pod plus a satellite)
 * because a list renders one of these per row. All fields are assigned in the
 * constructor, in the same order, so every instance shares one hidden class.
 */
export class SelectorStore<T> extends ReactStore {
  readonly selectorSource: PodSource<T>;
  /**
   * What `source` is read through when it is a pod (its node, read directly, without
   * a Proxy trap) or a pod look-alike (itself); `undefined` for a function.
   */
  private readonly sourceNode: { get(): unknown } | undefined;
  readonly equalityComparator: EqualityComparator<T> | undefined;
  /** The label DevTools reports this store under: the one of the render that made it. */
  readonly identify: string | undefined;
  currentValue: T;
  /** A dependency announced a change that has not been evaluated yet. */
  isStale: boolean;
  /**
   * `undefined` while the cached value can be trusted. `SELECTOR_FAILED` after the
   * selector threw (`NEVER_SELECTED` when it has never given a value): it is run
   * again at the next read. Or what the equality function threw, in a wrapper: thrown
   * again at every read until a pod the selector read has changed (the function was
   * asked about this very pair of values).
   */
  selectionFailure: SelectionFailure | undefined;
  readonly getSnapshot: () => T;

  /**
   * `latestStore` is the store of the render before, if there was one. A result equal
   * to the value of the store on screen is given that value's reference, so React and
   * everything that compares by reference see no change. (Not the value of a store
   * whose render was never committed: what that render selected was never on screen.)
   */
  constructor(
    source: PodSource<T>,
    isEqual: EqualityComparator<T> | undefined,
    identify: string | undefined,
    latestStore: SelectorStore<T> | undefined,
  ) {
    super(latestStore);
    const previousStore = this.storeOnScreen as SelectorStore<T> | undefined;
    this.selectorSource = source;
    this.sourceNode = typeof source === 'function' ? undefined : (findPodNode(source) ?? source);
    this.equalityComparator = isEqual;
    this.identify = identify;
    this.currentValue = undefined as T;
    this.isStale = false;
    this.selectionFailure = NEVER_SELECTED;
    this.getSnapshot = () => this.readSelection();
    let value: T;
    try {
      value = this.evaluate();
    } catch {
      // Not thrown from here: the store's first read runs the selector again and
      // throws what it throws, unless that read is one that hydrates server HTML.
      // The server had a value to render, and the store answers with that one first
      // (`readWhenHydrating`), so that React keeps the DOM around this component.
      return;
    }
    this.selectionFailure = undefined;
    this.currentValue =
      previousStore !== undefined &&
      previousStore.selectionFailure !== NEVER_SELECTED &&
      this.isSame(value, previousStore.currentValue)
        ? previousStore.currentValue
        : value;
  }

  /** A pod we read was updated: evaluate once the launch closes. */
  onDependencyChanged(): void {
    this.isStale = true;
    queueSubscriber(this);
  }

  run(): void {
    if (!this.isSubscribed) {
      return;
    }
    const previousValue = this.currentValue;
    // Kept for the DevTools report: which of the pods read last time changed
    const previousDependencies = this.dependencies;
    try {
      this.refresh();
    } catch {
      // The selector (or the equality function) threw outside of React's render:
      // typically a component whose data was just removed and that its parent is about
      // to unmount. Stay stale and let React decide: if the component is still
      // mounted, its next render runs the selector again and the error surfaces there
      // (error boundaries work).
      this.onStoreChange?.();
      return;
    }
    if (Object.is(previousValue, this.currentValue)) {
      return;
    }
    if (this.identify !== undefined) {
      emitInstrumentationEvent(
        'usePodValue',
        this.identify,
        previousDependencies,
        this.currentValue,
      );
    }
    this.onStoreChange?.();
  }

  /**
   * What the server rendered for this store, for a render that hydrates its HTML:
   * the source's result for the values the pods held then (see `hydration.ts`).
   */
  override readWhenHydrating(): T {
    return readValueWhenHydrating(this, this.selectorSource, this.getSnapshot);
  }

  /** Runs the source while recording every pod it reads. */
  private evaluate(): T {
    const sourceNode = this.sourceNode;
    return sourceNode === undefined
      ? runWithTracking(this, this.selectorSource as () => T)
      : (runWithTracking(this, readGet, sourceNode) as T);
  }

  /** `true` when a render that passes these is rendered by this store. */
  isFor(
    source: PodSource<T>,
    isEqual: EqualityComparator<T> | undefined,
    identify: string | undefined,
  ): boolean {
    return (
      this.selectorSource === source &&
      this.equalityComparator === isEqual &&
      this.identify === identify
    );
  }

  private isSame(nextValue: T, previousValue: T): boolean {
    const isEqual = this.equalityComparator;
    // (The very same value needs no second opinion)
    return (
      Object.is(nextValue, previousValue) ||
      (isEqual !== undefined && isEqual(nextValue, previousValue))
    );
  }

  private readSelection(): T {
    // While unsubscribed (the render before React subscribes) nobody announces
    // changes to us, so every snapshot must check the dependencies itself.
    if (this.isStale || !this.isSubscribed) {
      this.refresh();
    }
    return this.currentValue;
  }

  private refresh(): void {
    const failure = this.selectionFailure;
    const haveChanged = haveDependenciesChanged(this);
    if (typeof failure === 'object' && !haveChanged) {
      // The equality function has no other answer for these two values
      throw failure.error;
    }
    if (failure !== undefined || haveChanged) {
      this.recompute();
    }
    this.isStale = false;
  }

  /** Keeps the previous reference when the new result is equal, so React can bail out. */
  private recompute(): void {
    // Stays set if the selector throws, so the next read evaluates again (and throws
    // again, this time inside React's render) instead of serving a stale value
    const failureBefore = this.selectionFailure;
    const hasValue = failureBefore !== NEVER_SELECTED;
    this.selectionFailure = hasValue ? SELECTOR_FAILED : NEVER_SELECTED;
    const nextValue = this.evaluate();
    let isSameValue: boolean;
    try {
      // (A first value has nothing to be equal to)
      isSameValue = hasValue && this.isSame(nextValue, this.currentValue);
    } catch (error) {
      // React reads a store several times for one change (when it is told, when it
      // renders). The function is asked once, and every read throws what it threw.
      this.selectionFailure = { error };
      throw error;
    }
    this.selectionFailure = undefined;
    if (!isSameValue) {
      if (notePreviewCache !== undefined) {
        // (Given back if the value was worked out from a preview React never commits)
        notePreviewCache(this, this.currentValue, failureBefore);
      }
      this.currentValue = nextValue;
    }
  }

  override connectStore(onStoreChange: () => void): () => void {
    // Changes made between render and subscription were never announced to us
    this.isStale = true;
    // On screen from now on: a render that passes another selector is compared with this store
    this.storeOnScreen = undefined;
    return super.connectStore(onStoreChange);
  }
}

/**
 * Why the cached value cannot be trusted: the selector threw (`SELECTOR_FAILED`, or
 * `NEVER_SELECTED` when it has never given a value), which the next read runs again,
 * or the equality function threw this, which every read throws again.
 */
export type SelectionFailure =
  typeof SELECTOR_FAILED | typeof NEVER_SELECTED | { readonly error: unknown };

const SELECTOR_FAILED = 1;
/** The selector threw before it ever gave a value: there is nothing to compare its first one with. */
const NEVER_SELECTED = 2;
