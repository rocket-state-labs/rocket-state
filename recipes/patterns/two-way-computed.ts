/**
 * A derived value you can also write.
 *
 * The gap it fills: a computed pod is read-only. Legend-State's `linked()` and a
 * Jotai atom with a write function, or a Recoil selector with `set`, derive a value
 * and say what a write to it means (a temperature in Fahrenheit kept in Celsius, a
 * full name kept as first and last).
 *
 * `linked(read, write)` gives you an object with a pod's read methods and a `set`.
 * It can be passed to `usePodValue`, `<Satellite>` and `liftoff` like a pod.
 */
import { pod, type ReadonlyPodMethods } from 'rocket-state';

export interface LinkedPod<Value> {
  get(): Value;
  peek(): Value;
  onChange: ReadonlyPodMethods<Value>['onChange'];
  snapshot(): Value;
  set(nextValueOrUpdater: Value | ((previousValue: Value) => Value)): void;
}

// #region snippet
export function linked<Value>(read: () => Value, write: (value: Value) => void): LinkedPod<Value> {
  const value$ = pod(read);
  return {
    get: () => value$.get(),
    peek: () => value$.peek(),
    onChange: (listener, options) => value$.onChange(listener, options),
    snapshot: () => value$.snapshot(),
    set(nextValueOrUpdater) {
      write(
        typeof nextValueOrUpdater === 'function'
          ? (nextValueOrUpdater as (previousValue: Value) => Value)(value$.peek())
          : nextValueOrUpdater,
      );
    },
  };
}
// #endregion snippet
