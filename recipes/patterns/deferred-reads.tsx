/**
 * Keep typing smooth while something expensive follows.
 *
 * The gap it fills: React's `startTransition` marks a `useState` update as one that
 * may wait. A pod is an external store, and React always applies a store's update
 * at once (that is what keeps every reader of a pod consistent), so wrapping a pod
 * write in `startTransition` defers nothing. This cannot be changed from outside
 * React.
 *
 * What a transition is for can be had from the other side: the write stays urgent,
 * and the expensive reader lags. `useDeferredPodValue` gives a component the pod's
 * value a moment late, when React has time, so the input that wrote it never waits.
 */
import { useDeferredValue } from 'react';
import type { PodSource } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

// #region snippet
/** The pod's value, a moment late when React is busy: for the reader that is costly to render. */
export function useDeferredPodValue<Value>(source: PodSource<Value>): Value {
  return useDeferredValue(usePodValue(source));
}

/** `true` while the deferred value is still behind the pod: dim the stale result with it. */
export function useIsBehind<Value>(source: PodSource<Value>, deferredValue: Value): boolean {
  return !Object.is(usePodValue(source), deferredValue);
}
// #endregion snippet
