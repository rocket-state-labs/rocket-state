import { isComputedProp, isObservableObject } from 'mobx';
import { copyValue, listPropertyNames } from './copies';

/**
 * Adds the computed values of an observable object to its copy, each under its own name:
 * all of them (`true`: own, as `makeObservable`, `makeAutoObservable` and `observable()`
 * define them, or on a prototype, where a decorated getter stays), or those named. Each
 * is read on its own: one that throws is written as the `Error` it threw (the server shows
 * `{ __type: 'Error', value: 'Error: ...' }`), and the rest are read all the same. A name
 * that is not a computed value of the object is not read.
 */
export function addComputedValues(
  observableObject: object,
  copy: unknown,
  computedValues: true | readonly string[],
): void {
  if (!isObservableObject(observableObject)) {
    return;
  }
  const isComputedValue = (name: string) => isComputedProp(observableObject, name);
  const names =
    computedValues === true
      ? listPropertyNames(observableObject, isComputedValue)
      : computedValues.filter(isComputedValue);
  for (const name of names) {
    let value: unknown;
    try {
      // (A plain array of observables, as `todos.filter(...)` returns, is copied through:
      // `toJS` would hand it back as it is, to be read later, where no change is heard)
      value = copyValue((observableObject as Record<string, unknown>)[name], new Map());
    } catch (thrown) {
      value = thrown instanceof Error ? thrown : new Error(String(thrown));
    }
    (copy as Record<string, unknown>)[name] = value;
  }
}
