import { React } from './reactNamespace';
import type { LabelHolder } from '../instrumentation';
import { launchPods, queueSubscriber, type QueuedSubscriber } from '../tracking';

type Subscribe = (onStoreChange: () => void) => () => void;

/**
 * `useSyncExternalStore`, on every React from 16.8 on.
 *
 * React 18 and 19 have the hook built in, and that one is used: it is what makes
 * reads tear-free under concurrent rendering. React 16.8 and 17 do not have it, and
 * do not need its guarantees either (they render synchronously, so a store cannot
 * change in the middle of a render); for them the function below does the same job
 * with a counter and two effects. It replaces React's own
 * `use-sync-external-store/shim`, so that the package has no runtime dependency and an
 * app on React 18+ ships a few lines for the older versions, not the shim's build.
 */
export function useSyncExternalStore<Snapshot>(
  subscribe: Subscribe,
  getSnapshot: () => Snapshot,
  /**
   * What the server rendered, asked for by React while it hydrates server HTML (and
   * by a server, which renders it). Left out, it is the snapshot itself.
   */
  getServerSnapshot: () => Snapshot = getSnapshot,
): Snapshot {
  // Read as a property, not imported by name: React 16.8 and 17 have no such export
  const builtIn = (React as { useSyncExternalStore?: typeof useStoreOnOlderReact })
    .useSyncExternalStore;
  return (builtIn ?? useStoreOnOlderReact)(subscribe, getSnapshot, getServerSnapshot);
}

/** Lets everything that was woken during render, and held back for the commit, react now. */
export function releaseHeld(heldSubscribers: Set<QueuedSubscriber>): void {
  if (heldSubscribers.size > 0) {
    launchPods(() => {
      heldSubscribers.forEach(queueSubscriber);
      heldSubscribers.clear();
    });
  }
}

/**
 * The label of something a component made (a pod), off screen until its component
 * is: in a browser, it reports from the moment the component is on screen. A server
 * commits nothing, and reports as it goes.
 */
export function offScreenLabel(label: LabelHolder | undefined): LabelHolder | undefined {
  if (label !== undefined && typeof window !== 'undefined') {
    label.isOffScreen = true;
  }
  return label;
}

/**
 * What `create` makes on a component's first render, kept for the component's
 * lifetime. A ref, not state: creating it must never schedule a re-render.
 */
export function useCreatedOnce<Value>(create: () => Value): Value {
  const ref = React.useRef<Value | undefined>(undefined);
  return (ref.current ??= create());
}

/** The reducer of a state that only exists to be changed: dispatching re-renders the component. */
export function countUp(count: number): number {
  return count + 1;
}

/**
 * An effect that runs inside React's commit: a layout effect, so that whatever it
 * corrects is corrected before the browser paints. On a server there is nothing to
 * commit, and `useLayoutEffect` would warn there, so a plain effect (which never
 * runs on a server) takes its place.
 */
export function useCommitEffect(
  effect: () => void | (() => void),
  inputs?: ReadonlyArray<unknown>,
): void {
  (typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect)(effect, inputs);
}

/**
 * A ref to the function of the latest render React has committed.
 *
 * A hook that calls "the function of the latest render" outside of rendering (a
 * reducer at a dispatch, a fetcher at a fetch, an effect when a pod changes) must
 * not take it from a render React has not committed: a transition that is waiting
 * for data has rendered the next screen, with the next screen's props, while the
 * user still sees and clicks the one before. So the ref is written in the commit,
 * never in the render.
 *
 * It is written before any layout effect of that commit runs: a synced pod releases
 * whoever its new value woke from a layout effect (`useSyncedPod`), and what they call
 * is the function of this commit, whichever component or hook comes first. React 18
 * and later run insertion effects for the whole commit before its layout effects.
 * React 16.8 and 17 have none: there the ref is written in a layout effect, and a
 * synced pod writes, as it releases, every ref a render gave a value that its layout
 * effect has not written yet (`writeCommittedRefs`). Those versions render and commit
 * in one go, so a render whose layout effect is still to come is one of the commit
 * under way; the list is emptied once that is over.
 */
export function useCommittedRef<Value>(value: Value): { current: Value } {
  const ref = React.useRef(value);
  // Read as a property, not imported by name: React 16.8 and 17 have no such export
  const useInsertionEffect = (React as { useInsertionEffect?: typeof React.useEffect })
    .useInsertionEffect;
  if (useInsertionEffect === undefined) {
    noteRefToWrite(ref, value);
  }
  (useInsertionEffect ?? useCommitEffect)(() => {
    ref.current = value;
    refsToWrite.delete(ref);
  });
  return ref;
}

/** On React 16.8 and 17: what a render gave each ref, until its layout effect writes it. */
const refsToWrite = /* @__PURE__ */ new Map<{ current: unknown }, unknown>();

function noteRefToWrite(ref: { current: unknown }, value: unknown): void {
  if (refsToWrite.size === 0) {
    // (After the commit: one that never comes, a render that threw, leaves nothing)
    void Promise.resolve().then(() => refsToWrite.clear());
  }
  refsToWrite.set(ref, value);
}

/** Writes, in a commit on React 16.8 or 17, the refs of that commit whose layout effect is still to come. */
export function writeCommittedRefs(): void {
  refsToWrite.forEach((value, ref) => {
    ref.current = value;
  });
  refsToWrite.clear();
}

function useStoreOnOlderReact<Snapshot>(
  subscribe: Subscribe,
  getSnapshot: () => Snapshot,
  // Present so that the built-in hook and this one are called the same way
  _getServerSnapshot?: () => Snapshot,
): Snapshot {
  // What this returns depends on the store, not only on its arguments: a compiler
  // that cached `getSnapshot()` for as long as the function is the same would freeze it
  'use no memo';
  const value = getSnapshot();
  const forceUpdate = React.useReducer(countUp, 0)[1];

  // After every commit: the store may have changed between this render and its
  // commit (a later sibling wrote a pod while it rendered, say)
  useCommitEffect(() => {
    let hasChanged = true;
    try {
      hasChanged = !Object.is(value, getSnapshot());
    } catch {
      // A snapshot that throws is read again by the render this forces, where React reports it
    }
    if (hasChanged) {
      forceUpdate();
    }
  });

  // Subscribed in the same phase, right after the check above, so that no change
  // can fall between the two. Both stores of this package call back only when their
  // snapshot has changed, so the callback re-renders without comparing again.
  useCommitEffect(() => subscribe(forceUpdate), [subscribe]);

  return value;
}
