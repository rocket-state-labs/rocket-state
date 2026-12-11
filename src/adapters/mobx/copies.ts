import {
  isComputedProp,
  isObservable,
  isObservableObject,
  isObservableProp,
  keys,
  toJS,
} from 'mobx';
import { isPlainData } from './actionDescription';

/**
 * The names an object and its prototypes have, own first, each once, that `isWanted`
 * takes: a prototype holds what a decorator declared (`@computed get`, `@observable
 * accessor`).
 */
export function listPropertyNames(object: object, isWanted: (name: string) => boolean): string[] {
  const names: string[] = [];
  for (
    let holder: object | null = object;
    holder !== null && holder !== Object.prototype;
    holder = Object.getPrototypeOf(holder) as object | null
  ) {
    for (const name of Object.getOwnPropertyNames(holder)) {
      if (!names.includes(name) && isWanted(name)) {
        names.push(name);
      }
    }
  }
  return names;
}

/**
 * A value as plain data, in containers of its own: an observable copied with `toJS`, and
 * the plain arrays and objects it holds or is copied again, so that a value met twice is
 * one copy (`copies` holds what was met), and nothing of the app's is changed. A function
 * in a plain object is left out. Anything else (a `Date`, an object of a class of the
 * app's) is kept as it is.
 */
export function copyValue(value: unknown, copies: Map<object, unknown>): unknown {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (copies.has(value)) {
    return copies.get(value);
  }
  if (isObservable(value)) {
    return copyValue(toJS(value), copies);
  }
  if (!isPlainData(value)) {
    return value;
  }
  const copy: unknown[] | Record<string, unknown> = Array.isArray(value) ? [] : {};
  // (Noted before it is filled, so that a value that contains itself is copied once)
  copies.set(value, copy);
  for (const key of Object.keys(value)) {
    const item = (value as Record<string, unknown>)[key];
    if (Array.isArray(value) || typeof item !== 'function') {
      (copy as Record<string, unknown>)[key] = copyValue(item, copies);
    }
  }
  return copy;
}

/**
 * Copies an object member by member, each with `copyValue`, leaving out the members
 * named in `omit` (which are not read) and the members that are functions. Its own
 * enumerable members are copied, and for an observable object the fields declared with
 * `@observable accessor` too. A reference back to the object, anywhere inside a member
 * that is not observable, is a reference to the copy (the server shows it as
 * `Circular`): a store of the app's often holds the root store that holds it.
 */
export function copyMembers(target: object, omit: readonly string[]): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  const copies = new Map<object, unknown>([[target, copy]]);
  let names = Object.keys(target);
  if (isObservableObject(target)) {
    // (Read as `toJS` reads it, so that a member added or removed is a change)
    keys(target);
    names = names.concat(
      listPropertyNames(
        target,
        (name) =>
          !names.includes(name) && isObservableProp(target, name) && !isComputedProp(target, name),
      ),
    );
  }
  for (const name of names) {
    if (omit.includes(name)) {
      continue;
    }
    const member = (target as Record<string, unknown>)[name];
    if (typeof member !== 'function') {
      copy[name] = copyValue(member, copies);
    }
  }
  return copy;
}
