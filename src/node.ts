import { hydrationFlags, POD_NODE } from './handle';
import { emitInstrumentationEvent, type InstrumentationLabel } from './instrumentation';
import { Origin, takeOrigin } from './origin';
import { getReadonlyHandle } from './proxy';
import {
  NO_KEY,
  readInitialValue,
  storesAfterReset,
  trackModifiedPod,
  type WeakReference,
} from './registry';
import { connectAgain, runFirstTime, Satellite } from './satellite';
import {
  beginLaunch,
  claimCopy,
  copyEpoch,
  earlierState,
  endLaunch,
  handOut,
  LIST_WITH_FIELD,
  readActiveOrigin,
  runUntracked,
  stateRecord,
  trackRead,
  unseenCopies,
  type ReactiveSubscriber,
  type TrackableSource,
} from './tracking';
import type { ChangeListener, IdentifyOptions, ListenerControls, ReadonlyPod } from './types';
import {
  cloneDeep,
  collectionHooks,
  copyFields,
  defineProtoField,
  copyWithChild,
  hasOwnKey,
  isTraversable,
  readChildValue,
  toItemIndex,
} from './values';

export interface PodNodeOptions<T> {
  identify?: InstrumentationLabel;
  /**
   * The label of the reducer pod or async pod this pod holds the state of. Such a pod
   * reports nothing itself (its owner does, once per dispatch or request), but a
   * reaction it wakes is told its name. Read by the DevTools bridge only.
   */
  ownerLabel?: InstrumentationLabel;
  restorable?: boolean;
  // Declared with method syntax so that `PodNode<T>` stays assignable to `PodNode<unknown>`
  shouldUpdate?(nextValue: T, previousValue: T): boolean;
}

/**
 * One node of a pod's state tree. A root node is created by `pod()`; child nodes
 * are created lazily the first time a key such as `state$.user.name` is accessed.
 *
 * Every node caches its own `currentValue`, so reads are a single field access.
 * A write keeps the tree consistent in two directions:
 *  - downward: existing child nodes whose value changed are updated and notified;
 *  - upward: each ancestor receives a shallow copy of its value with the changed
 *    key replaced (copy-on-write) and is notified. A copy an earlier write made, that
 *    nobody has been handed since, takes the change in place (see `copyEpoch`).
 * Sibling nodes are never touched, so their readers are never woken.
 *
 * Every field is assigned in the constructor, in the same order, so all nodes
 * share one hidden class (monomorphic property access in V8 and Hermes).
 */
export class PodNode<T> implements TrackableSource {
  currentValue: T;
  /** Incremented on every change at or below this node. */
  version: number;
  /** Incremented only when this node's own value or one of its direct entries is replaced. */
  shallowVersion: number;
  /** `undefined` for a root, and for a list item's node after its item left the list. */
  parent: PodNode<unknown> | undefined;
  /**
   * This node's key in its parent: a name, or a position (a number) for the node of
   * a list item, which is given another position when its item moves.
   */
  keyInParent: string | number;
  /** The child nodes that have a name (`user`, `length`, ...). */
  namedChildren: Map<string, PodNode<unknown>> | undefined;
  /**
   * The nodes of a list's items, by position, with a hole wherever no pod was asked
   * for. An array, not a map, so that removing one item of a thousand moves the
   * nodes after it down with one splice instead of a thousand deletes and inserts.
   */
  itemNodes: Array<PodNode<unknown> | undefined> | undefined;
  /**
   * Who to notify on change. Most nodes have exactly one subscriber (a list row, a
   * text leaf), so a lone subscriber is stored directly and a Set is only
   * allocated once a second one arrives.
   */
  subscribers: ReactiveSubscriber | Set<ReactiveSubscriber> | undefined;
  /** The object handed to user code: a Proxy, or this node itself for leaf values. */
  handle: object | undefined;
  readonlyHandle: object | undefined;
  /** Stable React key for this node's list row, assigned on first use (0 = none yet). */
  rowKey: number;
  /** Says whether a later write may change `currentValue` in place (see `copyEpoch`). */
  copiedIn: number;
  /**
   * `undefined` until `.reset()` is called on this pod; from then on the origin that
   * was active at that moment, or `true` when there was none. A reset to the value
   * the pod already holds changes nothing a listener could hear, and two things must
   * know of it all the same: a persisted pod that is still loading (what was stored
   * is then not loaded) and an async pod (its request and its arguments are reset).
   * A reset that left pods below a root out (`restorePods({ except })`) marks the
   * root with a pair: who made it, and the nodes of those pods.
   */
  resetBy: unknown;
  /** Registry entry, present while this root differs from its initial value. */
  modifiedReference: WeakReference<PodNode<unknown>> | undefined;
  /**
   * The value a root was created with. Children derive theirs from the root's, and
   * hold none: a child pod must not keep what it held when it was first asked for (a
   * document that has been closed since) alive for as long as the pod is.
   */
  readonly initialValue: T;
  /** The options a root was created with (`identify`, `shouldUpdate`, `restorable`). */
  readonly podOptions: PodNodeOptions<T> | undefined;

  constructor(
    value: T,
    parent: PodNode<unknown> | undefined,
    key: string | number,
    options: PodNodeOptions<T> | undefined,
  ) {
    this.currentValue = value;
    this.version = 0;
    this.shallowVersion = 0;
    this.parent = parent;
    this.keyInParent = key;
    this.namedChildren = undefined;
    this.itemNodes = undefined;
    this.subscribers = undefined;
    this.handle = undefined;
    this.readonlyHandle = undefined;
    this.rowKey = 0;
    this.copiedIn = 0;
    this.resetBy = undefined;
    this.modifiedReference = undefined;
    this.initialValue = parent === undefined ? value : (undefined as T);
    this.podOptions = options;
  }

  get [POD_NODE](): PodNode<T> {
    return this;
  }

  /**
   * The hydration status pod of a root created with `persist`, `undefined` for any
   * other pod. Found in a map, not kept in a field of every node: only a persisted
   * root has one, and two fields more on `PodNode` made creating a pod of an object
   * a sixth slower. (A getter, because the handle of a string, number or boolean is
   * the node itself: `count$.isHydrated` reads it here.)
   */
  get isHydrated(): ReadonlyPod<boolean> | undefined {
    return hydrationFlags.get(this) as ReadonlyPod<boolean> | undefined;
  }

  // --------------------------------------------------------------------------
  // Reading
  // --------------------------------------------------------------------------

  /** Reads the value AND subscribes the active satellite / computed pod (if one is running). */
  get(entryKey?: unknown): T {
    if (entryKey !== undefined) {
      // `map$.get(key)` before `enableMapsAndSets()`: the whole `Map` would be handed out
      // as the entry's pod, and `.set(value)` on it would change the pod's `Map` unseen
      rejectWithoutCollections(this.currentValue);
    }
    trackRead(this);
    return handOut(
      earlierState === undefined ? this.currentValue : (earlierState.readValueThen(this) as T),
    );
  }

  /** Reads the value WITHOUT subscribing anything. */
  peek(): T {
    return handOut(
      earlierState === undefined ? this.currentValue : (earlierState.readValueThen(this) as T),
    );
  }

  /** Plain pods are always up to date; computed pods override this. */
  refresh(): void {}

  addSubscriber(subscriber: ReactiveSubscriber): void {
    const subscribers = this.subscribers;
    if (subscribers === undefined) {
      this.subscribers = subscriber;
    } else if (subscribers instanceof Set) {
      subscribers.add(subscriber);
    } else if (subscribers !== subscriber) {
      this.subscribers = new Set([subscribers, subscriber]);
    }
  }

  removeSubscriber(subscriber: ReactiveSubscriber): void {
    const subscribers = this.subscribers;
    if (subscribers === subscriber) {
      this.subscribers = undefined;
    } else if (
      subscribers instanceof Set &&
      subscribers.delete(subscriber) &&
      subscribers.size === 0
    ) {
      // Release the empty Set: a long list would otherwise leave thousands behind
      this.subscribers = undefined;
    }
  }

  onChange(listener: ChangeListener<T>, options?: IdentifyOptions): ListenerControls {
    const identify = options?.identify;
    // `NO_KEY` before the first run, which gives the value to compare the next change with
    let previousValue: unknown = NO_KEY;
    // A listener is a tiny satellite: it subscribes by reading this node, and is
    // therefore batched and deduplicated exactly like every other subscriber. It reads
    // this node alone, on every run, so its runs make no map (`Satellite.readsAlike`).
    const instance = new Satellite(
      () => {
        const value = this.get();
        const valueBeforeChange = previousValue;
        previousValue = value;
        if (valueBeforeChange === NO_KEY) {
          // The value to compare the next change with: not a change to tell of
          return;
        }
        if (identify !== undefined) {
          emitInstrumentationEvent('onChange', identify, this, value);
        }
        runUntracked(() => listener(value, valueBeforeChange as T));
      },
      undefined,
      true,
    );
    runFirstTime(instance);
    return [
      () => {
        // Started again, it begins from the value of that moment. Until then it holds
        // on to nothing: a stopped listener must not keep a replaced value alive.
        previousValue = NO_KEY;
        instance.disconnectSubscriber();
      },
      () => connectAgain(instance),
    ];
  }

  snapshot(): T {
    return cloneDeep(this.peek());
  }

  readonly(): ReadonlyPod<T> {
    return getReadonlyHandle(this) as ReadonlyPod<T>;
  }

  // --------------------------------------------------------------------------
  // Writing
  // --------------------------------------------------------------------------

  /** Updates the value and notifies readers if the comparator accepts the change. */
  set(nextValueOrUpdater: T | ((previousValue: T) => T), writeOrigin?: Origin): void {
    if (writeOrigin !== undefined) {
      // `map$.set(key, value)` before `enableMapsAndSets()`: the value would be taken for
      // an origin, and the key would replace the whole `Map`
      rejectWithoutCollections(this.currentValue, writeOrigin);
    }
    const previousValue = this.currentValue;
    const nextValue =
      typeof nextValueOrUpdater === 'function'
        ? (nextValueOrUpdater as (previousValue: T) => T)(handOut(previousValue))
        : nextValueOrUpdater;

    if (acceptsUpdate(this, nextValue, previousValue)) {
      this.replaceValue(nextValue, writeOrigin);
    }
  }

  restore(snapshot: T, writeOrigin?: Origin): void {
    this.hydrate(snapshot, writeOrigin);
  }

  reset(writeOrigin?: Origin): void {
    this.resetBy = writeOrigin || readActiveOrigin() || true;
    const parent = this.parent;
    const parentValue = parent?.currentValue;
    if (parent !== undefined && !isTraversable(parentValue)) {
      // A pod is reset in the place it has now, and one whose parent holds no object
      // (`null`, a list not loaded yet, a `Date`) has none: a place built for it
      // would be an object where a list belongs, or half an object. (An entry of a
      // `Map` has one, once `enableMapsAndSets()` was called)
      collectionHooks.resetEntry?.(this as never, writeOrigin);
      announceReset(this);
      return;
    }
    if (
      parent !== undefined &&
      !Array.isArray(parentValue) &&
      hasOwnKey(parentValue, this.keyInParent) &&
      !hasOwnKey(readInitialValue(parent), this.keyInParent)
    ) {
      // The pod was created without this key, so it goes back to having none: a
      // key left behind with `undefined` in it is still a key (`in`, `Object.keys`)
      const fieldsWithoutKey = copyFields(parentValue as Record<string, unknown>);
      delete fieldsWithoutKey[this.keyInParent];
      parent.hydrate(fieldsWithoutKey, writeOrigin);
      announceReset(this);
      return;
    }
    this.hydrate(readInitialValue(this) as T, writeOrigin);
    announceReset(this);
  }

  /** Shared by restore / reset: skips the comparator but ignores an identical value. */
  hydrate(value: T, writeOrigin?: Origin): void {
    if (!Object.is(value, this.currentValue)) {
      this.replaceValue(value, writeOrigin);
    }
  }

  /** Any number of items; an `origin(...)` after the last one is not an item. */
  push(...items: unknown[]): number {
    const writeOrigin = takeOrigin(items);
    const listValue = this.currentValue;
    // A list the engine made and nobody has been handed since (see `copyEpoch`) takes
    // the items where it is, unless a write of this launch gave a list a named field
    // (see `claimCopy`). Otherwise they go into a copy, made with `concat`, not a
    // spread: an empty slot of the list stays one. (An append moves no item: a position
    // asked for before the list reached it joins the list's nodes, and takes its item.)
    const nextItems =
      this.copiedIn === copyEpoch && unseenCopies !== LIST_WITH_FIELD && Array.isArray(listValue)
        ? (listValue.push(...items), adoptItemNodes(this, listValue.length), listValue)
        : readItems(this).concat(items);
    // (Nothing to add: the list is left as it is, and no reader is woken)
    if (items.length > 0) {
      // From here on any value handed out moves `copyEpoch` on (`claimCopy`). If it has
      // not moved when the write is through (and its reactions, for a push that is a
      // launch of its own), nobody has been handed this list, and the pod keeps it as a
      // copy of its own, which the next write changes in place
      const epoch = claimCopy();
      this.replaceValue(nextItems as T, writeOrigin);
      if (copyEpoch === epoch && this.currentValue === nextItems) {
        this.copiedIn = epoch;
      }
    }
    return nextItems.length;
  }

  remove(shouldRemove: (item: unknown, index: number) => boolean, writeOrigin?: Origin): unknown[] {
    const items = handOut(readItems(this));
    const removedItems: unknown[] = [];
    const keptItems: unknown[] = [];
    // An empty slot is no item: `forEach` passes over it, and it stays an empty slot,
    // moved down with the items after it
    items.forEach((item, index) => {
      if (shouldRemove(item, index)) {
        removedItems.push(item);
      } else {
        keptItems[index - removedItems.length] = item;
      }
    });
    keptItems.length = items.length - removedItems.length;
    if (removedItems.length > 0) {
      this.replaceValue(keptItems as T, writeOrigin);
    }
    return removedItems;
  }

  /** Stores `nextValue` unconditionally and keeps descendants and ancestors consistent. */
  replaceValue(nextValue: T, writeOrigin?: Origin): void {
    const parent = this.parent;
    const parentValue = parent?.currentValue;
    if (this.keyInParent === 'length' && Array.isArray(parentValue)) {
      // The length of a list is the list, cut off or made longer: written as one, so
      // that the pods of the items that are cut off learn of it. (A list that was
      // `null` at the start had no length to go back to, and is left as it is.)
      if (typeof nextValue === 'number') {
        const resizedItems = parentValue.slice();
        resizedItems.length = nextValue;
        (parent as PodNode<unknown>).replaceValue(resizedItems, writeOrigin);
      }
      return;
    }
    // Every write is its own small launch: all nodes are updated first, and only
    // then do satellites run. This is what makes diamond dependencies glitch-free.
    const outerOrigin = beginLaunch(writeOrigin);
    try {
      // Ancestors first: one of them may refuse the write (an atomic value has no
      // keys to replace), and that must happen before this node stores anything
      if (parent !== undefined) {
        writeChildUpward(parent, this.keyInParent, nextValue, true);
        applyValue(this, nextValue);
      } else {
        const valueBefore = this.currentValue;
        applyValue(this, nextValue);
        registerAndReportRoot(this, valueBefore);
      }
    } finally {
      endLaunch(outerOrigin);
    }
  }

  // --------------------------------------------------------------------------
  // Tree plumbing
  // --------------------------------------------------------------------------

  /** Returns the cached child node for `key`, creating it on first access. */
  getChild(key: string | number): PodNode<unknown> {
    if (earlierState !== undefined) {
      const earlierChild = earlierState.findItemNodeThen(this, key);
      if (earlierChild !== undefined) {
        return earlierChild;
      }
    }
    const value = this.currentValue;
    // A position in the list this node holds (or held), or -1 for a name
    const index = this.itemNodes !== undefined || Array.isArray(value) ? toItemIndex(key) : -1;
    const itemNode = index < 0 ? undefined : this.itemNodes?.[index];
    if (itemNode !== undefined) {
      return itemNode;
    }
    const name = String(key);
    // (A position asked for before the list reached it has its node among the names)
    let childNode = this.namedChildren?.get(name);
    if (childNode !== undefined) {
      return childNode;
    }
    if (Array.isArray(value) && index >= 0 && index < value.length) {
      childNode = new PodNode(value[index], this, index, undefined);
      (this.itemNodes ??= [])[index] = childNode;
    } else {
      childNode = new PodNode(readChildValue(value, name), this, name, undefined);
      (this.namedChildren ??= new Map()).set(name, childNode);
    }
    return childNode;
  }
}

// ----------------------------------------------------------------------------
// Tree plumbing. These are plain functions rather than methods so that minifiers
// can shorten their names (method names survive minification, function names do not).
// ----------------------------------------------------------------------------

/**
 * Called by a read or a write that was given an argument only the pod of a `Map` or a
 * `Set` takes (`get(key)`, `set(key, value)`), which comes here only before
 * `enableMapsAndSets()` was called: says so, where the call would have answered wrongly
 * without a word. Any other pod ignores such an argument, as it always did. (Asked
 * after the argument, so that a read or a write without one pays a comparison and no
 * call.) `<Satellite.Each>` calls it too, for what it is given that is no list: a `Map`
 * shown there before the switch would show nothing, without a word (`hasNoRowsYet`).
 */
export function rejectWithoutCollections(value: unknown, writeOrigin?: unknown): void {
  if (!(writeOrigin instanceof Origin) && (value instanceof Map || value instanceof Set)) {
    throw new TypeError('Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod');
  }
}

/** Applies the pod's comparator (`shouldUpdate`), or the default "changed by `Object.is`". */
export function acceptsUpdate<T>(node: PodNode<T>, nextValue: T, previousValue: T): boolean {
  const options = node.podOptions;
  if (options === undefined || options.shouldUpdate === undefined) {
    return !Object.is(nextValue, previousValue);
  }
  return options.shouldUpdate(nextValue, handOut(previousValue));
}

export function notifySubscribers(node: PodNode<unknown>): void {
  const subscribers = node.subscribers;
  if (subscribers === undefined) {
    return;
  }
  if (!(subscribers instanceof Set)) {
    subscribers.onDependencyChanged(node);
    return;
  }
  // Subscribers only mark themselves stale or queue themselves here; none of
  // them runs user code, so iterating the live Set without copying it is safe.
  for (const subscriber of subscribers) {
    subscriber.onDependencyChanged(node);
  }
}

function readItems(node: PodNode<unknown>): unknown[] {
  const value = node.currentValue;
  return Array.isArray(value) ? value : [];
}

/** Downward pass: store the value on the node, then refresh every existing child that differs. */
function applyValue(node: PodNode<unknown>, nextValue: unknown): void {
  const previousValue = node.currentValue;
  node.currentValue = nextValue;
  // Not a copy of the engine's own: the value came from outside, or from the parent
  node.copiedIn = 0;
  node.version += 1;
  node.shallowVersion += 1;
  notifySubscribers(node);
  if (Array.isArray(previousValue)) {
    // A list replaced by something that is no list (`null`, while the next page loads)
    // has lost every item, as one replaced by `[]` has: the pods of its items are let
    // go of, so that a pod kept from before can never write into the list that comes next
    const nextItems = Array.isArray(nextValue) ? nextValue : NO_ITEMS;
    if (previousValue.length !== nextItems.length) {
      moveNodesWithItems(node, previousValue, nextItems);
    }
  }
  if (node.namedChildren !== undefined) {
    for (const childNode of node.namedChildren.values()) {
      applyValueFromParent(childNode, nextValue);
    }
  }
  const itemNodes = node.itemNodes;
  if (itemNodes !== undefined) {
    for (let index = 0; index < itemNodes.length; index += 1) {
      const itemNode = itemNodes[index];
      if (itemNode !== undefined) {
        applyValueFromParent(itemNode, nextValue);
      }
    }
  }
}

/** Gives a child node its value out of its parent's new value, if that is another one. */
export function applyValueFromParent(childNode: PodNode<unknown>, parentValue: unknown): void {
  const nextChildValue = readChildValue(parentValue, childNode.keyInParent);
  if (!Object.is(childNode.currentValue, nextChildValue)) {
    applyValue(childNode, nextChildValue);
  }
}

/**
 * Upward pass: rebuild a node's value around a changed child, up to the root.
 *
 * Every copy is built before any of them is stored (the recursion goes up first and
 * stores on the way back down), so a refusal anywhere on the path leaves all nodes
 * as they were.
 */
export function applyChildValue(
  node: PodNode<unknown>,
  childKey: string | number,
  childValue: unknown,
  isDirectChild: boolean,
): void {
  const valueBefore = node.currentValue;
  let nextValue = valueBefore;
  // What the node carries once the write is through. Asked for before the ancestors
  // are visited: one of them may report its value to DevTools, and this node's value
  // is part of that value
  let copiedIn = copyEpoch;
  if (node.copiedIn === copiedIn) {
    // A copy an earlier write made, and nobody has been handed since: it takes the
    // change as it is. (No ancestor can refuse now: one of them holding an atomic
    // value would have emptied this node when it received that value.)
    if (childKey === '__proto__') {
      defineProtoField(nextValue as object, childValue);
    } else {
      (nextValue as Record<string, unknown>)[childKey] = childValue;
    }
  } else {
    nextValue = copyWithChild(nextValue, childKey, childValue);
    copiedIn = claimCopy();
  }
  if (Array.isArray(nextValue) && typeof childKey === 'string') {
    // A field with a name (`note`, not a position) on a list: such a list is copied
    // where it was before copies outlived their launch (`claimCopy`)
    claimCopy(true);
  }
  if (node.parent !== undefined) {
    writeChildUpward(node.parent, node.keyInParent, nextValue, false);
  }
  node.currentValue = nextValue;
  node.copiedIn = copiedIn;
  node.version += 1;
  if (isDirectChild) {
    node.shallowVersion += 1;
  }
  notifySubscribers(node);

  // Writing an index can grow an array, so keep an existing `length` child pod in sync
  const lengthNode = Array.isArray(nextValue) ? node.namedChildren?.get('length') : undefined;
  if (lengthNode !== undefined && lengthNode.currentValue !== (nextValue as unknown[]).length) {
    applyValue(lengthNode, (nextValue as unknown[]).length);
  }

  if (node.parent === undefined) {
    registerAndReportRoot(node, valueBefore);
  }
}

/**
 * The upward pass as every write calls it: `applyChildValue`, until `enableMapsAndSets()`
 * puts in front of it one that writes an entry into a `Map` or a `Set` it owns
 * (`collections/collectionWrites.ts`). A binding and not a test, so that a write in an app that
 * never calls it is what it was: no comparison and no call more.
 */
let writeChildUpward = applyChildValue;

export function setChildWriter(writer: typeof applyChildValue): void {
  writeChildUpward = writer;
}

/**
 * Called for a node without a parent that a write stored a value on: only a root
 * pod has options, and only a root pod registers.
 */
export function registerAndReportRoot(node: PodNode<unknown>, valueBefore: unknown): void {
  // A record of the state is kept: notes what the root held until now (`stateRecord.ts`).
  // (`?.` asks before the call: only the React bindings keep a record)
  stateRecord?.deref()?.noteRootValue(node, valueBefore);
  const options = node.podOptions;
  // Only a real root has the empty key: a detached list item has no parent either,
  // but keeps its index and never registers
  if (
    node.keyInParent === '' &&
    node.modifiedReference === undefined &&
    options?.restorable !== false
  ) {
    trackModifiedPod(node);
  }
  if (options?.identify !== undefined) {
    emitInstrumentationEvent('pod', options.identify, undefined, node.currentValue);
  }
}

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

/** `true` while `hydrateByPosition` writes: a list's rows are then the rows at their positions. */
let isHydratingByPosition = false;

/**
 * Gives `node` a value that was stored earlier, with every list in it taken by position:
 * the pod of a row stays the pod of the row at that position, whatever the length of the
 * stored list. A list's pods normally follow their item objects, and what comes out of
 * storage is made of new objects only: followed that way, every pod a component holds
 * for a row would be let go of whenever the stored list is longer or shorter. (One
 * launch, closed after the rule is back to normal: no listener writes under it.)
 */
export function hydrateByPosition<T>(node: PodNode<T>, value: T): void {
  const outerOrigin = beginLaunch(undefined);
  isHydratingByPosition = true;
  try {
    node.hydrate(value);
  } finally {
    isHydratingByPosition = false;
    endLaunch(outerOrigin);
  }
}

const NO_ITEMS: unknown[] = [];

/** Lists known to hold nothing twice. A list made by removing from one of them is one too. */
const listsWithoutRepeats = new WeakSet<object>();

/**
 * Tells the persisted root of `node` that a reset has reached it, once the reset is in
 * place, whether or not it changed anything. (A walk up: a reset can afford it.)
 */
export function announceReset(node: PodNode<unknown>): void {
  let root = node;
  while (root.parent !== undefined) {
    root = root.parent;
  }
  storesAfterReset.get(root)?.();
}

/** The node of an item that left its list reads `undefined` from then on, and can never write into the list again. */
export function detachNode(node: PodNode<unknown>): void {
  // A record of the state is kept: notes which list the node was in (`stateRecord.ts`)
  stateRecord?.deref()?.parentsBefore.set(node, node.parent);
  node.parent = undefined;
  applyValue(node, undefined);
}

/**
 * The common resize, done without the lookup table below: one run of items was
 * removed after the first `start`, and every later item is still there, in order.
 * The nodes of the removed items are detached and each later node moves down with
 * its item, keeping its handle and its subscribers.
 *
 * Returns `false`, having changed nothing, when the general path is needed: the
 * list grew, something from `start` on is not an object (only objects are
 * followed), or the list holds something twice (then the first node follows the
 * item and the other is detached, which only the general path works out; finding
 * that out costs a pass, so the answer is remembered for the list).
 */
function shiftAfterRemoval(
  itemNodes: Array<PodNode<unknown> | undefined>,
  previousItems: unknown[],
  nextItems: unknown[],
  start: number,
): boolean {
  const removedCount = previousItems.length - nextItems.length;
  const survivorsStart = start + removedCount;
  if (removedCount < 0 || nextItems.length === 0) {
    return false;
  }
  for (let index = start; index < previousItems.length; index += 1) {
    const item = previousItems[index];
    if (!isObject(item) || (index >= survivorsStart && item !== nextItems[index - removedCount])) {
      return false;
    }
  }
  if (
    !listsWithoutRepeats.has(previousItems) &&
    new Set(previousItems).size !== previousItems.length
  ) {
    return false;
  }
  listsWithoutRepeats.add(nextItems);

  const removedNodes = itemNodes.splice(start, removedCount);
  for (let index = start; index < itemNodes.length; index += 1) {
    const itemNode = itemNodes[index];
    if (itemNode !== undefined) {
      itemNode.keyInParent = index;
    }
  }
  // (`forEach` passes over the positions that had no node)
  (removedNodes as Array<PodNode<unknown>>).forEach(detachNode);
  return true;
}

/**
 * Called when a list grows or shrinks (an item was removed or inserted): gives each
 * item's node the position its item object now has. Rows rendered for the surviving
 * items therefore keep the very same pod, and nothing about them changes: removing
 * one row of a thousand notifies nobody but that row.
 *
 * The node of an object that left the list is detached. Nodes not tied to an object
 * (primitive items, empty slots) stay at their position.
 *
 * (A same-length replacement — a swap, a sort, a whole new page of items — never
 * comes here: nodes stay at their positions and the affected positions update in place.)
 */
function moveNodesWithItems(
  listNode: PodNode<unknown>,
  previousItems: unknown[],
  nextItems: unknown[],
): void {
  // (Up to the longer of the two lists: an item that moves up may land on a position
  // that was asked for before the list reached it)
  adoptItemNodes(listNode, Math.max(previousItems.length, nextItems.length));
  const itemNodes = listNode.itemNodes;
  if (itemNodes === undefined) {
    return;
  }
  if (isHydratingByPosition) {
    // No pod moves: only those past the end of the list have no row any more
    const nodesPastEnd = itemNodes.splice(nextItems.length);
    listNode.itemNodes = itemNodes.slice();
    (nodesPastEnd as Array<PodNode<unknown>>).forEach(detachNode);
    return;
  }
  // An append leaves every existing item at its index: nothing to move
  let unchangedCount = 0;
  while (
    unchangedCount < previousItems.length &&
    previousItems[unchangedCount] === nextItems[unchangedCount]
  ) {
    unchangedCount += 1;
  }
  if (unchangedCount === previousItems.length) {
    return;
  }
  // A record of the state is kept: notes where the nodes were (`stateRecord.ts`)
  stateRecord?.deref()?.noteItemNodes(listNode, itemNodes);
  if (shiftAfterRemoval(itemNodes, previousItems, nextItems, unchangedCount)) {
    // Another array whenever a node has moved: a list of rows that still sees the
    // array it rendered from knows that each of its rows is where it was
    listNode.itemNodes = itemNodes.slice();
    return;
  }

  const nodeByItem = new Map<object, PodNode<unknown>>();
  // A cleared list has no item left to follow, so there is nothing to look up
  if (nextItems.length > 0) {
    for (const itemNode of itemNodes) {
      const item = itemNode?.currentValue;
      // The first node wins when a list holds the same object more than once
      if (isObject(item) && !nodeByItem.has(item)) {
        nodeByItem.set(item, itemNode as PodNode<unknown>);
      }
    }
  }

  const nextNodes: Array<PodNode<unknown> | undefined> = [];
  for (let index = 0; index < nextItems.length; index += 1) {
    const item = nextItems[index];
    const movedNode = isObject(item) ? nodeByItem.get(item) : undefined;
    if (movedNode !== undefined) {
      nodeByItem.delete(item as object);
      movedNode.keyInParent = index;
      nextNodes[index] = movedNode;
    }
  }

  for (const itemNode of itemNodes) {
    if (itemNode === undefined) {
      continue;
    }
    const position = itemNode.keyInParent as number;
    if (nextNodes[position] === itemNode) {
      continue;
    }
    if (isObject(itemNode.currentValue) || nextNodes[position] !== undefined) {
      // Its item left the list, or another item's node now owns its position
      detachNode(itemNode);
    } else {
      nextNodes[position] = itemNode;
    }
  }
  listNode.itemNodes = nextNodes;
}

/**
 * A position asked for before the list reached it (`list$[0]` of a list not loaded
 * yet) has its node among the named children. Before the nodes of a list move, those
 * inside the list join the others, so that no position ever has two nodes.
 */
function adoptItemNodes(listNode: PodNode<unknown>, length: number): void {
  const children = listNode.namedChildren;
  if (children === undefined) {
    return;
  }
  for (const [name, childNode] of children) {
    const index = toItemIndex(name);
    if (index >= 0 && index < length) {
      children.delete(name);
      childNode.keyInParent = index;
      (listNode.itemNodes ??= [])[index] = childNode;
    }
  }
}
