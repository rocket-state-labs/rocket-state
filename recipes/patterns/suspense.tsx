/**
 * Suspense for an async pod.
 *
 * The gap it fills: an async pod reports loading as state you read (`isLoading`).
 * Jotai's async atoms and Recoil's async selectors suspend the component instead,
 * and a `<Suspense>` boundary shows the fallback. This hook gives an async pod that
 * behaviour: it returns the data, or suspends until there is some, or throws the
 * request's error for the nearest error boundary.
 *
 * Once there is data the component no longer suspends: a later `fetch` keeps the old
 * data on screen while the new request runs (read `request$.isLoading` to show that).
 */
import { liftoff } from 'rocket-state';
import type { AsyncPod } from 'rocket-state/async';
import { usePodValue } from 'rocket-state/react';

/** The promise a pod's waiting components were given: React wants the same one on every retry. */
const waitingFor = new WeakMap<object, Promise<unknown>>();

// #region snippet
export function useSuspended<Data, Args extends ReadonlyArray<unknown>>(
  request$: AsyncPod<Data, Args>,
): Data {
  const state = usePodValue(request$.state);
  if (state.isReady) {
    return state.data as Data;
  }
  if (state.error !== undefined) {
    throw state.error;
  }
  let settled = waitingFor.get(request$);
  if (settled === undefined) {
    // A request is under way: wait for it. None was ever made: make one.
    settled = (
      state.isLoading ? liftoff(() => !request$.isLoading.get()) : request$.refetch()
    ).then(() => waitingFor.delete(request$));
    waitingFor.set(request$, settled);
  }
  throw settled;
}
// #endregion snippet
