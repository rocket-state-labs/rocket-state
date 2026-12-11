---
title: Types
description: Every exported type of Rocket State, grouped, with its definition.
---

# Types

Every public type is exported from `rocket-state`. The subpath entries re-export the ones they use,
and `rocket-state/react` adds the types of the `Satellite` components.

This page is the index, and holds the definitions that are on no other page: the shapes of a pod,
its methods and its options. A type that belongs to one API is defined on that API's reference
page, and listed here with a link. Every definition is copied from the source, and a script
compares them with the published types.

```ts
import type { Pod, ReadonlyPod, ComputedPod, PodOptions, StorageAdapter } from 'rocket-state';
```

<TypeFlowDiagram />

| Group | Types |
| :-- | :-- |
| [Values](#values) | `Primitive`, `AtomicObject`, `LeafValue`, `Collection`, `Truthy` |
| [Callbacks and shared options](#callbacks) | `Comparator`, `EqualityComparator`, `ChangeListener`, `Unsubscribe`, `Disconnect`, `SatelliteControls`, `ListenerControls`, `LiftoffControls`, `IdentifyOptions` |
| [Pod methods](#pod-methods) | `ReadonlyPodMethods`, `WritablePodMethods`, `ArrayPodMethods` |
| [Pod shapes](#pod-shapes) | `Pod`, `ReadonlyPod`, `ComputedPod`, `PersistedPod`, `StrictPersistedPod`, `StrictPersistedPodMethods`, `StrictReadonlyPersistedPod`, `WhenFieldNamed`, `OnlyForFieldNamed`, `UnlessAny`, `NotForAny`, `ChildValue`, `PodChildren`, `ObjectPodChildren`, `ArrayPodChildren`, `TuplePodChildren`, `TuplePositions`, `ReadonlyPodChildren`, `ReadonlyObjectPodChildren`, `ReadonlyArrayPodChildren`, `ReadonlyTuplePodChildren` |
| [Map and Set pods](#collection-pods) | `MapPodMembers`, `MapPodReads`, `ReadonlyMapPodMembers`, `NullableMapPodMembers`, `ReadonlyNullableMapPodMembers`, `SetPodMembers`, `ReadonlySetPodMembers`, `CollectionPodMembers`, `ReadonlyCollectionPodMembers`, `RefMapPodMembers`, `RefMapPodReads`, `RefNullableMapPodMembers`, `RefSetPodMembers`, `ReadonlyRefSetPodMembers`, `RefCollectionPodMembers`, `ReadonlyRefCollectionPodMembers` |
| [Ref pods](#ref-pods) | `RefPod`, `ReadonlyRefPod`, `PersistedRefPod`, `StrictPersistedRefPod`, `StrictPersistedRefPodMethods`, `StrictReadonlyPersistedRefPod`, `RefPodMethods`, `ReadonlyRefPodMethods`, `RefPodChildren`, `RefObjectPodChildren`, `RefArrayPodChildren`, `RefNullableArrayPodChildren`, `RefTuplePodChildren`, `ReadonlyRefPodChildren`, `ReadonlyRefObjectPodChildren`, `ReadonlyRefArrayPodChildren`, `ReadonlyRefNullableArrayPodChildren`, `ReadonlyRefTuplePodChildren` |
| [Pod options and persistence](#pod-options) | `PodOptions`, `PersistedPodOptions`, `ComputedPodOptions`, `PersistOption`, `PersistSettings`, `StorageAdapter` |
| [Satellites, liftoff and restorePods](#satellites) | `SatelliteEffect`, `SatelliteCleanup`, `SatelliteOptions`, `LiftoffOptions`, `PodSource`, `RestorablePod`, `RestorableRefPod`, `RestorePodsOptions` |
| [React](#react) | `UsePodValueOptions`, `SyncedPodOptions`, `SatelliteProps`, `SatelliteEachComponent`, `SatelliteEachProps`, `ListPod`, `ListPodItems`, `ListItemPod`, `SatelliteEachMapProps`, `SatelliteEachSetProps`, `MapListPod`, `SetListPod`, `MapEntryKey`, `MapEntryPod`, `SetMember` |
| [Reducer](#reducer) | `Reducer`, `ReducerMiddleware`, `ReducerPodOptions`, `ReducerPod`, `StrictReducerPod`, `DispatchMethod` |
| [Async](#async) | `AsyncFetcher`, `AsyncPodOptions`, `AsyncPodState`, `AsyncPod`, `CancelReason`, `CancelRequest` |
| [DevTools](#devtools) | `InstrumentationSource`, `InstrumentationEvent`, `ReduxDevToolsOptions`, `McpOptions`, `McpConnectionOptions`, `RocketStateReduxDevTools` |
| [Adapters](#adapters) | `RocketStateMcp`, `McpSessionOptions`, and the options and store shapes of each adapter, exported by its own import path |

## Values {#values}

- `Primitive`: the JavaScript primitive types, `null` and `undefined`.
- `AtomicObject`: built-in objects a pod stores whole, with no child pods.
- `LeafValue`: any value without child pods.
- `Collection`: a `Map` or a `Set`. A pod of one has the members of a `Map` or a `Set` once
  [`enableMapsAndSets()`](/reference/collections#enablemapsandsets) is called, and is one value
  until then. The types cannot know whether it was called, so they offer the members either way.
- `Truthy<T>`: `T` without its falsy members; what `liftoff()` resolves with.

```ts
type Primitive = string | number | boolean | bigint | symbol | null | undefined;

// (A Map whose keys are objects has the shape of a WeakMap, and a Set of objects that of
// a WeakSet: the size the weak ones lack tells them apart)
type AtomicObject =
  | Date
  | RegExp
  | Error
  | (WeakMap<object, unknown> & { readonly size?: never })
  | (WeakSet<object> & { readonly size?: never })
  | Promise<unknown>
  | ((...args: never[]) => unknown);

type LeafValue = Primitive | AtomicObject;

type Collection = ReadonlyMap<unknown, unknown> | ReadonlySet<unknown>;

type Truthy<T> = Exclude<T, false | 0 | 0n | '' | null | undefined>;
```

Class instances are not in `AtomicObject`, so the types give them child pods; at runtime they are
stored whole. See [Caveats](/reference/caveats).

## Callbacks and shared options {#callbacks}

- `Comparator<T>`: a pod's `shouldUpdate`. Return `true` to **apply** the update.
- `EqualityComparator<T>`: `usePodValue()`'s `isEqual`. Return `true` to **skip** the re-render.
- `ChangeListener<T>`: what `.onChange()` calls.
- `Unsubscribe`: stops an `.onChange()` listener.
- `Disconnect`: stops a satellite (running its pending cleanup) or cancels a `liftoff()` wait.
- `SatelliteControls`: what `satellite()` returns, `[stop, start]`.
- `ListenerControls`: what `.onChange()` returns, `[unsubscribe, subscribe]`.
- `LiftoffControls`: what the callback form of `liftoff()` returns, `[cancel, land]`.
- `IdentifyOptions`: the DevTools label every option object accepts.

```ts
type Comparator<T> = (nextValue: T, previousValue: T) => boolean;

type EqualityComparator<T> = (nextValue: T, previousValue: T) => boolean;

type ChangeListener<T> = (value: T, previousValue: T) => void;

type Unsubscribe = () => void;

type Disconnect = () => void;

// Each is a pair to destructure and name as you like.
// Either function, called twice in a row, does nothing the second time.
type SatelliteControls = [disconnect: Disconnect, connect: () => void];

type ListenerControls = [unsubscribe: Unsubscribe, subscribe: () => void];

type LiftoffControls = [cancel: Disconnect, land: () => void];

interface IdentifyOptions {
  identify?: string | undefined;
}
```

Every optional option is declared with `| undefined`, so `{ identify: maybeLabel }` compiles under
`exactOptionalPropertyTypes`.

## Pod methods {#pod-methods}

- `ReadonlyPodMethods<T>`: the reads every pod has, computed pods and views included.
- `WritablePodMethods<T>`: the reads plus the writes of a writable pod.
- `ArrayPodMethods<Item>`: the list helpers of an array pod.

```ts
interface ReadonlyPodMethods<T> {
  get(): T;
  peek(): T;
  onChange(listener: ChangeListener<T>, options?: IdentifyOptions): ListenerControls;
  snapshot(): T;
}

interface WritablePodMethods<T> extends ReadonlyPodMethods<T> {
  set(nextValueOrUpdater: T | ((previousValue: T) => T), origin?: Origin): void;
  restore(snapshot: T, origin?: Origin): void;
  reset(origin?: Origin): void;
  hydrate(value: T, origin?: Origin): void;
  readonly(): ReadonlyPod<T>;
}

interface ArrayPodMethods<Item> {
  push(...items: Item[]): number;
  push(...itemsThenOrigin: [...items: Item[], origin: Origin]): number;
  remove(shouldRemove: (item: Item, index: number) => boolean, origin?: Origin): Item[];
}
```

`Origin` is what [`origin()`](/reference/core#origin) returns. It is a class instance with a `name`;
an object that merely has a `name` is not an `Origin`.

## Pod shapes {#pod-shapes}

- `Pod<T>`: a writable pod; objects and arrays expose each key as a child pod.
- `ReadonlyPod<T>`: a pod that can be read and observed but not changed.
- `ComputedPod<T>`: a pod derived with `pod(() => ...)`. Reads only; each key is a computed pod.
- `PersistedPod<T>`: a pod created with `persist: persist(...)`, with `isHydrated`.
- `StrictPersistedPod<T>`, `StrictPersistedPodMethods<T>`, `StrictReadonlyPersistedPod<T>`: the persisted pod, its methods and its
  `.readonly()` view for a value with a field called `isHydrated`, which then has no child pod.
- `WhenFieldNamed<T, Name>`: `unknown` when the value has a field called `Name` (never for `any` or a generic `T`), and
  `OnlyForFieldNamed<Name>` otherwise; what picks the two overloads above. `UnlessAny<T>`, `NotForAny`: the same for `any`.
- `ChildValue<Parent, Child>`: a child's value type, which gains `undefined` when the parent may be empty.
- `PodChildren<T>`, `ObjectPodChildren<T>`, `ArrayPodChildren<Item>`, `TuplePodChildren<Tuple>`: the children of a writable pod. For a `Map` or a `Set`, `PodChildren<T>` is its members: see [Map and Set pods](#collection-pods).
- `NullableArrayPodChildren<Item>`: the children of a pod whose list may be `null` or `undefined`. An item and the `length` may read `undefined`.
- `ReservedPodNames`: the names every pod answers with a method. `ChildName<Key, OwnNames>`: a field's name if the field has a child pod, `never` for a reserved name, one of `OwnNames` (`isHydrated` on a `StrictPersistedPod`, `dispatch` on a `StrictReducerPod`) or a symbol.
- `TuplePositions<Tuple>`: the positions a tuple type names (`'0' | '1'`).
- `ReadonlyTuplePodChildren<Tuple>`: `TuplePodChildren` with read-only pods.
- `ReadonlyPodChildren<T>`, `ReadonlyObjectPodChildren<T>`, `ReadonlyArrayPodChildren<Item>`, `ReadonlyNullableArrayPodChildren<Item>`: the children of a read-only pod.

```ts
type Pod<T> = WritablePodMethods<T> & PodChildren<T>;

type ReadonlyPod<T> = ReadonlyPodMethods<T> & ReadonlyPodChildren<T>;

type ComputedPod<T> = ReadonlyPod<T>;

// (`isHydrated` first: it is the pod's own, also when the value has a field of that name)
type PersistedPod<T> = {
  readonly isHydrated: ReadonlyPod<boolean>;
} & Pod<T>;

// For a value with a field called `isHydrated`: that field has no child pod
type StrictPersistedPod<T> = StrictPersistedPodMethods<T> & PodChildren<T, 'isHydrated'>;

interface StrictPersistedPodMethods<T> extends Omit<WritablePodMethods<T>, 'readonly'> {
  readonly isHydrated: ReadonlyPod<boolean>;
  readonly(): StrictReadonlyPersistedPod<T>;
}

type StrictReadonlyPersistedPod<T> = ReadonlyPodMethods<T> & {
  readonly isHydrated: ReadonlyPod<boolean>;
} & ReadonlyPodChildren<T, 'isHydrated'>;

type ChildValue<Parent, Child> = [Parent] extends [NonNullable<Parent>]
  ? Child
  : Child | undefined;

// (The Map and Set branch after the leaf check: asked first, it made pod(any) a Map pod)
type PodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : [T] extends [LeafValue | Collection]
    ? CollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ArrayPodChildren<Item> & TuplePodChildren<T>
        : NullableArrayPodChildren<Item> & TuplePodChildren<T>
      : ObjectPodChildren<T, OwnNames>;

type ReservedPodNames =
  | 'get'
  | 'peek'
  | 'set'
  | 'onChange'
  | 'snapshot'
  | 'restore'
  | 'reset'
  | 'hydrate'
  | 'readonly';

// A field named like a method of every pod, like one of the pod's own (`OwnNames`), or by a
// symbol, has no child pod
type ChildName<Key, OwnNames = never> = Exclude<Key, ReservedPodNames | OwnNames | symbol>;

type ObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: Pod<ChildValue<T, NonNullable<T>[Key]>>;
};

type ArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: Pod<Item>;
  readonly length: ReadonlyPod<number>;
};

// For `pod<Item[] | null>(null)`: while there is no list, both read `undefined`
type NullableArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: Pod<Item | undefined>;
  readonly length: ReadonlyPod<number | undefined>;
};

// The positions a tuple names, each with its own type; nothing for a plain list. Of a tuple
// that may be null, the type there or `undefined`
type TuplePositions<Tuple> = Extract<keyof Tuple, `${number}`>;

type TuplePodChildren<Tuple> = {
  readonly [Position in TuplePositions<NonNullable<Tuple>>]: Pod<ChildValue<Tuple, NonNullable<Tuple>[Position]>>;
};

type ReadonlyPodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : [T] extends [LeafValue | Collection]
    ? ReadonlyCollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? ReadonlyArrayPodChildren<Item> & ReadonlyTuplePodChildren<T>
        : ReadonlyNullableArrayPodChildren<Item> & ReadonlyTuplePodChildren<T>
      : ReadonlyObjectPodChildren<T, OwnNames>;

type ReadonlyObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: ReadonlyPod<ChildValue<T, NonNullable<T>[Key]>>;
};

type ReadonlyArrayPodChildren<Item> = {
  readonly [index: number]: ReadonlyPod<Item>;
  readonly length: ReadonlyPod<number>;
};

type ReadonlyNullableArrayPodChildren<Item> = {
  readonly [index: number]: ReadonlyPod<Item | undefined>;
  readonly length: ReadonlyPod<number | undefined>;
};
```

Learn: [`Pod<T>`](/learn/practice/typescript#pod-type), [`ReadonlyPod<T>`](/learn/practice/typescript#readonlypod-type).

## Map and Set pods {#collection-pods}

The members of a pod that holds a `Map` or a `Set`, which it has at run time once
[`enableMapsAndSets()`](/reference/collections#enablemapsandsets) is called. `PodChildren<T>` and
`ReadonlyPodChildren<T>` give them to a `T` all of whose kinds are a `Map`, a `Set` or a value
with no child pods; a `Map` or a `Set` together with any other kind of value (`Map<K, V> |
'loading'`) is one value.

- `MapPodReads<Key, Value>`: the reads of a `Map` pod besides `get()` and `peek()`.
- `MapPodMembers<Key, Value>`, `ReadonlyMapPodMembers<Key, Value>`: a `Map` pod's members, and those of its read-only view.
- `NullableMapPodMembers<Key, Value>`, `ReadonlyNullableMapPodMembers<Key, Value>`: the members of a `Map` that may be `null` or `undefined`: its entries only.
- `SetPodMembers<Item>`, `ReadonlySetPodMembers<Item>`: a `Set` pod's members, and those of its read-only view. A `Set` that may be `null` has none.
- `CollectionPodMembers<T>`, `ReadonlyCollectionPodMembers<T>`: which of these a pod holding `T` has.
- `RefMapPodReads`, `RefMapPodMembers`, `RefNullableMapPodMembers`, `ReadonlyRefSetPodMembers`, `RefSetPodMembers`, `RefCollectionPodMembers`, `ReadonlyRefCollectionPodMembers`: the same for a [ref pod](#ref-pods), whose reads are untracked and which has no `get`, so no pod per entry.

```ts
interface MapPodReads<Key, Value> {
  has(key: Key): boolean;
  readonly size: number;
  keys(): IterableIterator<Key>;
  values(): IterableIterator<Value>;
  entries(): IterableIterator<[Key, Value]>;
  forEach(
    visit: (value: Value, key: Key, map: ReadonlyMap<Key, Value>) => void,
    thisArgument?: unknown,
  ): void;
  [Symbol.iterator](): IterableIterator<[Key, Value]>;
}

interface ReadonlyMapPodMembers<Key, Value> extends MapPodReads<Key, Value> {
  get(key: Key): ReadonlyPod<Value>;
}

interface MapPodMembers<Key, Value> extends MapPodReads<Key, Value> {
  get(key: Key): Pod<Value>;
  set(key: Key, value: Value, origin?: Origin): this;
  delete(key: Key, origin?: Origin): boolean;
  clear(origin?: Origin): void;
}

interface NullableMapPodMembers<Key, Value> {
  get(key: Key): Pod<Value | undefined>;
  set(key: Key, value: Value, origin?: Origin): this;
}

interface ReadonlyNullableMapPodMembers<Key, Value> {
  get(key: Key): ReadonlyPod<Value | undefined>;
}

interface ReadonlySetPodMembers<Item> {
  has(item: Item): boolean;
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

interface SetPodMembers<Item> extends ReadonlySetPodMembers<Item> {
  add(item: Item, origin?: Origin): this;
  delete(item: Item, origin?: Origin): boolean;
  clear(origin?: Origin): void;
}

type CollectionPodMembers<T> =
  NonNullable<T> extends ReadonlyMap<infer Key, infer Value>
    ? [Extract<T, null | undefined>] extends [never]
      ? MapPodMembers<Key, Value>
      : NullableMapPodMembers<Key, Value>
    : NonNullable<T> extends ReadonlySet<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? SetPodMembers<Item>
        : unknown
      : unknown;
```

`ReadonlyCollectionPodMembers<T>` is `CollectionPodMembers<T>` with the read-only forms. The ref
pod forms follow the same shape: `RefMapPodReads` is `MapPodReads` (untracked),
`RefMapPodMembers` adds `set(key, value)`, `delete` and `clear` to it, `RefNullableMapPodMembers`
has `set(key, value)` only, and `RefSetPodMembers` adds `add`, `delete` and `clear` to
`ReadonlyRefSetPodMembers`.

Learn: [Look things up by key](/learn/state/maps-and-sets). Reference:
[`rocket-state/collections`](/reference/collections#map-pods).

## Ref pods {#ref-pods}

What [`refPod()`](/reference/core#refpod) and [`useRefPod()`](/reference/react#userefpod) return: a
pod with every method and child pod of a `Pod<T>` but `get()`. Having no `get()`, a `RefPod<T>` is
no `Pod<T>`, `ReadonlyPod<T>` or `PodSource<T>`.

- `RefPod<T>`: a ref pod; objects and arrays expose each key as a ref pod.
- `ReadonlyRefPod<T>`: the `.readonly()` view of a ref pod, with `peek()`, `onChange()`, `snapshot()` and read-only ref pods as children.
- `PersistedRefPod<T>`: a ref pod created with `persist: persist(...)`, with `isHydrated`, which is a `ReadonlyPod<boolean>`.
- `StrictPersistedRefPod<T>`, `StrictPersistedRefPodMethods<T>`, `StrictReadonlyPersistedRefPod<T>`: the same for a value with a field called `isHydrated`, which then has no child pod.
- `RefPodMethods<T>`, `ReadonlyRefPodMethods<T>`: the methods of a ref pod and of its view.
- `RefPodChildren<T>`, `RefObjectPodChildren<T>`, `RefArrayPodChildren<Item>`, `RefNullableArrayPodChildren<Item>`, `RefTuplePodChildren<Tuple>`, and the `ReadonlyRef...` forms of each: the children, built as those of a `Pod<T>` are.

```ts
type RefPod<T> = RefPodMethods<T> & RefPodChildren<T>;

type ReadonlyRefPod<T> = ReadonlyRefPodMethods<T> & ReadonlyRefPodChildren<T>;

type ReadonlyRefPodMethods<T> = Omit<ReadonlyPodMethods<T>, 'get'>;

interface RefPodMethods<T> extends Omit<WritablePodMethods<T>, 'get' | 'readonly'> {
  readonly(): ReadonlyRefPod<T>;
}

type PersistedRefPod<T> = {
  readonly isHydrated: ReadonlyPod<boolean>;
} & RefPod<T>;

type StrictPersistedRefPod<T> = StrictPersistedRefPodMethods<T> &
  RefPodChildren<T, 'isHydrated'>;

interface StrictPersistedRefPodMethods<T> extends Omit<RefPodMethods<T>, 'readonly'> {
  readonly isHydrated: ReadonlyPod<boolean>;
  readonly(): StrictReadonlyPersistedRefPod<T>;
}

type StrictReadonlyPersistedRefPod<T> = ReadonlyRefPodMethods<T> & {
  readonly isHydrated: ReadonlyPod<boolean>;
} & ReadonlyRefPodChildren<T, 'isHydrated'>;

type RefPodChildren<T, OwnNames = never> = [T] extends [LeafValue]
  ? unknown
  : [T] extends [LeafValue | Collection]
    ? RefCollectionPodMembers<T>
    : NonNullable<T> extends ReadonlyArray<infer Item>
      ? [Extract<T, null | undefined>] extends [never]
        ? RefArrayPodChildren<Item> & RefTuplePodChildren<T>
        : RefNullableArrayPodChildren<Item> & RefTuplePodChildren<T>
      : RefObjectPodChildren<T, OwnNames>;

type RefObjectPodChildren<T, OwnNames = never> = {
  readonly [Key in keyof NonNullable<T> as ChildName<Key, OwnNames>]-?: RefPod<ChildValue<T, NonNullable<T>[Key]>>;
};

type RefArrayPodChildren<Item> = ArrayPodMethods<Item> & {
  readonly [index: number]: RefPod<Item>;
  readonly length: ReadonlyRefPod<number>;
};
```

`RefNullableArrayPodChildren`, `RefTuplePodChildren` and the `ReadonlyRef...` children follow
`NullableArrayPodChildren`, `TuplePodChildren` and the `Readonly...` children above, with ref pods.

Learn: [Remember a value without re-rendering](/learn/react/ref-pod#which).

## Pod options and persistence {#pod-options}

- `PodOptions<T>`: the options of `pod(value, options)` and `usePod(value, options)`.
- `PersistedPodOptions<T>`: the same with `persist` required; selects the `PersistedPod` overload.
- `ComputedPodOptions<T>`: the options of `pod(() => ..., options)`.
- `PersistOption`: what [`persist()`](/reference/core#persist) returns, and the only thing the `persist`
  option takes. A key or an object given in its place is a compile error.
- `PersistSettings`: what `persist()` takes besides a key alone: the key, and a storage
  (`localStorage` when none is given).
- `StorageAdapter`: what a storage must provide. `localStorage`, `sessionStorage` and React Native
  `AsyncStorage` fit as they are.

```ts
interface PodOptions<T> extends IdentifyOptions {
  shouldUpdate?: Comparator<T> | undefined;
  persist?: PersistOption | undefined;
  restorable?: boolean | undefined;
}

interface PersistedPodOptions<T> extends PodOptions<T> {
  persist: PersistOption;
}

interface ComputedPodOptions<T> extends IdentifyOptions {
  shouldUpdate?: Comparator<T> | undefined;
}

// Made by persist() only. The member exists in the types alone, and says what to write instead
interface PersistOption {
  readonly "made by persist(): pod(value, { persist: persist('key') })": true;
}

interface PersistSettings {
  key: string;
  storage?: StorageAdapter | undefined;
}

interface StorageAdapter {
  getItem(key: string): string | null | undefined | Promise<string | null | undefined>;
  setItem(key: string, value: string): unknown;
  removeItem?(key: string): unknown;
}
```

## Satellites, liftoff and restorePods {#satellites}

| Type | What it is | Defined on |
| :-- | :-- | :-- |
| `SatelliteEffect`, `SatelliteCleanup`, `SatelliteOptions` | A satellite's function, the cleanup it may return, and its label | [`satellite()`](/reference/core#satellite) |
| `LiftoffOptions` | The label of a `liftoff()` | [`liftoff()`](/reference/core#liftoff) |
| `RestorablePod`, `RestorableRefPod`, `RestorePodsOptions` | What `restorePods()` accepts in `only` or `except` (a pod, or a ref pod): one of the two, never both | [`restorePods()`](/reference/core#restorepods) |

`PodSource<T>` is a pod (any but a ref pod), or a function reading pods. `usePodValue()`, `liftoff()` and `<Satellite>` accept one:

```ts
type PodSource<T> = ReadonlyPodMethods<T> | (() => T);
```

## React {#react}

| Type | What it is | Defined on |
| :-- | :-- | :-- |
| `UsePodValueOptions<T>` | The options of `usePodValue()`: `isEqual`, `identify` | [`usePodValue()`](/reference/react#usepodvalue) |
| `SyncedPodOptions<T>` | The options of `useSyncedPod()`: `shouldUpdate`, `identify` | [`useSyncedPod()`](/reference/react#usesyncedpod) |
| `SatelliteProps` | The props of `<Satellite>` | [`Satellite`](/reference/react#satellite) |
| `SatelliteEachComponent` | The type of `<Satellite.Each>`: one call signature for a `Map`, one for a `Set`, one for a list | [`Satellite`](/reference/react#satellite) |
| `SatelliteEachProps<List>`, `ListPod`, `ListPodItems<List>`, `ListItemPod<List>` | The props of `<Satellite.Each>` over a list; any pod holding a list, writable or read-only; the array type it holds; the pod a row is given | [`Satellite.Each`](/reference/react#satellite-each) |
| `SatelliteEachMapProps<MapPod>`, `SatelliteEachSetProps<SetPod>`, `MapListPod`, `SetListPod`, `MapEntryKey<MapPod>`, `MapEntryPod<MapPod>`, `SetMember<SetPod>` | The props of `<Satellite.Each>` over a `Map` and a `Set`; any pod holding one; the key type, the pod a row is given and the member type | [Over a `Map` or a `Set`](/reference/react#satellite-each-collections) |

`UsePodValueOptions` and `SyncedPodOptions` are exported from `rocket-state` and `rocket-state/react`;
the others from `rocket-state/react` only.

## Reducer {#reducer}

- `Reducer<State, Action>`: returns the next state for an action.
- `ReducerMiddleware<State, Action>`: observes each dispatch after the next state is applied.
- `ReducerPodOptions<State, Action>`: the options of `reducerPod()` and `useReducerPod()`.
- `ReducerPod<State, Action>`: a read-only pod of the state plus `dispatch()` (`DispatchMethod<Action>`).
  `StrictReducerPod<State, Action>`: the same for a state with a field called `dispatch`, which then has no child pod.
- `ActionTypes<Action>`: what a dispatch callback receives. Every action type of the union, under
  its own name.
- `ActionCreator<Action>`: the callback itself. Its result may not carry a field its action does
  not declare, in any member of a union it returns (`ExactAction`, `UndeclaredFields`,
  `MatchingAction`, `ActionNamed` and `FieldNames` are the helpers behind that; the error names
  the field).
- `NotInferred<T>`: `T`, in a place TypeScript is not to work `T` out from. It is what lets a
  reducer that has a type decide the state of `reducerPod(reducer, { theme: 'light' })`.

```ts
type Reducer<State, Action> = (state: State, action: Action) => State;

type ReducerMiddleware<State, Action> = (
  action: Action,
  previousState: State,
  nextState: State,
) => void;

interface ReducerPodOptions<State, Action> extends IdentifyOptions {
  devtools?: boolean | undefined;
  middleware?: ReadonlyArray<ReducerMiddleware<State, Action>> | undefined;
}

type ActionTypeName<Action> = Action extends { type: infer Name extends string } ? Name : never;

type ActionTypes<Action> = {
  readonly [Name in ActionTypeName<Action>]: Name;
};

type ActionCreator<Action, Created extends Action = Action> = (
  type: ActionTypes<Action>,
) => Created;

type ReducerPod<State, Action> = ReadonlyPod<State> & DispatchMethod<Action>;

// For a state with a field called `dispatch`: that field has no child pod
type StrictReducerPod<State, Action> = ReadonlyPodMethods<State> &
  ReadonlyPodChildren<State, 'dispatch'> &
  DispatchMethod<Action>;

interface DispatchMethod<Action> {
  dispatch<Created extends Action>(
    createAction: ActionCreator<Action, Created> & ExactAction<Action, Created>,
    origin?: Origin,
  ): void;
}
```

## Async {#async}

- `AsyncFetcher<Data, Args>`: the function an async pod calls.
- `AsyncPodOptions<Data, Args>`: the options of `asyncPod()` and `useAsyncPod()`.
- `AsyncPodState<Data>`: the four fields as one value.
- `AsyncPod<Data, Args>`: what `asyncPod()` returns.
- `CancelReason`: why a request's cancel function is called; exactly one flag is `true`.
- `CancelRequest`: what a fetcher registers with `onCancel()`.
- `ArgumentsThenOrigin<Args>`: every way to give some leading arguments of the fetcher and then an
  `Origin`: `[Origin]`, `[first, Origin]`, `[first, second, Origin]`.

```ts
type AsyncFetcher<Data, Args extends ReadonlyArray<unknown>> = (...args: Args) => Promise<Data>;

interface AsyncPodOptions<Data, Args extends ReadonlyArray<unknown>> extends IdentifyOptions {
  initialArgs?: Args | undefined;
  initialData?: Data | undefined;
}

interface AsyncPodState<Data> {
  data: Data | undefined;
  error: unknown;
  isLoading: boolean;
  isReady: boolean;
}

interface AsyncPod<Data, Args extends ReadonlyArray<unknown>> {
  readonly state: ReadonlyPod<AsyncPodState<Data>>;
  readonly data: ReadonlyPod<Data | undefined>;
  readonly error: ReadonlyPod<unknown>;
  readonly isLoading: ReadonlyPod<boolean>;
  readonly isReady: ReadonlyPod<boolean>;
  fetch(...args: Partial<Args>): Promise<void>;
  fetch(...argsThenOrigin: ArgumentsThenOrigin<Required<Args>>): Promise<void>;
  refetch(origin?: Origin): Promise<void>;
  cancel(origin?: Origin): void;
}

interface CancelReason {
  readonly replaced: boolean;
  readonly cancelled: boolean;
  readonly reset: boolean;
  readonly unmounted: boolean;
}

type CancelRequest = (reason: CancelReason) => void;
```

## DevTools {#devtools}

| Type | What it is | Defined on |
| :-- | :-- | :-- |
| `RocketStateReduxDevTools`, `ReduxDevToolsOptions` | The type of `rocketStateReduxDevTools`, and the options of `enable()`: `name`, `mcp` | [`rocketStateReduxDevTools`](/reference/devtools#rocketstatereduxdevtools) |
| `McpOptions`, `McpConnectionOptions` | The `mcp` option; the part of it that says where the server is, how much it keeps and which keys are redacted (`redact`) | [`rocketStateReduxDevTools`](/reference/devtools#rocketstatereduxdevtools), [`enable({ mcp })`](/reference/mcp#mcp) |
| `InstrumentationEvent`, `InstrumentationSource` | One report before it becomes an action (`source`, `identify`, `value`, `action`, `triggeredBy`, `origin`, and from an adapter `ended`, `error` and `sameObject`), and the API that made the thing reported, `'broadcast'` for an event sent with `broadcast()`, whose payload is `action`, `'error'` for an error that belongs to no label, and the library or React hook of a store an adapter reports (`'redux'`, `'useState'`, `'store'`) | [`InstrumentationEvent`](/reference/devtools#instrumentationevent) |

## Adapters {#adapters}

Exported by the import path of each adapter, not by `rocket-state`.

| Type | What it is | Defined on |
| :-- | :-- | :-- |
| `RocketStateMcp`, `McpSessionOptions` | The type of `rocketStateMcp`, and the options of its `enable()`: the `mcp` options and `name` | [`rocketStateMcp`](/reference/adapters#rocketstatemcp) |
| `ReportStoreOptions`, `StoreChangeCause`, `StoreSubscription` | The options of `reportStore()`, what `describeChange` returns, and what `subscribe` may return | [`reportStore()`](/reference/adapters#reportstore) |
| `ReportErrorsOptions` | Which errors `reportErrors()` reports | [`reportErrors()`](/reference/adapters#reporterrors) |
| `ReduxReporter`, `ReduxReporterOptions`, `ReduxStateOptions`, `ReduxAction`, `ReduxMiddlewareApi`, `ReduxStore`, `ReportReduxStoreOptions` | The middleware `reduxReporter()` makes, its options and those both functions take, an action as the options are handed it, and the parts of a Redux store each function uses | [`rocket-state/adapters/redux`](/libraries/redux/reference#types) |
| `ZustandReporter`, `ZustandReporterOptions`, `ZustandStore`, `ReportZustandStoreOptions` | The middleware `zustandReporter()` makes and its options, and the part of a Zustand store `reportZustandStore()` uses | [`rocket-state/adapters/zustand`](/libraries/zustand/reference#types) |
| `ReportMobxObservableOptions`, `ReportValtioProxyOptions` | The options of the MobX and Valtio adapters | [MobX](/libraries/mobx/reference#types), [Valtio](/libraries/valtio/reference#types) |
| `JotaiAtom`, `JotaiWritableAtom`, `JotaiStore`, `ReportedJotaiAtoms`, `ReportJotaiAtomsOptions`, `JotaiFamily`, `JotaiFamilyEvent`, `ReportJotaiFamilyOptions` | An atom, one that can be written, and a store as the Jotai adapter uses them, the object of atoms by label, the `actions` option, and a family that lists its members | [`rocket-state/adapters/jotai`](/libraries/jotai/reference#types) |
| `ReportRecoilStateOptions`, `ReportRecoilStateProps`, `RecoilNodeDescription`, `RecoilFamilyMember` | The options of `useReportRecoilState()`, the props of `<ReportRecoilState />`, and what `identify` is told of a node | [`rocket-state/adapters/recoil`](/libraries/recoil/reference#types) |
| `LegendObservable`, `LegendChange`, `LegendLoadingState`, `ReportLegendObservableOptions` | The part of a Legend-State observable the adapter uses, what a change hands it, `internal.globalState` as `loadingState` reads it, and its options | [`rocket-state/adapters/legend-state`](/libraries/legend-state/reference#types) |
| `XStateInspector`, `ReportXStateOptions`, `ReportXStateActorOptions`, `ReportXStateStoreOptions`, `ReportXStateAtomOptions`, `XStateActor`, `XStateActorState`, `XStateSystem`, `XStateEvent`, `XStateInspectionEvent`, `XStateInspectionObserver`, `XStateStore`, `XStateAtom`, `XStateStoreState`, `XStateSubscribable`, `XStateSubscription` | The inspector, the options of each function, what an agent is shown of an actor and of a store, and the parts of XState and XState Store the adapter uses | [`rocket-state/adapters/xstate`](/libraries/xstate/reference#types) |
| `ReportQueryClientOptions`, `TanStackQueryClient`, `TanStackQuery`, `TanStackQueryState`, `TanStackMutation`, `TanStackMutationState` | The options of `reportQueryClient()`, and the parts of a client, a query and a mutation it reads | [`rocket-state/adapters/tanstack-query`](/libraries/tanstack-query/reference#types) |
| `ReportedHookOptions`, `ReducerActionArguments`, `ReportProps`, `RootErrorHandlers`, `RootErrorCallbacks`, `RootErrorInfo`, `CaughtErrorInfo` | The last argument of the hooks of `rocket-state/adapters/react`, what their `dispatch` takes, the props of `<Report>`, and the handlers, callbacks and details of `reportRootErrors()` | [`rocket-state/adapters/react`](/libraries/react/reference#types) |

<p class="next">Next <a href="/reference/caveats">Caveats</a></p>
