import { isTraversable, kindOf } from '../values';

/**
 * The values a pod of a `Map` or a `Set` reads and writes, once `enableMapsAndSets()`
 * was called (`index.ts`, imported as `rocket-state/collections`). Nothing here is
 * reachable from `pod()`: an app that never imports the switch carries none of it.
 */

/** What `collectionKind` says of a value. */
export const NOT_A_COLLECTION = 0;
export const MAP = 1;
export const SET = 2;
/**
 * An instance of a subclass of `Map` or `Set` (`class Stock extends Map`). It may hold
 * private fields, which nothing outside its class can copy, so it stays one value, as
 * `.snapshot()` and the reducer keep it, and the syntax of a `Map` throws on it.
 */
export const SUBCLASS = 3;

/**
 * `MAP` or `SET` for a `Map` or a `Set` the language made, of this realm or of another
 * (an iframe, a `vm` context), `SUBCLASS` for an instance of a subclass of either, and
 * `NOT_A_COLLECTION` for anything else. Asked by the trap of every pod, so the common
 * answers come first: a plain object or a list costs a read of `constructor`, a class
 * instance of this realm a prototype look-up and three `instanceof`, and nothing but a
 * value of another realm is asked what it does (`kindOf`).
 */
export function collectionKind(value: unknown): number {
  if (typeof value !== 'object' || value === null) {
    return NOT_A_COLLECTION;
  }
  // Nearly every value: reading `constructor` is several times cheaper than asking the
  // engine for the prototype (as `isTraversable` does)
  const constructor = (value as { constructor?: unknown }).constructor;
  if (constructor === Object || constructor === Array) {
    return NOT_A_COLLECTION;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype === Map.prototype) {
    return MAP;
  }
  if (prototype === Set.prototype) {
    return SET;
  }
  if (prototype === null) {
    return NOT_A_COLLECTION;
  }
  if (value instanceof Map || value instanceof Set) {
    return SUBCLASS;
  }
  if (value instanceof Object) {
    // Anything else of this realm (a `Date`, a class instance): no collection, and
    // nothing of it is read (its `Symbol.toStringTag` may be a getter, and may throw)
    return NOT_A_COLLECTION;
  }
  // Of another realm: asked what it does (`kindOf`, which a name that throws or lies
  // does not mislead)
  const kind = kindOf(value);
  if (kind !== 'Map' && kind !== 'Set') {
    return NOT_A_COLLECTION;
  }
  // (A language-made one has a prototype whose prototype is what a plain object's is)
  if (!isTraversable(prototype)) {
    return SUBCLASS;
  }
  return kind === 'Map' ? MAP : SET;
}

/**
 * The key under which a collection's node keeps the node of its `size`, among the
 * nodes of its entries (`namedChildren`): an object of this module's own, so that no
 * key of a `Map` can be it, and kept like a list's `length`, by every write.
 */
export const SIZE_KEY: unknown = {};

/**
 * The key of the node that answers `has(key)` for one key: whether the key is there,
 * which changes only when it arrives or leaves (the entry's own node changes with its
 * value too). One per key asked about, kept among the entries' nodes.
 */
export class KeyPresence {
  readonly presentKey: unknown;

  constructor(presentKey: unknown) {
    this.presentKey = presentKey;
  }
}

/** Written up through a collection's node in place of a value: the entry leaves. */
export const ENTRY_GONE: unknown = {};

/**
 * What the node under `key` reads in `collection`: the value of an entry of a `Map`,
 * the member itself while a `Set` has it (the read-only pod a row of
 * `<Satellite.Each>` is given: `set$.get(item)` is still the whole `Set`), the `size`,
 * or whether a key is there. Anything that is no collection gives `undefined`, as an
 * atomic value does.
 */
export function readEntry(collection: unknown, key: unknown): unknown {
  const kind = collectionKind(collection);
  if (kind !== MAP && kind !== SET) {
    return undefined;
  }
  const entries = collection as Map<unknown, unknown>;
  if (key === SIZE_KEY) {
    return entries.size;
  }
  if (key instanceof KeyPresence) {
    return entries.has(key.presentKey);
  }
  if (kind === MAP) {
    return entries.get(key);
  }
  return entries.has(key) ? key : undefined;
}

/**
 * A copy of `collection` of this realm, or an empty `Map` for a pod that holds none
 * yet (an entry written into `null`).
 */
export function copyCollection(collection: unknown): Map<unknown, unknown> | Set<unknown> {
  if (collectionKind(collection) === SET) {
    return new Set(collection as Set<unknown>);
  }
  return new Map(collection as Map<unknown, unknown> | null);
}

/**
 * Writes one entry into a collection the engine owns: `ENTRY_GONE` takes it out, and a
 * `Set` takes its member in.
 */
export function writeIntoCollection(
  collection: Map<unknown, unknown> | Set<unknown>,
  key: unknown,
  value: unknown,
): void {
  if (value === ENTRY_GONE) {
    collection.delete(key);
  } else if (collection instanceof Set) {
    collection.add(key);
  } else {
    collection.set(key, value);
  }
}
