import { emitInstrumentationEvent, labelFromHook } from '../instrumentation';
import { ComputedPodNode } from '../computed';
import { applyValueFromParent, detachNode, PodNode } from '../node';
import { getReadonlyHandle } from '../proxy';
import {
  holdSubscribers,
  setPreviewCacheNoter,
  type QueuedSubscriber,
  type ReadRecorder,
  type TrackableSource,
} from '../tracking';
import type { Comparator, ReadonlyPod, SyncedPodOptions } from '../types';
import type { ComputedListCopy } from './computedList';
import type { RowList } from './rowList';
import type { SelectionFailure, SelectorStore } from './selectorStore';
import {
  offScreenLabel,
  releaseHeld,
  useCommitEffect,
  useCreatedOnce,
  writeCommittedRefs,
} from './syncExternalStore';

/**
 * What one `useSyncedPod()` call keeps for the lifetime of its component instance:
 * the pod, what a render does with the value it is given (it returns how many times
 * a render updated the pod, which tells the commit effect when there is work), what
 * runs in the commit that follows such a render, and an effect that does nothing on
 * mount and settles the pod on unmount.
 */
type SyncedPod<T> = [
  pod$: ReadonlyPod<T>,
  render: (value: T, shouldUpdate: Comparator<T> | undefined) => number,
  commit: () => void,
  settleOnUnmount: () => () => void,
];

/** What is noted of one pod of the tree: where it was, and the version it had. */
interface PodAtCommit {
  readonly parent: PodNode<unknown> | undefined;
  readonly key: string | number;
  readonly version: number;
}

type PodsAtCommit = Map<TrackableSource, PodAtCommit>;
/** What every cache worked out from a waiting write held before: its value, and what else it noted. */
type CachesBefore = Map<object, unknown[]>;

/** Effect dependencies that never change: the effect's cleanup runs on unmount only. */
const ONLY_ON_UNMOUNT: ReadonlyArray<unknown> = [];

/**
 * Every write a render made to a synced pod that React has neither committed nor
 * taken back: what every cache worked out from it held before, with every pod of
 * that synced pod's tree as it was when React last committed.
 */
const waitingWrites = /* @__PURE__ */ new Map<CachesBefore, PodsAtCommit>();

function createSyncedPod<T>(value: T, identify: string | undefined): SyncedPod<T> {
  // Built directly rather than through `pod()`, so a function is stored as a value
  // instead of becoming a computed pod. Like every component-scoped pod it stays
  // out of a bare `restorePods()`: a reset would make it disagree with React. In a
  // browser it reports to DevTools from `commit` below, and nowhere else: a value
  // written by a render that React never commits was never the pod's value as far
  // as anyone watching is concerned.
  const label = offScreenLabel(labelFromHook('useSyncedPod', identify));
  const node = new PodNode<T>(value, undefined, '', { identify: label, restorable: false });
  /** Subscribers woken by updates made during render, waiting for the commit. */
  const heldSubscribers = new Set<QueuedSubscriber>();
  /** What the pod held when React last committed a render of this component. */
  let committedValue = value;
  /** What the latest render stands for: the value it was given, or the one it kept. */
  let renderedValue = value;
  /**
   * Every pod of the tree as it was when React last committed, noted before the
   * first write a later render makes, and what the caches worked out from that write
   * held before it (see `takeBack`).
   */
  let podsAtCommit: PodsAtCommit = new Map();
  let cachesBefore: CachesBefore | undefined;
  let updateCount = 0;

  const stopNotingCaches = (): void => {
    if (cachesBefore !== undefined) {
      waitingWrites.delete(cachesBefore);
      cachesBefore = undefined;
    }
    if (waitingWrites.size === 0) {
      setPreviewCacheNoter(undefined);
    }
  };

  /**
   * Puts the pod back to the value React last committed, when a render that was
   * never committed wrote it last. Whoever that write woke is still held back, and
   * has nothing to react to: the pod holds, in every part, what it held when they
   * last looked. They are told so (the version each saw then is exchanged for the
   * version of now), so that releasing them runs none of them. One that read the pod
   * in between saw the uncommitted value, and runs.
   */
  const takeBack = (): void => {
    const caches = cachesBefore;
    stopNotingCaches();
    if (Object.is(node.currentValue, committedValue)) {
      return;
    }
    putTreeBack(node as PodNode<unknown>, committedValue, podsAtCommit, heldSubscribers);
    const heldSets = [heldSubscribers];
    // (No write is waiting when the pod changed for another reason: a reset through
    // `restorePods({ only })`. That woke its readers as any write does, and they are
    // told of the committed value at the commit, as of a change)
    if (caches !== undefined) {
      restoreCaches(caches, podsAtCommit, heldSets);
    }
    for (const heldSet of heldSets) {
      for (const subscriber of heldSet) {
        // (Everything that is held back records what it read; a list of rows records nothing)
        const dependencies = (subscriber as Partial<ReadRecorder>).dependencies;
        dependencies?.forEach((versionSeen, source) => {
          if (podsAtCommit.get(source)?.version === versionSeen) {
            dependencies.set(source, source.version);
          }
        });
      }
    }
  };

  return [
    getReadonlyHandle(node as PodNode<unknown>) as ReadonlyPod<T>,
    (nextValue, shouldUpdate) => {
      // Compared with what React last committed, not with what the pod holds: a
      // render that was never committed (a transition that was replaced, a component
      // that suspended) may have written the pod since, and what it wrote is not what
      // this render follows. The comparator is applied here, with the function of
      // this render.
      const isAccepted =
        !Object.is(nextValue, committedValue) &&
        (shouldUpdate === undefined || shouldUpdate(nextValue, committedValue));
      renderedValue = isAccepted ? nextValue : committedValue;
      if (!Object.is(renderedValue, node.currentValue)) {
        // What a render that was never committed wrote goes first: this render's
        // value is laid over what is on screen, as if that render had never run.
        // (Nothing to take back when the pod holds what React committed, which is
        // nearly always.)
        takeBack();
        if (isAccepted) {
          // Noted, for the case that this write is the one that is taken back. From
          // the write until it is committed or taken back, every cache worked out
          // from it notes what it held before (`noteCache`).
          podsAtCommit = collectPods(node as PodNode<unknown>, new Map());
          cachesBefore = new Map();
          waitingWrites.set(cachesBefore, podsAtCommit);
          setPreviewCacheNoter(noteCache);
          // `hydrate` stores the value as given (a function is not called as an updater)
          holdSubscribers(heldSubscribers, () => node.hydrate(renderedValue));
        }
        updateCount += 1;
      }
      return updateCount;
    },
    () => {
      // React runs this inside the commit, before it renders anything again: the
      // latest render is the one on screen. (The pod holds what that render wrote,
      // unless the component was hidden in between, which put the committed value
      // back.)
      holdSubscribers(heldSubscribers, () => node.hydrate(renderedValue));
      const hasNewValue = !Object.is(committedValue, renderedValue);
      committedValue = renderedValue;
      podsAtCommit.clear();
      stopNotingCaches();
      if (hasNewValue && label?.isOffScreen === true) {
        label.isOffScreen = false;
        emitInstrumentationEvent('pod', label, undefined, node.peek());
        label.isOffScreen = true;
      }
      // (On React 16.8 and 17: whoever is released calls the functions of this commit)
      writeCommittedRefs();
      releaseHeld(heldSubscribers);
    },
    () => () => {
      // The component is unmounted, or hidden (React 19's `<Activity>`). A render
      // that was never committed may have written the pod last: what it wrote goes
      // with it, and whoever it woke has nothing to react to.
      takeBack();
      releaseHeld(heldSubscribers);
    },
  ];
}

/** Notes `node` and every pod below it, each before the pods below it. */
function collectPods(node: PodNode<unknown>, pods: PodsAtCommit): PodsAtCommit {
  pods.set(node, { parent: node.parent, key: node.keyInParent, version: node.version });
  node.namedChildren?.forEach((childNode) => collectPods(childNode, pods));
  node.itemNodes?.forEach((itemNode) => itemNode && collectPods(itemNode, pods));
  return pods;
}

/**
 * Gives `node` `value` again, and every pod noted in `places` its place (in the order
 * they were noted: a pod is back in its place before the pods below it), waking
 * nobody yet: whoever that wakes joins `heldSubscribers`.
 */
function putTreeBack(
  node: PodNode<unknown>,
  value: unknown,
  places: PodsAtCommit,
  heldSubscribers: Set<QueuedSubscriber>,
): void {
  holdSubscribers(heldSubscribers, () => {
    node.hydrate(value);
    places.forEach((place, podNode) => putPodBack(podNode as PodNode<unknown>, place));
  });
}

/**
 * Puts `node` back where it was when React last committed, if it has no place any
 * more. A write that removes a row detaches the pod of that row for good; a render
 * that was never committed must leave nothing of that behind: the pod a component
 * holds for a row is the pod of that row again, with whoever listens to it. (The pod
 * of a row that only moved has followed its row back already, as the committed value
 * was put back.)
 */
function putPodBack(node: PodNode<unknown>, place: PodAtCommit): void {
  const { parent, key } = place;
  if (parent === undefined || node.parent !== undefined) {
    return;
  }
  const isItem = typeof key === 'number';
  // The node `parent` has at `key`: among the items of its list, or among its names
  const occupant = isItem ? parent.itemNodes?.[key] : parent.namedChildren?.get(key);
  if (occupant !== undefined) {
    // A pod made for this position since then: the position was never its own
    detachNode(occupant);
  }
  node.parent = parent;
  node.keyInParent = key;
  if (isItem) {
    // Another array, as after every move: a list of rows that still sees the one it
    // rendered from knows by that that its rows are where they were
    const itemNodes = (parent.itemNodes as Array<PodNode<unknown> | undefined>).slice();
    itemNodes[key] = node;
    parent.itemNodes = itemNodes;
  } else {
    // (A position that was asked for before the list reached it, kept among the names)
    (parent.namedChildren as Map<string, PodNode<unknown>>).set(key, node);
  }
  applyValueFromParent(node, parent.currentValue);
  // A list on screen lets go of a row's pod as the row leaves, and is attached to the
  // pod of every row it shows: it is given the pod back with its row
  const listeners = parent.subscribers;
  for (const listener of listeners instanceof Set ? listeners : [listeners]) {
    // (Told by a field only a list of rows has, not by its class: a page that mirrors
    // a value and shows no list should not carry the code of lists for this question)
    if ((listener as Partial<RowList> | undefined)?.rowsToRender !== undefined) {
      node.addSubscriber(listener as RowList);
    }
  }
}

/**
 * A cache took another value, having held `valueBefore`. It is noted for each synced
 * pod whose waiting write it was worked out from: what it read just now (its
 * dependencies, or the computed list a copy is made of) is a pod of that pod's tree,
 * or a cache already noted for it. A cache that changed for any other reason is no
 * concern of that pod, and keeps what it has when that pod is taken back.
 */
function noteCache(cache: object, valueBefore: unknown, stateBefore: unknown): void {
  const listNode = (cache as Partial<ComputedListCopy>).computedListNode;
  waitingWrites.forEach((podsAtCommit, cachesBefore) => {
    if (cachesBefore.has(cache)) {
      return;
    }
    const sources =
      listNode === undefined ? (cache as ReadRecorder).dependencies.keys() : [listNode];
    for (const source of sources) {
      if (podsAtCommit.has(source) || cachesBefore.has(source)) {
        // (A copy of a computed list has pods of its own: their places are noted, as
        // for the synced pod's own tree)
        const before =
          listNode === undefined ? stateBefore : collectPods(cache as PodNode<unknown>, new Map());
        cachesBefore.set(cache, [valueBefore, before]);
        return;
      }
    }
  });
}

/**
 * Gives every cache worked out from the write that is taken back what it held
 * before, as if the value had never been in: a computed pod's comparator is asked
 * about what it held then, and a store's equality function keeps the selection on
 * screen. Each is worked out again at its next read. A computed pod moves its
 * version on, so whoever read it in between reads it again; whoever last read it
 * before is told nothing changed, as for the pods of the tree (`podsAtCommit`). The
 * copy of a computed list takes back what it held, and its pods their places, as
 * the tree does; whoever that wakes is held with the copy's own readers.
 */
function restoreCaches(
  cachesBefore: CachesBefore,
  podsAtCommit: PodsAtCommit,
  heldSets: Array<Set<QueuedSubscriber>>,
): void {
  cachesBefore.forEach(([valueBefore, stateBefore], cache) => {
    const heldCopyReaders = (cache as Partial<ComputedListCopy>).heldCopyReaders;
    if (heldCopyReaders !== undefined) {
      const places = stateBefore as PodsAtCommit;
      putTreeBack(cache as ComputedListCopy, valueBefore, places, heldCopyReaders);
      places.forEach((place, podNode) => podsAtCommit.set(podNode, place));
      heldSets.push(heldCopyReaders);
      return;
    }
    const recorder = cache as ComputedPodNode<unknown> | SelectorStore<unknown>;
    recorder.isStale = true;
    if (stateBefore === 0) {
      // A computed pod worked out for the first time with the value that is taken
      // back: its next value is taken as a first one is, whatever the comparator says
      (cache as ComputedPodNode<unknown>).hasFailed = true;
      return;
    }
    recorder.currentValue = valueBefore;
    // (No version a source can have: worked out again at the next read)
    recorder.dependencies.forEach((_, source, dependencies) => dependencies.set(source, -1));
    if (!(cache instanceof ComputedPodNode)) {
      // A store: what it noted is whether it had failed
      (cache as SelectorStore<unknown>).selectionFailure = stateBefore as
        SelectionFailure | undefined;
      return;
    }
    podsAtCommit.set(cache, { parent: undefined, key: '', version: stateBefore as number });
    cache.version += 1;
  });
}

/**
 * Mirrors a value owned by React (a prop, `useState`, another library's hook such
 * as a feature-flag hook) into a read-only pod, with no delay:
 *
 *     const decision = useFlag('some-key');
 *     const decision$ = useSyncedPod(decision);
 *
 * The pod is updated during this very render, so anything rendered from here on —
 * this component, its children, a `<Satellite>` — already reads the new value, in
 * the same render pass as `decision` itself. Syncing in an effect instead would
 * show the previous value first and correct it one render later.
 *
 * What may not happen during render is telling other components to re-render (or
 * running satellites and `onChange` listeners). Those reactions are held back and
 * released in the commit that follows, before the browser paints: a component
 * rendered earlier, or one that skipped this pass, updates in the same frame.
 *
 * The second argument is a comparator, or `{ shouldUpdate, identify }` (both may
 * be given). The pod is read-only because React owns the value.
 */
export function useSyncedPod<T>(
  value: T,
  shouldUpdateOrOptions?: Comparator<T> | SyncedPodOptions<T>,
): ReadonlyPod<T> {
  // (Not for the React Compiler: what `render` does depends on what the pod holds,
  // which the compiler cannot see, so it must be called in every render)
  'use no memo';
  const hasComparatorOnly = typeof shouldUpdateOrOptions === 'function';
  const options = hasComparatorOnly ? undefined : shouldUpdateOrOptions;
  // The label is read once: a pod keeps one name in DevTools
  const [pod$, render, commit, settleOnUnmount] = useCreatedOnce(() =>
    createSyncedPod(value, options?.identify),
  );
  const updateCount = render(
    value,
    hasComparatorOnly ? shouldUpdateOrOptions : options?.shouldUpdate,
  );
  // Layout effects run in the commit, before paint. A server never commits, and
  // React 16 – 18 warn about `useLayoutEffect` there, so it gets the passive kind.
  // Runs only in a commit that follows a render which updated the pod
  useCommitEffect(commit, [updateCount]);
  // A render that updated the pod can be thrown away (an error, an unmount) before
  // it commits. Settling on unmount as well means no reaction is ever lost.
  useCommitEffect(settleOnUnmount, ONLY_ON_UNMOUNT);
  return pod$;
}
