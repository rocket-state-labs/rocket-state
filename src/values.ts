/**
 * Helpers for the plain values stored inside pods.
 *
 * Rocket State treats every value it has handed out as an immutable snapshot: an
 * update never changes an object anybody was given, it builds a new one that shares
 * every untouched branch with the old one (copy-on-write). That is why `.get()` can
 * hand out raw values safely and why React sees a new reference exactly when
 * something changed. (A copy the engine made and has given nobody yet is its own: a
 * later write changes it in place, see `copyEpoch` in `tracking.ts`.)
 */

/**
 * `true` for values whose keys become child pods: plain objects and arrays.
 * `Date`, `Map`, `Set`, class instances, etc. are atomic leaves and return `false`.
 */
export function isTraversable(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  // Fast path for nearly every value: reading `constructor` is several times
  // cheaper than asking the engine for the prototype
  const constructor = (value as { constructor?: unknown }).constructor;
  if (constructor === Object || constructor === Array) {
    return true;
  }
  // Objects without a prototype, with their own `constructor` key, from Array subclasses,
  // or from another realm (an iframe, a `vm` context), whose `Object` is not this one's:
  // a plain object is one whose prototype has no prototype itself
  const prototype: object | null = Object.getPrototypeOf(value);
  return prototype === null || Array.isArray(value) || Object.getPrototypeOf(prototype) === null;
}

/** `true` for a plain object: a value that has its fields by name, and is no list. */
export function hasFields(value: unknown): value is Record<string, unknown> {
  return isTraversable(value) && !Array.isArray(value);
}

/** Each throws unless it is called on a value of its own kind, of this realm or of another. */
const KIND_CHECKS: Record<string, ((this: unknown) => unknown) | undefined> = {
  // (No prototype: a value that calls itself `constructor` finds nothing here)
  __proto__: null as never,
  Map: Map.prototype.has as () => unknown,
  Set: Set.prototype.has as () => unknown,
  Date: Date.prototype.getTime,
};

/**
 * What a value is: `Map`, `Set`, `Date`, `BigInt`, `Object`, `Array`, ...
 *
 * `Object.prototype.toString` names it, but an object may name itself
 * (`Symbol.toStringTag`: a `Map` that calls itself `Warehouse inventory`, or `Object`;
 * a plain object that calls itself `Map`). So a plain object and a list are told by
 * their prototype, as everywhere in this package, and anything else is asked to do
 * what only a `Map`, a `Set` or a `Date` can do. Asked this way and not with
 * `instanceof`, one that comes from another realm (an iframe, a `vm` context) is
 * still one.
 */
export function kindOf(value: unknown): string {
  let namedKind = 'Object';
  try {
    namedKind = {}.toString.call(value).slice(8, -1);
  } catch {
    // Its name is a getter that throws (`Symbol.toStringTag`): it names nothing, and
    // the value is asked what it does
  }
  if (typeof value !== 'object' || value === null) {
    return namedKind;
  }
  if (isTraversable(value)) {
    return Array.isArray(value) ? 'Array' : 'Object';
  }
  // (The kind it names first: a value that says what it is passes without a throw)
  for (const kind of [namedKind, 'Map', 'Set', 'Date']) {
    try {
      (KIND_CHECKS[kind] as () => unknown).call(value);
      return kind;
    } catch {
      // Not of that kind
    }
  }
  return KIND_CHECKS[namedKind] === undefined && namedKind !== 'Array' ? namedKind : 'Object';
}

/** `true` when `key` is a field of `value` itself, and not one its prototype has. */
export function hasOwnKey(value: unknown, key: string | number): boolean {
  return isTraversable(value) && {}.hasOwnProperty.call(value, key);
}

/**
 * A shallow copy of a plain object with the prototype it had. Nearly every object is
 * an ordinary one, which a spread copies fastest; a dictionary made without a
 * prototype stays without one, so that `words['toString']` is still not there.
 */
export function copyFields(value: Record<string, unknown>): Record<string, unknown> {
  return value.constructor === Object
    ? { ...value }
    : ({ __proto__: Object.getPrototypeOf(value), ...value } as Record<string, unknown>);
}

/**
 * The position `key` names in a list: `'12'` and `12` are 12. Anything that is not
 * written the way a list writes its positions (`'length'`, `'01'`, `'1.5'`, `''`)
 * is a name, and gives -1.
 */
export function toItemIndex(key: string | number): number {
  const index = Number(key);
  return index >= 0 && index % 1 === 0 && String(index) === String(key) ? index : -1;
}

/**
 * What `enableMapsAndSets()` adds to the engine (`collections/index.ts`): nothing until it is
 * called, so an app that never calls it pays one comparison on the rare paths below,
 * and no call. Each is asked on the side of a branch that a plain object or list
 * never takes.
 */
export const collectionHooks: {
  /** What the pod of an entry (or of a Map's `size`) reads in a `Map` or a `Set`. */
  readEntry?: (collection: unknown, key: unknown) => unknown;
  /** `entry$.reset()`: puts the entry back as the initial `Map` had it, or takes it out. */
  resetEntry?: (entryNode: never, writeOrigin: unknown) => void;
  /**
   * `<Satellite.Each>` over a `Map` or a `Set`, set by the switch of
   * `rocket-state/collections/react` only: the list's component hands its render here,
   * which answers `undefined` for a pod it does not list (`useEntryRows`).
   */
  renderEntryRows?: (podNode: never, pod: object, rowRenderer: never) => unknown;
  /**
   * Persistence's walk to the place of a pod (`withValueFrom` in `persist.ts`), which
   * also steps into the entries of a `Map`, by key. (Asked only by an app that persists)
   */
  withEntriesFrom?: (target: unknown, source: unknown, node: never, isKept: boolean) => unknown;
  /**
   * The handler of every ref pod's `Proxy` (`refPod.ts`, which puts it here as it loads;
   * that of its read-only views has it as its prototype). The switch gives it a `get`
   * trap that answers for a ref pod of a `Map` or a `Set` first, whichever of the two
   * runs first (`collections/collectionRefTrap.ts`).
   */
  refPodHandler?: { get?: unknown; readonly isReadonlyView: boolean };
  /**
   * `pathStep` of `mcp/wire.ts`, which also writes the step from a `Map` or a `Set` to
   * the pod of an entry, its `size` or its `has(key)` (`.get("u1")`). (Asked only by
   * the DevTools bridge, `devtools/resolveEvent.ts`)
   */
  entryPathStep?: (key: unknown, parentValue: unknown, pathAfter: string) => string;
} = {};

/** Reads `parentValue[key]`, yielding `undefined` when the parent cannot hold children. */
export function readChildValue(parentValue: unknown, key: string | number): unknown {
  if (!isTraversable(parentValue)) {
    // (An entry of a `Map`, once `enableMapsAndSets()` was called; nothing otherwise)
    return collectionHooks.readEntry?.(parentValue, key);
  }
  const childValue = parentValue[key];
  // A key the value does not have reads what its prototype has under that name:
  // `constructor`, `toString`, a list's `map` (functions all), and `__proto__`, the
  // prototype itself. None of those is a value the pod holds. Asked only for those,
  // so that an ordinary read pays one `typeof` for it.
  if ((typeof childValue === 'function' || key === '__proto__') && !hasOwnKey(parentValue, key)) {
    return undefined;
  }
  return childValue;
}

/**
 * Returns a shallow copy of `parentValue` with one key replaced (copy-on-write step).
 * An empty slot (`null` / `undefined`) becomes an object. An atomic value (`Date`,
 * `Map`, a class instance, ...) has no keys to replace: writing one would silently
 * turn it into a plain object, so that is refused.
 */
export function copyWithChild(
  parentValue: unknown,
  key: string | number,
  childValue: unknown,
): unknown {
  let copy: Record<string, unknown> = {};
  if (Array.isArray(parentValue)) {
    copy = parentValue.slice() as unknown as Record<string, unknown>;
  } else if (isTraversable(parentValue)) {
    copy = copyFields(parentValue);
  } else if (parentValue != null) {
    throw new Error('Rocket State: atomic values have no child pods');
  }
  if (key === '__proto__') {
    defineProtoField(copy, childValue);
  } else {
    copy[key] = childValue;
  }
  return copy;
}

/**
 * Gives `target` a field called `__proto__`. `JSON.parse` makes such fields, and an
 * assignment would set the prototype of `target` with the value instead. (Asked for
 * by name where a field is written: a function called for every write costs a call.)
 */
export function defineProtoField(target: object, value: unknown): void {
  Object.defineProperty(target, '__proto__', {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * Deep-copies plain objects, arrays, and the `Map`, `Set` and `Date` values the language
 * made. Only used by `.snapshot()`. A class instance, an instance of a subclass of `Map`
 * among them, is in the copy as it is: nothing outside its class can copy it faithfully.
 *
 * `copies` holds the copy made of every object met so far. An object that is in the
 * value twice (a record that is also a key of a `Map`, say) is therefore one object
 * in the copy too, and a value that contains itself is copied once instead of
 * without end.
 */
export function cloneDeep<T>(value: T, copies: Map<unknown, unknown> = new Map()): T {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  const knownCopy = copies.get(value);
  if (knownCopy !== undefined) {
    return knownCopy as T;
  }
  const cloneInside = (inner: unknown): unknown => cloneDeep(inner, copies);
  // A `Map`, a `Set` or a `Date` the language made, of this realm or another, has a
  // prototype (that realm's `Map.prototype`) whose prototype is what a plain object's is.
  // An instance of a subclass has its class's prototype in between: it may hold private
  // fields, which nothing outside the class can copy, so it is kept as it is below
  const kind = isTraversable(Object.getPrototypeOf(value)) ? kindOf(value) : '';
  // Each copy is noted before it is filled, so that what it contains can point back
  // at it, and so that a value met a second time (a `Date` that is also the key of a
  // `Map`) is the same object in the copy too
  if (kind === 'Date') {
    const copy = new Date(value as unknown as Date);
    copies.set(value, copy);
    return copy as T;
  }
  if (kind === 'Map') {
    const copy = new Map<unknown, unknown>();
    copies.set(value, copy);
    (value as unknown as Map<unknown, unknown>).forEach((item, key) =>
      copy.set(cloneInside(key), cloneInside(item)),
    );
    return copy as T;
  }
  if (kind === 'Set') {
    const copy = new Set<unknown>();
    copies.set(value, copy);
    (value as unknown as Set<unknown>).forEach((item) => copy.add(cloneInside(item)));
    return copy as T;
  }
  if (!isTraversable(value)) {
    return value;
  }
  const fields = value as Record<string | symbol, unknown>;
  const copy: Record<string | symbol, unknown> = Array.isArray(value)
    ? []
    : Object.create(Object.getPrototypeOf(value) as object | null);
  copies.set(value, copy);
  // Every field of its own: those named by a symbol too, and a list's `length`, which
  // keeps a slot that holds nothing empty
  for (const key of Reflect.ownKeys(fields)) {
    const fieldCopy = cloneInside(fields[key]);
    if (key === '__proto__') {
      defineProtoField(copy, fieldCopy);
    } else {
      copy[key] = fieldCopy;
    }
  }
  return copy as T;
}
