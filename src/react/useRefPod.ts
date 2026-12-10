import { getPodNode } from '../handle';
import { labelFromHook } from '../instrumentation';
import { createRefPod, readPodOptions } from '../refPod';
import type {
  Comparator,
  PersistedPodOptions,
  PersistedRefPod,
  PodOptions,
  RefPod,
  StrictPersistedRefPod,
  WhenFieldNamed,
} from '../types';
import { offScreenLabel, useCreatedOnce } from './syncExternalStore';
import { useReportsWhileOnScreen } from './usePod';

/**
 * Creates a ref pod that belongs to one component instance: what `refPod()` makes,
 * created once on the first render (later renders' arguments are ignored), left out
 * of a bare `restorePods()` and reported to DevTools as `useRefPod/<identify>` while
 * the component is on screen, as `usePod()` does for a pod. It has no `.get()`: reading
 * it with `.peek()`, in render or anywhere, never re-renders anything. A function is
 * the value it holds.
 */
export function useRefPod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedRefPod<T>;
export function useRefPod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedRefPod<T>;
export function useRefPod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): RefPod<T>;
export function useRefPod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): unknown {
  const ref$ = useCreatedOnce(() => {
    const options = readPodOptions(shouldUpdateOrOptions);
    return createRefPod(initialValue, {
      ...options,
      // A labelled pod reports from the moment its component is on screen
      identify: offScreenLabel(labelFromHook('useRefPod', options?.identify)),
      restorable: false,
    });
  });
  const node = getPodNode(ref$);
  const label = node.podOptions?.identify;
  if (typeof label === 'object' && label.isOffScreen !== undefined) {
    // A hook inside an `if`, as in `usePod()`: whether the pod has a label is settled
    // when it is created, so every render of a component calls the same hooks
    useReportsWhileOnScreen(node, label);
  }
  return ref$;
}
