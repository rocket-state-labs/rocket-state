import { ComputedPodNode } from './computed';
import { PodNode } from './node';
import { getHandle } from './proxy';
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
} from './types';

/**
 * What a `persist` option is at run time: an object `persist()` made, which attaches a
 * root pod to storage. `pod()` calls it and knows nothing else of persistence, so an
 * app that never calls `persist()` carries none of it.
 */
export interface PodPersistence {
  persistRoot(node: PodNode<unknown>): void;
}

/**
 * Creates a pod: a reactive value.
 *
 *  - `pod(initialValue)` — a writable pod. Objects and arrays expose child pods.
 *  - `pod(initialValue, shouldUpdate)` — with a custom comparator.
 *  - `pod(initialValue, { identify, shouldUpdate, persist: persist('key') })` — with options.
 *  - `pod(() => ...)` — a lazy, memoized, read-only computed pod.
 *
 * The first overload is generic over the compute function itself, so a call with
 * an explicit value type such as `pod<Set<string>>(new Set())` skips it outright
 * and its argument is typed against the value overloads only.
 */
export function pod<Compute extends () => unknown>(
  compute: Compute,
  shouldUpdateOrOptions?: Comparator<ReturnType<Compute>> | ComputedPodOptions<ReturnType<Compute>>,
): ComputedPod<ReturnType<Compute>>;
/**
 * @deprecated A function is a compute function, and a computed pod is worked out from
 * its sources: it is never stored, so `persist` does nothing, and never reset, so
 * `restorable` does nothing. (Without this signature such a call was typed as a pod
 * that stores the function.)
 */
export function pod<Compute extends () => unknown>(
  compute: Compute,
  // (`any` is let through to the value overloads, as it was before this signature)
  options: PodOptions<ReturnType<Compute>> & UnlessAny<Compute>,
): ComputedPod<ReturnType<Compute>>;
// Before the ordinary persisted pod: a value with a field called `isHydrated` takes this
// one, in which the field has no child pod and `isHydrated` is the flag, as when the code
// runs. Any other value, and a generic one, fails it (`WhenFieldNamed`) and takes the next.
export function pod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedPod<T>;
export function pod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedPod<T>;
export function pod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): Pod<T>;
// Reached only with an explicit type argument: `pod<number>(() => ...)`
export function pod<T>(
  compute: () => T,
  shouldUpdateOrOptions?: Comparator<T> | ComputedPodOptions<T>,
): ComputedPod<T>;
// The ordinary one again, last: when no overload fits a call, TypeScript names what the
// last one wanted (`persist: 'cart'`: "Type 'string' is not assignable to type
// 'PersistOption'"). It changes no call that compiles: each fitted the same one above.
export function pod<T>(
  initialValue: T,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): Pod<T>;
export function pod<T>(
  initialValueOrCompute: unknown,
  shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>,
): unknown {
  const options: PodOptions<T> | undefined =
    typeof shouldUpdateOrOptions === 'function'
      ? { shouldUpdate: shouldUpdateOrOptions }
      : shouldUpdateOrOptions;

  if (typeof initialValueOrCompute === 'function') {
    return new ComputedPodNode(initialValueOrCompute as () => T, options, undefined, '').handle;
  }

  const node = new PodNode<T>(initialValueOrCompute as T, undefined, '', options);
  const pod$ = getHandle(node);
  const persistence = options?.persist as PodPersistence | null | undefined;
  // (`null` is no persistence, as `undefined` is: options built from optional values pass it)
  if (persistence != null) {
    if (typeof persistence.persistRoot !== 'function') {
      // A key or an object as such (the option took those until 2026-11-30): said
      // before anything is read from storage or written to it
      throw new TypeError("Rocket State: persist takes persist('key')");
    }
    persistence.persistRoot(node as PodNode<unknown>);
  }
  return pod$;
}
