/**
 * Rocket State — public type contracts.
 *
 * This file contains types only (no runtime code) and never imports React, so it
 * is safe to reference from every entry point: `rocket-state`, `rocket-state/react`,
 * `rocket-state/reducer`, `rocket-state/async`, and `rocket-state/devtools`.
 */

import type { Origin } from './origin';

// ============================================================================
// 1. Leaf values vs. traversable values
// ============================================================================

export type Primitive = string | number | boolean | bigint | symbol | null | undefined;

/**
 * Built-in objects that a pod stores as one indivisible value. They are never
 * exposed key-by-key as child pods; replace them with `.set()` to notify readers.
 */
export type AtomicObject =
  | Date
  | RegExp
  | Error
  // (A `Map` whose keys are objects has the shape of a `WeakMap`, and a `Set` of objects
  // that of a `WeakSet`: the `size` the weak ones lack tells them apart)
  | (WeakMap<object, unknown> & { readonly size?: never })
  | (WeakSet<object> & { readonly size?: never })
  | Promise<unknown>
  | ((...args: never[]) => unknown);

/** A value with no child pods: `pod$.someKey` does not exist for these. */
export type LeafValue = Primitive | AtomicObject;

/**
 * A `Map` or a `Set`: a pod of one has the members of a `Map` or a `Set`
 * (`users$.get('u1')`, `tags$.add('red')`) once `enableMapsAndSets()` is called, and
 * is one value, as a `Date` is, until then. (The types cannot know whether it was
 * called: they offer the members either way.)
 */
export type Collection = ReadonlyMap<unknown, unknown> | ReadonlySet<unknown>;

// ============================================================================
// 2. Callbacks & shared option shapes
// ============================================================================

/**
 * Decides whether a pod accepts a new value. Return `true` to apply the update
 * and notify readers, `false` to ignore it.
 * Default: `(nextValue, previousValue) => !Object.is(nextValue, previousValue)`.
 */
export type Comparator<T> = (nextValue: T, previousValue: T) => boolean;

/**
 * Used by `usePodValue()` to skip re-renders. Return `true` when both values should be
 * treated as equal (no re-render). Note this is the inverse of {@link Comparator}.
 */
export type EqualityComparator<T> = (nextValue: T, previousValue: T) => boolean;

export type ChangeListener<T> = (value: T, previousValue: T) => void;

/** Stops an `onChange()` subscription. Does nothing when it is already stopped. */
export type Unsubscribe = () => void;

/** Stops a `satellite()` (and runs its pending cleanup function). Does nothing when it is already stopped. */
export type Disconnect = () => void;

/**
 * What `satellite()` returns: the function that stops it, and the one that starts it
 * again. An array, so each can be given the name that fits where it is used:
 * `const [stopTicker, startTicker] = satellite(...)`. Starting runs the effect at
 * once; either function does nothing when called twice in a row.
 */
export type SatelliteControls = [disconnect: Disconnect, connect: () => void];

/**
 * What `.onChange()` returns: the function that stops listening, and the one that
 * listens again. A listener that is started again hears the changes made from then
 * on, not the ones it missed.
 */
export type ListenerControls = [unsubscribe: Unsubscribe, subscribe: () => void];

/**
 * What `liftoff()` returns when it is given a callback: the function that stops
 * waiting, and `land`, which arms it again so that it can fire once more (at once,
 * if the source is truthy at that moment). `land` does nothing while it still waits.
 */
export type LiftoffControls = [cancel: Disconnect, land: () => void];

/**
 * Label shown in Redux DevTools for a pod, satellite, listener, or hook.
 *
 * (Every option that may be left out may also be given as `undefined`, and is typed
 * so: under TypeScript's `exactOptionalPropertyTypes`, `{ identify: maybeLabel }`
 * would not compile otherwise.)
 */
export interface IdentifyOptions {
  identify?: string | undefined;
}

/**
 * Made by `origin('CheckoutButton')` and passed as the last argument of a write:
 * it says where the write came from, and Redux DevTools shows it.
 */
export type { Origin } from './origin';

// ============================================================================
// 3. Pod methods
// ============================================================================

export interface ReadonlyPodMethods<T> {
  /** Returns the current value and subscribes the active satellite / computed pod / hook. */
  get(): T;
  /** Returns the current value without subscribing anything. */
  peek(): T;
  /**
   * Calls `listener` after this pod (or any pod beneath it) changes. Changes made
   * inside one `launchPods()` are delivered as a single call.
   */
  onChange(listener: ChangeListener<T>, options?: IdentifyOptions): ListenerControls;
  /** Returns a deep copy of the current value, suitable for a later `.restore()`. */
  snapshot(): T;
}

export interface WritablePodMethods<T> extends ReadonlyPodMethods<T> {
  /** Replaces the value (or derives it from the previous one) if the comparator allows it. */
  set(nextValueOrUpdater: T | ((previousValue: T) => T), origin?: Origin): void;
  /** Rolls back to a value previously captured with `.snapshot()`. */
  restore(snapshot: T, origin?: Origin): void;
  /** Returns to the value the pod was created with. */
  reset(origin?: Origin): void;
  /** Loads externally sourced state (server-rendered payload, storage) in one notification. */
  hydrate(value: T, origin?: Origin): void;
  /** Returns a view with the same reactive reads and no mutation methods. */
  readonly(): ReadonlyPod<T>;
}

export interface ArrayPodMethods<Item> {
  /** Appends items and returns the new length. */
  push(...items: Item[]): number;
  /** The same, with an `origin(...)` after the last item. */
  push(...itemsThenOrigin: [...items: Item[], origin: Origin]): number;
  /** Removes every item matching the predicate and returns the removed items. */
  remove(shouldRemove: (item: Item, index: number) => boolean, origin?: Origin): Item[];
}

// ============================================================================
// 4. Recursive pod shapes
// ============================================================================

/**
 * When the parent value may be `null` / `undefined`, reading a child yields
 * `undefined` instead of throwing, so the child's value type gains `undefined`.
 */
export type ChildValue<Parent, Child> = [Parent] extends [NonNullable<Parent>]
  ? Child
  : Child | undefined;

/**
 * The names every pod answers with a method, whatever it holds. A field of the value
 * that has one of these names has no child pod (`state$.reset` is the method), so the
 * types do not offer one: read it from the value, `state$.get().reset`.
 */
export type ReservedPodNames =
  'get' | 'peek' | 'set' | 'onChange' | 'snapshot' | 'restore' | 'reset' | 'hydrate' | 'readonly';

/**
 * A field's name if the field has a child pod, and `never` if it has none: one named
 * like a pod's own method, or named by a symbol, which a pod does not look inside.
 *
 * `OwnNames` are the names one kind of pod adds to those of every pod (`isHydrated` on
 * a persisted pod, `dispatch` on a reducer pod), given where a value has a field of
 * that name (see {@link WhenFieldNamed}). The pod's own member wins there too, as it
 * does when the code runs, and the field is read from the value.
 */
export type ChildName<Key, OwnNames = never> = Exclude<Key, ReservedPodNames | OwnNames | symbol>;

export type ObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: Pod<
    ChildValue<T, NonNullable<T>[Key]>
  >;
};

export type ArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: Pod<Item>;
  readonly length: ReadonlyPod<number>;
};

/**
 * The same for a pod whose list may be `null` or `undefined`: while there is no list,
 * an item's pod and the `length` pod read `undefined`, and the types say so.
 */
export type NullableArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: Pod<Item | undefined>;
  readonly length: ReadonlyPod<number | undefined>;
};

/** The positions a tuple type names: `'0' | '1'` for `[number, string]`, none for `string[]`. */
export type TuplePositions<Tuple> = Extract<keyof Tuple, `${number}`>;

/**
 * Each position of a tuple with the type it has there: `pair$[0]` is a `Pod<number>`.
 * Of a tuple that may be `null` or `undefined`, the type there or `undefined`, as for
 * the field of an object that may be missing: `row$[0]` of `[sku: string, quantity:
 * number] | null` is a `Pod<string | undefined>`.
 */
export type TuplePodChildren<Tuple> = {
  readonly [Position in TuplePositions<NonNullable<Tuple>>]: Pod<
    ChildValue<Tuple, NonNullable<Tuple>[Position]>
  >;
};

// ----------------------------------------------------------------------------
// The members of a pod that holds a `Map` or a `Set` (`enableMapsAndSets()`)
// ----------------------------------------------------------------------------

/** The reads of a pod that holds a `Map`, besides `get()` and `peek()` of every pod. */
export interface MapPodReads<Key, Value> {
  /** Whether `key` is there. Tracked: a reader runs again when the key arrives or leaves. */
  has(key: Key): boolean;
  /** The number of entries. Tracked: a reader runs again when it changes. */
  readonly size: number;
  /** Tracked reads of the whole `Map`, as `get()` is: a reader runs again at any change. */
  keys(): IterableIterator<Key>;
  values(): IterableIterator<Value>;
  entries(): IterableIterator<[Key, Value]>;
  forEach(
    visit: (value: Value, key: Key, map: ReadonlyMap<Key, Value>) => void,
    thisArgument?: unknown,
  ): void;
  [Symbol.iterator](): IterableIterator<[Key, Value]>;
}

/** The members of the read-only pod of a `Map`: the reads, and a read-only pod per entry. */
export interface ReadonlyMapPodMembers<Key, Value> extends MapPodReads<Key, Value> {
  /** The pod of the entry `key`: the same pod every time (one for a key not there reads `undefined`). */
  get(key: Key): ReadonlyPod<Value>;
}

/** The members of the pod of a `Map`: the reads, a pod per entry, and the writes of a `Map`. */
export interface MapPodMembers<Key, Value> extends MapPodReads<Key, Value> {
  /**
   * The pod of the entry `key`: the same pod every time, to any depth
   * (`users$.get('u1').name`). One for a key that is not there reads `undefined`, and
   * writing it adds the key.
   */
  get(key: Key): Pod<Value>;
  /** Writes one entry, and returns the pod: `users$.set('u2', user)`. */
  set(key: Key, value: Value, origin?: Origin): this;
  /** Takes the entry out; `false` when it was not there. */
  delete(key: Key, origin?: Origin): boolean;
  clear(origin?: Origin): void;
}

/**
 * The members of the pod of a `Map` that may be `null` or `undefined`: its entries only.
 * (The other names stay what they are on any object that may be missing: `product$.size`
 * of `{ size: number } | null` is a field.) Writing an entry while there is no `Map`
 * makes one.
 */
export interface NullableMapPodMembers<Key, Value> {
  get(key: Key): Pod<Value | undefined>;
  set(key: Key, value: Value, origin?: Origin): this;
}

export interface ReadonlyNullableMapPodMembers<Key, Value> {
  get(key: Key): ReadonlyPod<Value | undefined>;
}

/** The members of the read-only pod of a `Set`. A `Set`'s members have no pod each. */
export interface ReadonlySetPodMembers<Item> {
  /** Whether `item` is there. Tracked: a reader runs again when it arrives or leaves. */
  has(item: Item): boolean;
  /** The number of members. Tracked: a reader runs again when it changes. */
  readonly size: number;
  /** Tracked reads of the whole `Set`, as `get()` is: a reader runs again at any change. */
  keys(): IterableIterator<Item>;
  values(): IterableIterator<Item>;
  entries(): IterableIterator<[Item, Item]>;
  forEach(
    visit: (item: Item, sameItem: Item, set: ReadonlySet<Item>) => void,
    thisArgument?: unknown,
  ): void;
  [Symbol.iterator](): IterableIterator<Item>;
}

/** The members of the pod of a `Set`: the reads, and the writes of a `Set`. */
export interface SetPodMembers<Item> extends ReadonlySetPodMembers<Item> {
  /** Adds `item`, and returns the pod. */
  add(item: Item, origin?: Origin): this;
  /** Takes `item` out; `false` when it was not there. */
  delete(item: Item, origin?: Origin): boolean;
  clear(origin?: Origin): void;
}

/**
 * The members of a writable pod holding `T`, all of whose kinds are a `Map`, a `Set` or
 * a value with no child pods. A `Map` or a `Set` together with another kind of value
 * (`Map | 'loading'`) is one value, as before.
 */
export type CollectionPodMembers<T> =
  NonNullable<T> extends ReadonlyMap<infer Key, infer Value>
    ? [Extract<T, null | undefined>] extends [never]
      ? MapPodMembers<Key, Value>
      : NullableMapPodMembers<Key, Value>
    : NonNullable<T> extends ReadonlySet<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? SetPodMembers<Item>
        : unknown
      : unknown;

/** The same for a read-only pod holding `T`. */
export type ReadonlyCollectionPodMembers<T> =
  NonNullable<T> extends ReadonlyMap<infer Key, infer Value>
    ? [Extract<T, null | undefined>] extends [never]
      ? ReadonlyMapPodMembers<Key, Value>
      : ReadonlyNullableMapPodMembers<Key, Value>
    : NonNullable<T> extends ReadonlySet<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ReadonlySetPodMembers<Item>
        : unknown
      : unknown;

/** Child pods reachable from a writable pod holding `T` (none for leaf values). */
export type PodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : // (After the leaf check: asked first, a `Map` branch made `pod(any)` a `Map` pod)
    [T] extends [LeafValue | Collection]
    ? CollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ArrayPodChildren<Item> & TuplePodChildren<T>
        : NullableArrayPodChildren<Item> & TuplePodChildren<T>
      : ObjectPodChildren<T, OwnNames>;

export type ReadonlyObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: ReadonlyPod<
    ChildValue<T, NonNullable<T>[Key]>
  >;
};

export type ReadonlyArrayPodChildren<Item> = {
  readonly [index: number]: ReadonlyPod<Item>;
  readonly length: ReadonlyPod<number>;
};

export type ReadonlyNullableArrayPodChildren<Item> = {
  readonly [index: number]: ReadonlyPod<Item | undefined>;
  readonly length: ReadonlyPod<number | undefined>;
};

export type ReadonlyTuplePodChildren<Tuple> = {
  readonly [Position in TuplePositions<NonNullable<Tuple>>]: ReadonlyPod<
    ChildValue<Tuple, NonNullable<Tuple>[Position]>
  >;
};

/** Child pods reachable from a read-only pod holding `T` (none for leaf values). */
export type ReadonlyPodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : [T] extends [LeafValue | Collection]
    ? ReadonlyCollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ReadonlyArrayPodChildren<Item> & ReadonlyTuplePodChildren<T>
        : ReadonlyNullableArrayPodChildren<Item> & ReadonlyTuplePodChildren<T>
      : ReadonlyObjectPodChildren<T, OwnNames>;

/** A writable reactive value. Objects and arrays expose each key as a child pod. */
export type Pod<T> = WritablePodMethods<T> & PodChildren<T>;

/** A reactive value that can be read and observed but not mutated. */
export type ReadonlyPod<T> = ReadonlyPodMethods<T> & ReadonlyPodChildren<T>;

/**
 * A lazy, memoized pod derived from other pods via `pod(() => ...)`. Each key of an
 * object or array it holds is a computed pod of its own (`summary$.total`), which
 * wakes its readers only when that key's value changes.
 */
export type ComputedPod<T> = ReadonlyPod<T>;

/**
 * A pod created with the `persist` option. `isHydrated` comes first, so that it is the
 * pod's own also when the value has a field of that name (read that one from the
 * value): `settings$.isHydrated.get()` is a `boolean`, as it is when the code runs.
 */
export type PersistedPod<T> = {
  /** `false` until the stored value has been loaded (only observable with async storage). */
  readonly isHydrated: ReadonlyPod<boolean>;
} & Pod<T>;

/**
 * `unknown` when the value `T` (or a member of it, when it is a union) has a field
 * called `Name`, and {@link OnlyForFieldNamed} otherwise, which nothing passed to a pod
 * has. It is asked by the first overload of `pod()` with `persist` (`Name` is
 * `isHydrated`) and of `reducerPod()` (`dispatch`): only such a value takes that
 * overload, whose type has no child pod for the field. It is never `unknown` for `any`,
 * nor for a generic `T`, where it is left unworked: generic code takes the ordinary
 * overload, and keeps a `Pod<T>` / `ReadonlyPod<State>`.
 */
export type WhenFieldNamed<T, Name extends PropertyKey> = 0 extends 1 & T
  ? OnlyForFieldNamed<Name>
  : T extends unknown
    ? Name extends keyof T
      ? unknown
      : OnlyForFieldNamed<Name>
    : never;

/** `unknown`, and {@link NotForAny} for `any`, which an overload that is not for it asks. */
export type UnlessAny<T> = 0 extends 1 & T ? NotForAny : unknown;

/** What an argument lacks where an overload is not for `any`. */
export interface NotForAny {
  readonly 'an overload for a value that is not any': true;
}

/**
 * What an argument of the first overload of `pod()` / `reducerPod()` lacks when the value
 * has no field called `Name`: TypeScript names it when no overload fits the call.
 */
export interface OnlyForFieldNamed<Name extends PropertyKey> {
  readonly 'an overload for a value with a field named': Name;
}

/**
 * The methods of a persisted pod whose value has a field called `isHydrated`, and the
 * flag: the pod's own `isHydrated` wins over the field, as it does when the code runs.
 */
export interface StrictPersistedPodMethods<T> extends Omit<WritablePodMethods<T>, 'readonly'> {
  /** `false` until the stored value has been loaded (only observable with async storage). */
  readonly isHydrated: ReadonlyPod<boolean>;
  /** Returns a view with the same reactive reads, `isHydrated`, and no mutation methods. */
  readonly(): StrictReadonlyPersistedPod<T>;
}

/**
 * A persisted pod whose value has a field called `isHydrated`: that field has no child
 * pod (read it from the value, `.get().isHydrated`), and `isHydrated` is the flag.
 */
export type StrictPersistedPod<T> = StrictPersistedPodMethods<T> & PodChildren<T, 'isHydrated'>;

/** The `.readonly()` view of a {@link StrictPersistedPod}, which has the flag too. */
export type StrictReadonlyPersistedPod<T> = ReadonlyPodMethods<T> & {
  readonly isHydrated: ReadonlyPod<boolean>;
} & ReadonlyPodChildren<T, 'isHydrated'>;

// ============================================================================
// 4b. Ref pods: every method of a pod but `.get()`
// ============================================================================

/**
 * The reads of a ref pod. It has no `.get()`, the one read that subscribes: a ref pod is
 * read with `.peek()`, so reading one, in a render, a satellite or a computed pod, never
 * makes it a dependency. `.onChange()` stays: a listener is asked for, not read into.
 */
export type ReadonlyRefPodMethods<T> = Omit<ReadonlyPodMethods<T>, 'get'>;

/** The methods of a ref pod: those of a writable pod, but `.get()`. */
export interface RefPodMethods<T> extends Omit<WritablePodMethods<T>, 'get' | 'readonly'> {
  /** Returns a view with the same reads (no `.get()` either) and no mutation methods. */
  readonly(): ReadonlyRefPod<T>;
}

export type RefObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: RefPod<
    ChildValue<T, NonNullable<T>[Key]>
  >;
};

export type RefArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: RefPod<Item>;
  readonly length: ReadonlyRefPod<number>;
};

export type RefNullableArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: RefPod<Item | undefined>;
  readonly length: ReadonlyRefPod<number | undefined>;
};

export type RefTuplePodChildren<Tuple> = {
  readonly [Position in TuplePositions<NonNullable<Tuple>>]: RefPod<
    ChildValue<Tuple, NonNullable<Tuple>[Position]>
  >;
};

/**
 * The reads of a ref pod that holds a `Map`, besides `peek()`: none of them makes the pod
 * a dependency, as `peek()` does not (`enableMapsAndSets()`). A ref pod has no `get`, so
 * a `Map` in one has no pod per entry.
 */
export interface RefMapPodReads<Key, Value> {
  /** Whether `key` is there. Untracked. */
  has(key: Key): boolean;
  /** The number of entries. Untracked. */
  readonly size: number;
  /** Untracked reads of the whole `Map`, as `peek()` is. */
  keys(): IterableIterator<Key>;
  values(): IterableIterator<Value>;
  entries(): IterableIterator<[Key, Value]>;
  forEach(
    visit: (value: Value, key: Key, map: ReadonlyMap<Key, Value>) => void,
    thisArgument?: unknown,
  ): void;
  [Symbol.iterator](): IterableIterator<[Key, Value]>;
}

/** The members of a ref pod that holds a `Map`: the untracked reads, and the writes of a `Map`. */
export interface RefMapPodMembers<Key, Value> extends RefMapPodReads<Key, Value> {
  /** Writes one entry, and returns the pod: `handlers$.set('save', onSave)`. */
  set(key: Key, value: Value, origin?: Origin): this;
  /** Takes the entry out; `false` when it was not there. */
  delete(key: Key, origin?: Origin): boolean;
  clear(origin?: Origin): void;
}

/** The members of a ref pod of a `Map` that may be `null` or `undefined`: writing an entry makes one. */
export interface RefNullableMapPodMembers<Key, Value> {
  set(key: Key, value: Value, origin?: Origin): this;
}

/** The reads of a ref pod that holds a `Set`, besides `peek()`. Untracked, as `peek()` is. */
export interface ReadonlyRefSetPodMembers<Item> {
  /** Whether `item` is there. Untracked. */
  has(item: Item): boolean;
  /** The number of members. Untracked. */
  readonly size: number;
  keys(): IterableIterator<Item>;
  values(): IterableIterator<Item>;
  entries(): IterableIterator<[Item, Item]>;
  forEach(
    visit: (item: Item, sameItem: Item, set: ReadonlySet<Item>) => void,
    thisArgument?: unknown,
  ): void;
  [Symbol.iterator](): IterableIterator<Item>;
}

/** The members of a ref pod that holds a `Set`: the untracked reads, and the writes of a `Set`. */
export interface RefSetPodMembers<Item> extends ReadonlyRefSetPodMembers<Item> {
  /** Adds `item`, and returns the pod. */
  add(item: Item, origin?: Origin): this;
  /** Takes `item` out; `false` when it was not there. */
  delete(item: Item, origin?: Origin): boolean;
  clear(origin?: Origin): void;
}

/** The members of a ref pod holding `T`, all of whose kinds are a `Map`, a `Set` or a leaf. */
export type RefCollectionPodMembers<T> =
  NonNullable<T> extends ReadonlyMap<infer Key, infer Value>
    ? [Extract<T, null | undefined>] extends [never]
      ? RefMapPodMembers<Key, Value>
      : RefNullableMapPodMembers<Key, Value>
    : NonNullable<T> extends ReadonlySet<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? RefSetPodMembers<Item>
        : unknown
      : unknown;

/** The same for the read-only view of a ref pod holding `T`. */
export type ReadonlyRefCollectionPodMembers<T> =
  NonNullable<T> extends ReadonlyMap<infer Key, infer Value>
    ? [Extract<T, null | undefined>] extends [never]
      ? RefMapPodReads<Key, Value>
      : unknown
    : NonNullable<T> extends ReadonlySet<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ReadonlyRefSetPodMembers<Item>
        : unknown
      : unknown;

/**
 * Child pods reachable from a ref pod holding `T`: ref pods, every one of them. A ref
 * pod of a `Map` or a `Set` has the members of one instead, with untracked reads and no
 * pod per entry (`enableMapsAndSets()`).
 */
export type RefPodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : [T] extends [LeafValue | Collection]
    ? RefCollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? RefArrayPodChildren<Item> & RefTuplePodChildren<T>
        : RefNullableArrayPodChildren<Item> & RefTuplePodChildren<T>
      : RefObjectPodChildren<T, OwnNames>;

export type ReadonlyRefObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: ReadonlyRefPod<
    ChildValue<T, NonNullable<T>[Key]>
  >;
};

export type ReadonlyRefArrayPodChildren<Item> = {
  readonly [index: number]: ReadonlyRefPod<Item>;
  readonly length: ReadonlyRefPod<number>;
};

export type ReadonlyRefNullableArrayPodChildren<Item> = {
  readonly [index: number]: ReadonlyRefPod<Item | undefined>;
  readonly length: ReadonlyRefPod<number | undefined>;
};

export type ReadonlyRefTuplePodChildren<Tuple> = {
  readonly [Position in TuplePositions<NonNullable<Tuple>>]: ReadonlyRefPod<
    ChildValue<Tuple, NonNullable<Tuple>[Position]>
  >;
};

/** Child pods reachable from the read-only view of a ref pod holding `T`. */
export type ReadonlyRefPodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : [T] extends [LeafValue | Collection]
    ? ReadonlyRefCollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ReadonlyRefArrayPodChildren<Item> & ReadonlyRefTuplePodChildren<T>
        : ReadonlyRefNullableArrayPodChildren<Item> & ReadonlyRefTuplePodChildren<T>
      : ReadonlyRefObjectPodChildren<T, OwnNames>;

/**
 * A pod used like a ref (`refPod()`, `useRefPod()`): written like any pod, read with
 * `.peek()` alone. Having no `.get()`, it is no {@link Pod} and no {@link PodSource}:
 * `usePodValue()`, `<Satellite>`, `<Satellite.Each>` and `liftoff()` do not take it.
 */
export type RefPod<T> = RefPodMethods<T> & RefPodChildren<T>;

/** The `.readonly()` view of a {@link RefPod}: `.peek()`, `.onChange()`, `.snapshot()`. */
export type ReadonlyRefPod<T> = ReadonlyRefPodMethods<T> & ReadonlyRefPodChildren<T>;

/** A ref pod created with the `persist` option. `isHydrated` is a pod like any other. */
export type PersistedRefPod<T> = {
  /** `false` until the stored value has been loaded (only observable with async storage). */
  readonly isHydrated: ReadonlyPod<boolean>;
} & RefPod<T>;

/** The methods of a persisted ref pod whose value has a field called `isHydrated`, and the flag. */
export interface StrictPersistedRefPodMethods<T> extends Omit<RefPodMethods<T>, 'readonly'> {
  /** `false` until the stored value has been loaded (only observable with async storage). */
  readonly isHydrated: ReadonlyPod<boolean>;
  /** Returns a view with the same reads, `isHydrated`, and no mutation methods. */
  readonly(): StrictReadonlyPersistedRefPod<T>;
}

/**
 * A persisted ref pod whose value has a field called `isHydrated`: that field has no
 * child pod (read it from the value, `.peek().isHydrated`), and `isHydrated` is the flag.
 */
export type StrictPersistedRefPod<T> = StrictPersistedRefPodMethods<T> &
  RefPodChildren<T, 'isHydrated'>;

/** The `.readonly()` view of a {@link StrictPersistedRefPod}, which has the flag too. */
export type StrictReadonlyPersistedRefPod<T> = ReadonlyRefPodMethods<T> & {
  readonly isHydrated: ReadonlyPod<boolean>;
} & ReadonlyRefPodChildren<T, 'isHydrated'>;

// ============================================================================
// 5. pod() options & persistence
// ============================================================================

/**
 * Storage backend for `persist({ key, storage })`. `localStorage`, `sessionStorage`,
 * and React Native `AsyncStorage` satisfy this interface as-is. `getItem` may return
 * the stored string directly or a Promise of it.
 */
export interface StorageAdapter {
  getItem(key: string): string | null | undefined | Promise<string | null | undefined>;
  setItem(key: string, value: string): unknown;
  removeItem?(key: string): unknown;
}

/** What `persist()` is given besides a key alone: the key, and the storage (`localStorage` when none is given). */
export interface PersistSettings {
  key: string;
  storage?: StorageAdapter | undefined;
}

/**
 * What `persist()` returns: `pod(cart, { persist: persist('cart') })`. A key or an
 * object as such is not one (the option took those until 2026-11-30).
 */
export interface PersistOption {
  /**
   * Tells the type apart from a key or an object with a `key`, and says what to write
   * instead where one is given. It exists in the types alone, and is public there on
   * purpose: a private member would make the `PersistOption` of the ES module types and
   * the one of the CommonJS types two types (see `Origin`).
   */
  readonly "made by persist(): pod(value, { persist: persist('key') })": true;
}

export interface PodOptions<T> extends IdentifyOptions {
  shouldUpdate?: Comparator<T> | undefined;
  /**
   * Keeps the pod in storage: `persist: persist('cart')`, or
   * `persist: persist({ key: 'cart', storage: AsyncStorage })`. The pod gains `isHydrated`.
   */
  persist?: PersistOption | undefined;
  /**
   * Set to `false` to exclude this pod from a bare `restorePods()` call.
   * `usePod()` does this for component-scoped pods. Default: `true`.
   */
  restorable?: boolean | undefined;
}

/** The options of a pod kept in storage: `persist` is given, made by `persist()`. */
export interface PersistedPodOptions<T> extends PodOptions<T> {
  persist: PersistOption;
}

export interface ComputedPodOptions<T> extends IdentifyOptions {
  shouldUpdate?: Comparator<T> | undefined;
}

// ============================================================================
// 6. satellite(), liftoff() & restorePods()
// ============================================================================

export type SatelliteCleanup = () => void;

/** Runs immediately, re-runs when a pod it read changes, and may return a cleanup function. */
export type SatelliteEffect = () => void | SatelliteCleanup;

export type SatelliteOptions = IdentifyOptions;

export type LiftoffOptions = IdentifyOptions;

/** Anything reactive that yields a value: a pod, or a selector function reading pods. */
export type PodSource<T> = ReadonlyPodMethods<T> | (() => T);

export type Truthy<T> = Exclude<T, false | 0 | 0n | '' | null | undefined>;

/**
 * Anything `restorePods()` accepts in `only` / `except`: a writable pod, a child
 * pod, a `.readonly()` view, a `reducerPod`, or an `asyncPod`'s `state`.
 */
export interface RestorablePod {
  // (The reads every pod has, and little else has all three of: an object that is
  // not a pod is then a compile error, where it used to fail when the app ran)
  get(): unknown;
  peek(): unknown;
  snapshot(): unknown;
}

/**
 * A ref pod (or its `.readonly()` view), which `restorePods()` accepts too. It has no
 * `get()`: `onChange()` takes its place among the three methods every pod has.
 */
export interface RestorableRefPod {
  peek(): unknown;
  onChange(listener: never, options?: never): unknown;
  snapshot(): unknown;
}

/** `only` and `except` are mutually exclusive. */
export type RestorePodsOptions =
  | { only: ReadonlyArray<RestorablePod | RestorableRefPod>; except?: never }
  | { except: ReadonlyArray<RestorablePod | RestorableRefPod>; only?: never };

// ============================================================================
// 7. rocket-state/react
// ============================================================================

export interface UsePodValueOptions<T> extends IdentifyOptions {
  /** Return `true` to keep the previously rendered value (skip the re-render). */
  isEqual?: EqualityComparator<T> | undefined;
}

/** Options of `useSyncedPod()`. Both are optional and can be combined. */
export interface SyncedPodOptions<T> extends IdentifyOptions {
  /**
   * Return `false` to keep the pod's current value when React hands over a new
   * one (a structurally equal object, say). The function of the latest render is used.
   */
  shouldUpdate?: Comparator<T> | undefined;
}

// ============================================================================
// 8. rocket-state/reducer
// ============================================================================

export type Reducer<State, Action> = (state: State, action: Action) => State;

/**
 * `T`, in a place TypeScript is not to work `T` out from: the argument is checked
 * against the type another argument gave. (`NoInfer`, for the versions of TypeScript
 * that do not have it yet.)
 */
export type NotInferred<T> = [T][T extends unknown ? 0 : never];

/** Observes every dispatched action after the next state has been committed. */
export type ReducerMiddleware<State, Action> = (
  action: Action,
  previousState: State,
  nextState: State,
) => void;

export interface ReducerPodOptions<State, Action> extends IdentifyOptions {
  /** Report each dispatched action to Redux DevTools (when the bridge is enabled). */
  devtools?: boolean | undefined;
  middleware?: ReadonlyArray<ReducerMiddleware<State, Action>> | undefined;
}

/** The `type` field of every action in a union: `'INCREMENT' | 'SET'`. */
export type ActionTypeName<Action> = Action extends { type: infer Name extends string }
  ? Name
  : never;

/**
 * What a dispatch callback receives: every action type under its own name, so
 * `type.SET` is the string `'SET'`. Nothing has to be declared or imported.
 */
export type ActionTypes<Action> = {
  readonly [Name in ActionTypeName<Action>]: Name;
};

/** Builds the action to dispatch: `(type) => ({ type: type.SET, value: 1 })`. */
export type ActionCreator<Action, Created extends Action = Action> = (
  type: ActionTypes<Action>,
) => Created;

/** The members of the action union whose `type` is `Name`. */
export type ActionNamed<Action, Name> = Extract<Action, { type: Name }>;

/**
 * The member of the action union that `Created` is an instance of, found by its `type`.
 * A reducer whose actions are not told apart by a literal `type` (Redux's own
 * `UnknownAction`: any string, any other field) has no such member; every action it
 * accepts is then measured against the whole type.
 */
export type MatchingAction<Action, Created> = Created extends { type: infer Name }
  ? [ActionNamed<Action, Name>] extends [never]
    ? Action
    : ActionNamed<Action, Name>
  : Action;

/** Every field name used anywhere in a union (`keyof` alone gives only the shared ones). */
export type FieldNames<Union> = Union extends unknown ? keyof Union : never;

/**
 * The fields of `Created` that its action does not declare. Asked of each member of
 * `Created` by itself (`keyof` a union names only what all its members share).
 */
export type UndeclaredFields<Action, Created> = Created extends unknown
  ? Exclude<keyof Created, FieldNames<MatchingAction<Action, Created>>>
  : never;

/**
 * Nothing at all (`unknown`) while `Created` has only fields its action declares, and
 * otherwise an object no function is: `{ type: type.INCREMENT, value: 1 }` is then an
 * error that names `value`, when `INCREMENT` has no `value`. TypeScript does not check
 * a callback's result for extra fields by itself.
 *
 * It is laid over the callback's type and not over its result, because a result type
 * that mentions `Created` twice makes TypeScript widen `'dark'` to `string` before it
 * compares it with the action.
 */
export type ExactAction<Action, Created> = [Action] extends [Created]
  ? // (The whole action type, as a helper that is generic over its action passes on)
    unknown
  : [Created] extends [never]
    ? // (A function that only throws returns no action at all)
      unknown
    : [UndeclaredFields<Action, Created>] extends [never]
      ? unknown
      : { 'a field this action does not have': UndeclaredFields<Action, Created> };

/** The method a reducer pod has besides the reads. */
export interface DispatchMethod<Action> {
  /**
   * Runs the reducer with the action the callback returns. An `origin(...)` as the
   * second argument says where the dispatch came from.
   */
  dispatch<Created extends Action>(
    createAction: ActionCreator<Action, Created> & ExactAction<Action, Created>,
    origin?: Origin,
  ): void;
}

export type ReducerPod<State, Action> = ReadonlyPod<State> & DispatchMethod<Action>;

/**
 * A reducer pod whose state has a field called `dispatch`: that field has no child pod
 * (read it from the value, `.get().dispatch`), and `dispatch` is the method.
 */
export type StrictReducerPod<State, Action> = ReadonlyPodMethods<State> &
  ReadonlyPodChildren<State, 'dispatch'> &
  DispatchMethod<Action>;

// ============================================================================
// 9. rocket-state/async
// ============================================================================

export type AsyncFetcher<Data, Args extends ReadonlyArray<unknown>> = (
  ...args: Args
) => Promise<Data>;

export interface AsyncPodOptions<
  Data,
  Args extends ReadonlyArray<unknown>,
> extends IdentifyOptions {
  /**
   * When provided, the first fetch starts immediately with these arguments.
   * They are also what `.refetch()` repeats until `.fetch()` changes them.
   */
  initialArgs?: Args | undefined;
  /** Value of `data` before the first fetch resolves. */
  initialData?: Data | undefined;
}

export interface AsyncPodState<Data> {
  data: Data | undefined;
  error: unknown;
  isLoading: boolean;
  isReady: boolean;
}

export interface AsyncPod<Data, Args extends ReadonlyArray<unknown>> {
  /** All four fields as one read-only pod (also what `restorePods({ only / except })` accepts). */
  readonly state: ReadonlyPod<AsyncPodState<Data>>;
  readonly data: ReadonlyPod<Data | undefined>;
  /** The rejection reason of the latest fetch, or `undefined`. */
  readonly error: ReadonlyPod<unknown>;
  readonly isLoading: ReadonlyPod<boolean>;
  /** `true` once a fetch has resolved successfully at least once. */
  readonly isReady: ReadonlyPod<boolean>;
  /**
   * Starts a fetch with new arguments and remembers them. Arguments are replaced
   * by position: `undefined`, or an argument left out at the end, keeps the value
   * remembered for that position. The returned promise never rejects; it resolves
   * once this request settles or is cancelled.
   */
  fetch(...args: Partial<Args>): Promise<void>;
  /** The same, with an `origin(...)` after the last argument given. */
  fetch(...argsThenOrigin: ArgumentsThenOrigin<Required<Args>>): Promise<void>;
  /**
   * Starts a fetch with the remembered arguments (`initialArgs`, or those of the
   * latest `.fetch()`). The returned promise never rejects. If a newer request
   * starts first, this response is discarded.
   */
  refetch(origin?: Origin): Promise<void>;
  /** Stops waiting for the request in flight. `data` and `error` keep their values. */
  cancel(origin?: Origin): void;
}

/**
 * Every way to give some leading arguments of a fetcher and then an origin:
 * `[Origin]`, `[first, Origin]`, `[first, second, Origin]`, ... A position may be
 * `undefined`, which keeps the value remembered for it.
 */
export type ArgumentsThenOrigin<
  Remaining extends ReadonlyArray<unknown>,
  Given extends ReadonlyArray<unknown> = [],
> =
  | [...given: Given, origin: Origin]
  | (Remaining extends readonly [infer Next, ...infer Rest]
      ? ArgumentsThenOrigin<Rest, [...Given, Next | undefined]>
      : number extends Remaining['length']
        ? // A fetcher that takes any number of arguments at the end: `(term, ...tags)`
          [...given: Given, ...rest: Array<Remaining[number] | undefined>, origin: Origin]
        : never);

/**
 * Why a request's cancel function is being called. Exactly one flag is `true`,
 * so a fetcher can decide per case: `if (!reason.replaced) controller.abort()`.
 */
export interface CancelReason {
  /** A newer `.fetch()` or `.refetch()` took over. */
  readonly replaced: boolean;
  /** `.cancel()` was called. */
  readonly cancelled: boolean;
  /** `restorePods()` reset the pod. */
  readonly reset: boolean;
  /** The component that owns the pod (`useAsyncPod`) unmounted. */
  readonly unmounted: boolean;
}

/** What a fetcher registers with `onCancel()`. */
export type CancelRequest = (reason: CancelReason) => void;

// ============================================================================
// 10. rocket-state/devtools
// ============================================================================

/**
 * The API that created the thing being reported. It is the first half of the
 * action type shown in Redux DevTools: `usePod/<identify>`.
 */
export type InstrumentationSource =
  | 'pod'
  | 'computedPod'
  | 'usePod'
  | 'refPod'
  | 'useRefPod'
  | 'useSyncedPod'
  | 'reducerPod'
  | 'asyncPod'
  | 'useReducerPod'
  | 'useAsyncPod'
  | 'satellite'
  | 'useSatellite'
  | 'liftoff'
  | 'onChange'
  | 'usePodValue'
  | 'Satellite'
  | 'broadcast'
  /**
   * Something that threw and belongs to no label: `identify` says what kind
   * (`uncaught`, `unhandled rejection`, `mobx reaction`), and `error` what it was.
   */
  | 'error'
  | AdapterSource;

/**
 * The state of another library, reported by an adapter (`rocket-state/adapters/...`):
 * the library the store belongs to, the React hook that holds the value, or `store` for
 * any store handed over with a `subscribe` and a `getSnapshot` (`reportStore()`).
 */
export type AdapterSource =
  | 'redux'
  | 'zustand'
  | 'mobx'
  | 'valtio'
  | 'jotai'
  | 'recoil'
  | 'legend'
  | 'xstate'
  | 'xstateStore'
  | 'useState'
  | 'useReducer'
  | 'useMemo'
  | 'useActionState'
  | 'useOptimistic'
  | 'useReport'
  | 'tanstackQuery'
  | 'store';

/**
 * What the DevTools bridge reports — only for things created with `{ identify }`,
 * and only while the bridge is enabled.
 */
export interface InstrumentationEvent {
  source: InstrumentationSource;
  /** The label given with `{ identify }`; for a `broadcast()`, its name. */
  identify: string;
  /** The new pod value / selected value (absent for satellite runs and broadcasts). */
  value?: unknown;
  /**
   * The dispatched action for a reducer pod; `{ status, args }` for an async pod; the
   * payload of a `broadcast()` (absent when none was given).
   */
  action?: unknown;
  /**
   * For a reaction: the pods it had read that changed, each written as the label
   * of its root pod plus the path inside it (`Cart.items`). Empty on a first run.
   * A pod without a label is written `(unlabelled pod)`.
   */
  triggeredBy?: ReadonlyArray<string>;
  /**
   * For a write and a `broadcast()`: where it came from. The name given with
   * `origin(...)`, or the labelled reaction that made it (`satellite/Recalculate total`).
   */
  origin?: string;
  /**
   * For a report an adapter stopped: the label holds nothing any more. Sent once, with
   * no `value`, and the server shows the label no more until something reports it again.
   */
  ended?: true;
  /**
   * Something threw: `"<name>: <message>"`, never the stack or the error itself. On an
   * event of a label (no `value`), that store's action failed, with `action` the one it
   * was given; on an event of the source `error`, `identify` says what kind of error.
   */
  error?: string;
  /**
   * For a report of a store's state: the state is the very object it was before the
   * action (or holds the very same top-level values). If its content changed all the
   * same, it was changed in place, and a subscriber that compares the object missed it.
   */
  sameObject?: true;
}

/** What every form of the `mcp` option may hold. */
export interface McpConnectionOptions {
  /** The port `npx rocket-state mcp` listens on. Default: `7717`. */
  port?: number | undefined;
  /** The machine that server runs on, as the app reaches it. Default: `"127.0.0.1"`. */
  host?: string | undefined;
  /** How many events the server keeps before it drops the oldest. Default: `100`. */
  lru?: number | undefined;
  /**
   * The keys whose values never leave the app. The value of a field, of a `Map` entry or
   * of a `FormData` field whose key matches is sent as `{ "__type": "Redacted" }`,
   * whatever it holds: in the state, in an action and in a `broadcast()` payload. A
   * string matches every key it is part of, in any case, and a `_` or `-` in it matches
   * either one or none (`'api_key'` matches `apiKey` and `x-api-key`); a `RegExp` is
   * tested against the key, in any case.
   *
   * Default: `defaultRedactedKeys` (passwords, secrets, credentials, `Authorization`, API
   * and private keys, JWTs, card numbers and their security codes, keys that end in
   * `token`, cookies). A list replaces it:
   * `[...defaultRedactedKeys, 'iban']` adds to it, and `false` sends every value.
   *
   * A guard by the name of a key, not a guarantee: a secret under another name, or inside
   * a string (a URL, a request body), is sent as it is. Labels, paths and the names of
   * events are never redacted.
   */
  redact?: false | ReadonlyArray<string | RegExp> | undefined;
}

/**
 * Sends what the bridge reports to the MCP server started with `npx rocket-state mcp`,
 * where an LLM reads it. `only` and `except` take `identify` labels and origin names and
 * decide what is sent; give one of them or neither, never both.
 */
export type McpOptions = McpConnectionOptions &
  (
    | { only?: ReadonlyArray<string>; except?: undefined }
    | { except?: ReadonlyArray<string>; only?: undefined }
  );

export interface ReduxDevToolsOptions {
  /** Instance name shown in the Redux DevTools extension. Default: `"Rocket State"`. */
  name?: string | undefined;
  /** Also send every report to the MCP server. Works without the browser extension. */
  mcp?: McpOptions | undefined;
}

/**
 * What `rocketStateMcp.enable()` takes: where the MCP server is, what is sent to it
 * (`only` or `except`, which take `identify` labels), and the session's name.
 */
export type McpSessionOptions = McpOptions & {
  /** The name the MCP server shows for the session. Default: `"Rocket State"`. */
  name?: string | undefined;
};

/**
 * The switch of an app that keeps its state in other libraries and reports it through
 * adapters (`rocket-state/adapters`). An app that has pods as well uses
 * `rocketStateReduxDevTools.enable({ mcp })`, which the adapters report to just the same.
 */
export interface RocketStateMcp {
  /**
   * Starts reporting to the MCP server (`npx rocket-state mcp`). Does nothing when a
   * session is already on: one the DevTools bridge started is joined, and ends when the
   * bridge is disabled, not when this switch is.
   */
  enable(options?: McpSessionOptions): void;
  /** Ends the session this switch started. One the DevTools bridge started is left on. */
  disable(): void;
  /** `true` while a session is on, whichever switch started it. */
  isEnabled(): boolean;
}

export interface RocketStateReduxDevTools {
  /**
   * Connects to the Redux DevTools extension, and to the MCP server when `mcp` is
   * given. A no-op when there is neither an extension nor an `mcp` option.
   */
  enable(options?: ReduxDevToolsOptions): void;
  disable(): void;
  isEnabled(): boolean;
}
