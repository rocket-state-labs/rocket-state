import { React } from './reactNamespace';
import { ComputedPodNode } from '../computed';
import { getPodNode } from '../handle';
import { emitInstrumentationEvent, labelFromHook, type LabelHolder } from '../instrumentation';
import type { PodNode } from '../node';
import { pod } from '../pod';
import { NO_DEPENDENCIES } from '../tracking';
import { offScreenLabel, useCreatedOnce } from './syncExternalStore';
import type {
  Comparator,
  ComputedPod,
  ComputedPodOptions,
  PersistedPod,
  PersistedPodOptions,
  Pod,
  PodOptions,
  StrictPersistedPod,
  UnlessAny,
  WhenFieldNamed,
} from '../types';

/**
 * Component-scoped pods are never part of a bare `restorePods()`: resetting
 * global state in a test or on logout must not reset a mounted component's state.
 * Their label names this hook, so DevTools reports `usePod/<identify>`.
 */
function createLocalPod<T>(
  initialValueOrCompute: T | (() => T),
  shouldUpdateOrOptions: Comparator<T> | PodOptions<T> | undefined,
): object {
  const options =
    typeof shouldUpdateOrOptions === 'function'
      ? { shouldUpdate: shouldUpdateOrOptions }
      : shouldUpdateOrOptions;
  // `pod()` hands its options to the node unchanged, and a node accepts a hook's label.
  // (One call for both kinds: `pod()` tells a compute function from a value itself)
  return pod(
    initialValueOrCompute as T,
    {
      ...options,
      // A labelled pod reports from the moment its component is on screen (`useReportsWhileOnScreen`)
      identify: offScreenLabel(labelFromHook('usePod', options?.identify)),
      restorable: false,
    } as PodOptions<T>,
  );
}

/** Effect dependencies that never change: on when the component mounts, off when it unmounts. */
const ONLY_ON_MOUNT: ReadonlyArray<unknown> = [];

/**
 * Lets a labelled pod report to DevTools for as long as its component is on screen.
 *
 * React may render a component and never commit it (a transition that is replaced,
 * a component that suspends before it mounts). The pod such a render made lives on
 * for as long as something holds it (a stored value that is still loading, say),
 * and would report under the same label as the pod of the component that did mount.
 */
export function useReportsWhileOnScreen(node: PodNode<unknown>, label: LabelHolder): void {
  React.useEffect(() => {
    label.isOffScreen = false;
    // What the pod was given before this moment was not reported then (a stored
    // value loaded as it was created, a computed pod worked out by the first
    // render): it is reported now
    if (node instanceof ComputedPodNode) {
      if (node.version > 0) {
        emitInstrumentationEvent('computedPod', label, NO_DEPENDENCIES, node.currentValue);
      }
    } else if (!Object.is(node.currentValue, node.initialValue)) {
      emitInstrumentationEvent('pod', label, undefined, node.peek());
    }
    return () => {
      label.isOffScreen = true;
    };
  }, ONLY_ON_MOUNT);
}

/**
 * Creates a pod that belongs to one component instance. It takes the same
 * arguments as `pod()` (a function creates a computed pod), is created once on
 * the first render, and ignores the arguments of later renders.
 */
export function usePod<Compute extends () => unknown>(
  compute: Compute,
  shouldUpdateOrOptions?: Comparator<ReturnType<Compute>> | ComputedPodOptions<ReturnType<Compute>>,
): ComputedPod<ReturnType<Compute>>;
/**
 * @deprecated A function is a compute function, and a computed pod is worked out from
 * its sources: it is never stored, so `persist` does nothing. (Without this signature
 * such a call was typed as a pod that stores the function.)
 */
export function usePod<Compute extends () => unknown>(
  compute: Compute,
  // (`any` is let through to the value overloads, as it was before this signature)
  options: PodOptions<ReturnType<Compute>> & UnlessAny<Compute>,
): ComputedPod<ReturnType<Compute>>;
// Before the ordinary persisted pod: a value with a field called `isHydrated` takes this
// one, in which the field has no child pod and `isHydrated` is the flag, as when the code
// runs. Any other value, and a generic one, fails it (`WhenFieldNamed`) and takes the next.
export function usePod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedPod<T>;
export function usePod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedPod<T>;
export function usePod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): Pod<T>;
// Reached only with an explicit type argument: `usePod<number>(() => ...)`
export function usePod<T>(
  compute: () => T,
  shouldUpdateOrOptions?: Comparator<T> | ComputedPodOptions<T>,
): ComputedPod<T>;
// The ordinary one again, last: when no overload fits a call, TypeScript names what the
// last one wanted (`persist: 'cart'`: "Type 'string' is not assignable to type
// 'PersistOption'"). It changes no call that compiles: each fitted the same one above.
export function usePod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): Pod<T>;
export function usePod<T>(
  initialValueOrCompute: T | (() => T),
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): unknown {
  const pod$ = useCreatedOnce(() => createLocalPod(initialValueOrCompute, shouldUpdateOrOptions));
  const node = getPodNode(pod$);
  const label = node.podOptions?.identify;
  if (typeof label === 'object' && label.isOffScreen !== undefined) {
    // A hook inside an `if` is allowed here: whether the pod has a label is settled
    // when it is created, so every render of a component calls the same hooks. A
    // pod without a label (nearly all of them) then costs its component no effect.
    useReportsWhileOnScreen(node, label);
  }
  return pod$;
}
