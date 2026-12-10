export type Fields = Record<string | symbol, unknown>;

/**
 * Every object the state of one reducer pod holds, or has held. A value is never
 * changed once it is stored, so such an object is stored as it is wherever a reducer
 * puts it: in the place it was in, or in another.
 */
export type StateObjects = WeakSet<object>;

export type CollectionClass = MapConstructor | SetConstructor;

/**
 * `true` for a plain object or a list, as `isTraversable` in `src/values.ts` tells them,
 * without its quick look at `value.constructor`: a field of a value of the state is
 * never read by name in a walk, and `constructor` may be a getter. (The prototype is
 * asked: a plain object's has no prototype of its own.)
 */
export function isPlainData(value: unknown): value is Fields {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prototype: object | null = Object.getPrototypeOf(value);
  // (This realm's `Object.prototype` first: it is nearly every object's)
  return (
    prototype === Object.prototype ||
    prototype === null ||
    Array.isArray(value) ||
    Object.getPrototypeOf(prototype) === null
  );
}

/** The `forEach` of `Map` and of `Set` (which gives each item as its key too). */
export type ForEach = (this: unknown, visit: (item: unknown, key: unknown) => void) => void;

/**
 * `Map` or `Set` when `value` is one, of this realm or another, told by what it does:
 * the method only a `Map` can run, then the one only a `Set` can run. Its name
 * (`Symbol.toStringTag`) is never asked: it may be a getter, which no walk calls, and
 * it may lie. Their own methods are called, never the value's: a subclass may have
 * changed its `forEach` or its `set`, and the built-in ones work on a collection of
 * any realm.
 */
export function readCollectionClass(value: unknown): CollectionClass | undefined {
  // A value of this realm that is neither is told without a throw (a throw costs a few
  // microseconds, and a state may hold hundreds of class instances or dates)
  if (value instanceof Object && !(value instanceof Map) && !(value instanceof Set)) {
    return undefined;
  }
  for (const collectionClass of [Map, Set]) {
    try {
      (collectionClass.prototype.has as (this: unknown) => unknown).call(value);
      return collectionClass;
    } catch {
      // Not of that kind
    }
  }
  return undefined;
}

/**
 * What `value` holds as data under its own field `key`. The walks over what is kept as
 * it is (an object of the state, a collection the reducer returned) call no getter:
 * nothing asked for its value. Such a field reads `undefined` here, as a field that is
 * not there does.
 */
export function readOwnData(value: object, key: string | symbol): unknown {
  return Reflect.getOwnPropertyDescriptor(value, key)?.value;
}

/**
 * Adds `value` and every object in it (the fields of a plain object or a list, the
 * keys, items and own fields of a `Map` or a `Set`) to `notedObjects`. An object that
 * is noted already is not walked again, and no getter is called (`readOwnData`).
 *
 * Asked of a state, it notes the objects the state holds: an object in the set has
 * everything it holds in the set too, so for a state that is known it is one look-up.
 */
export function noteStateObjects(value: unknown, notedObjects: WeakSet<object>): void {
  if (typeof value !== 'object' || value === null || notedObjects.has(value)) {
    return;
  }
  notedObjects.add(value);
  const notePart = (part: unknown): void => noteStateObjects(part, notedObjects);
  // (A plain object or a list is asked first: it is nearly every object, and is no collection)
  const isPlain = isPlainData(value);
  const collectionClass = isPlain ? undefined : readCollectionClass(value);
  if (collectionClass !== undefined) {
    (collectionClass.prototype.forEach as ForEach).call(value, (item, key) => {
      notePart(key);
      notePart(item);
    });
  }
  if (isPlain || collectionClass !== undefined) {
    Reflect.ownKeys(value).forEach((key) => notePart(readOwnData(value, key)));
  }
}
