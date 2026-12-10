import { React } from './reactNamespace';
import { createAsyncPod } from '../async/asyncPod';
import type { AsyncFetcher, AsyncPod, AsyncPodOptions } from '../types';
import { useCommittedRef, useCreatedOnce } from './syncExternalStore';

/** Effect dependencies that never change: mount once, clean up on unmount. */
const ONLY_ON_MOUNT: ReadonlyArray<unknown> = [];

/**
 * Creates an async pod that belongs to one component instance. It takes the same
 * arguments and returns the same pod as `asyncPod()`, with these differences:
 *
 *  - With `initialArgs`, the first fetch starts when the component mounts, never
 *    during render (a render can run twice, or be thrown away). `isLoading` is
 *    already `true` on the first render, so there is no flash of idle state.
 *  - Every request calls the fetcher of the latest render React committed, so it
 *    may read props, and reads the ones that are on screen.
 *    The options are read once: when a prop changes, call `.fetch()` yourself.
 *  - On unmount the request in flight is told `reason.unmounted` and nothing is
 *    written afterwards.
 *  - It is never reset by a bare `restorePods()`.
 */
export function useAsyncPod<Data, Args extends ReadonlyArray<unknown>>(
  fetcher: AsyncFetcher<Data, Args>,
  options?: AsyncPodOptions<Data, Args>,
): AsyncPod<Data, Args> {
  const fetcherRef = useCommittedRef(fetcher);

  const controller = useCreatedOnce(() =>
    createAsyncPod(() => fetcherRef.current, options, 'useAsyncPod'),
  );
  const { mountPod, unmountPod } = controller;
  React.useEffect(() => {
    mountPod();
    return unmountPod;
  }, ONLY_ON_MOUNT);

  return controller.pod;
}
