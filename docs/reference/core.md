---
title: rocket-state
description: Reference for the core entry point - pod, refPod, satellite, liftoff, launchPods and restorePods, with every pod method.
---

# `rocket-state`

```ts
import { pod, refPod, satellite, liftoff, launchPods, restorePods, origin, persist } from 'rocket-state';
```

The core engine. It never imports React. Every public type is also exported from here; see
[Types](/reference/types).

<HowItWorks />

## `pod()` {#pod}

```ts
// Computed pod: lazy, memoized, read-only
function pod<Compute extends () => unknown>(
  compute: Compute,
  shouldUpdateOrOptions?: Comparator<ReturnType<Compute>> | ComputedPodOptions<ReturnType<Compute>>,
): ComputedPod<ReturnType<Compute>>;

// Persisted pod of a value with a field called `isHydrated`: that field has no child pod
function pod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedPod<T>;

// Persisted pod
function pod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedPod<T>;

// Writable pod
function pod<T>(initialValue: T, shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>): Pod<T>;

// Computed pod with an explicit type argument: pod<number>(() => ...)
function pod<T>(
  compute: () => T,
  shouldUpdateOrOptions?: Comparator<T> | ComputedPodOptions<T>,
): ComputedPod<T>;
```

Creates a pod: a reactive value. A function as the first argument always creates a computed pod,
also with `persist` or `restorable`, which do nothing for it (the call is typed as the computed pod
it is, and marked deprecated). A function as the second argument is shorthand for
`{ shouldUpdate: fn }`.

### Options {#pod-options}

| Option | Type | Default | Applies to | Description |
| :-- | :-- | :-- | :-- | :-- |
| `shouldUpdate` | `Comparator<T>` | `(next, previous) => !Object.is(next, previous)` | Pods, computed pods | Return `true` to **apply** an update |
| `identify` | `string` | none | Pods, computed pods | Label for [Redux DevTools](/learn/practice/devtools#identify) |
| `persist` | `PersistOption` | none | Pods | What [`persist()`](#persist) returns: `persist('key')` (uses `localStorage`) or `persist({ key, storage? })` |
| `restorable` | `boolean` | `true` | Pods | `false` leaves the pod out of a bare `restorePods()` |

`shouldUpdate` applies to `.set()` on the pod it was given to. Child pods compare with `Object.is`.
`.restore()`, `.reset()`, `.hydrate()`, `.push()` and `.remove()` do not consult it.

### Computed pods {#pod-computed}

- A computed pod calculates nothing until it is read, recalculates on the next read after a source
  changed, and wakes its readers only when the comparator accepts the new value. It subscribes to its
  sources only while something subscribes to it. Each key of an object or array it holds is a
  computed pod of its own, made on first access: `summary$.total` wakes its readers only when
  `total` changes.
- A compute function that throws throws from the read (`.get()` or `.peek()`), so a `try` / `catch`
  around the read catches it, in a satellite and in another computed pod. The next read runs the
  function again; the value from before the failure is never served, and every reader runs again
  when the pod can be worked out, also one that caught the error.
### Persisted pods {#pod-persisted}

- A persisted pod reads its storage once, on creation (a stored object is laid over the pod's own,
  field by field at the top, so a field added since keeps its default), and writes every later change as JSON
  (`Map`, `Set`, `Date` and `BigInt` are tagged so they survive, and so is an object of your own
  that has a `__type` field). The storage is resolved when the pod is
  created, never at import. Corrupt stored JSON is ignored; a failed write is ignored and the pod
  keeps working.

Learn: [Hold a value](/learn/state/hold-a-value#pod), [Derive state](/learn/state/derive#computed),
[Decide what counts as a change](/learn/state/should-update#shouldupdate),
[Keep state across reloads](/learn/state/persist#persist).

### Methods of every pod

`ReadonlyPodMethods<T>`: on writable pods, computed pods, read-only views, child pods, reducer pods.

| Method | Returns | Description |
| :-- | :-- | :-- |
| `get()` | `T` | The current value. Inside a satellite, computed pod, selector or `<Satellite>`, also subscribes it |
| `peek()` | `T` | The current value, subscribing nothing |
| `onChange(listener, options?)` | `[unsubscribe, subscribe]` | Calls `listener(value, previousValue)` after this pod or anything beneath it changes, once per launch. `subscribe()` listens again from the value held at that moment. `options.identify` labels it |
| `snapshot()` | `T` | A deep copy of plain objects, arrays, `Map`, `Set` and `Date`. An object that is in the value more than once is one object in the copy, and a value that contains itself is copied as such. Every other value (a class instance, one of a class that extends `Map`, `Set` or `Date` among them, a function, a `Promise`) is kept by reference |

### Methods of writable pods

`WritablePodMethods<T>`: on pods created with a value, and their child pods.

| Method | Returns | Description |
| :-- | :-- | :-- |
| `set(nextValueOrUpdater, origin?)` | `void` | Replaces the value, or derives it from the previous one, if `shouldUpdate` accepts it |
| `restore(snapshot, origin?)` | `void` | Puts back a value from `.snapshot()`. Skips the comparator; does nothing for an identical value |
| `reset(origin?)` | `void` | Returns to the creation-time value. On a child pod, the child's part of the root's creation-time value. Skips the comparator; does nothing for an identical value |
| `hydrate(value, origin?)` | `void` | Loads external state (a server payload, storage) as one change. Skips the comparator; does nothing for an identical value |
| `readonly()` | `ReadonlyPod<T>` | A cached view with the same reads and no write methods, at runtime as well as in the types: `view$.set` is `undefined` (test for it that way; `'set' in view$` says nothing about a pod) |

### Array pods

| Member | Type | Description |
| :-- | :-- | :-- |
| `[index]` | `Pod<Item>` | The pod of one item |
| `length` | `ReadonlyPod<number>` | The list's length, as its own pod |
| `push(...items)`, `push(...items, origin)` | `number` | Appends items and returns the new length. An `origin(...)` after the last item is not appended. With no items it writes nothing and wakes nobody |
| `remove(shouldRemove, origin?)` | `Item[]` | Removes every item for which `shouldRemove(item, index)` returns `true` and returns them. Writes nothing when none matched |

Every `origin?` above is the result of [`origin()`](#origin).

- When a list changes length, the pod of each object item follows its item to its new index; the
  pod of an object that left the list is detached and reads `undefined`. A same-length replacement
  keeps pods at their positions. Primitive items are always positional.
- Reading `list$[index]` inside a tracked context also subscribes to `list$.length`, so a positional
  reader re-runs when the list resizes.

Learn: [Work with lists](/learn/state/lists#push).

### Map and Set pods

Once the app calls [`enableMapsAndSets()`](/reference/collections#enablemapsandsets), a pod that
holds a `Map` has `get(key)` (the pod of one entry), `set(key, value)`, `delete`, `clear`, `has`,
`size` and the iterators, and a pod that holds a `Set` has `add`, `delete`, `clear`, `has`, `size`
and the iterators. Until then each is one value. Every member is on
[`rocket-state/collections`](/reference/collections#map-pods).

### Persisted pods

| Member | Type | Description |
| :-- | :-- | :-- |
| `isHydrated` | `ReadonlyPod<boolean>` | `false` until the stored value has been read. `true` at once with synchronous storage or no storage |

Learn: [`.isHydrated`](/learn/state/persist#ishydrated).

### Child pods and handles

- Each key of a plain object is a child pod (`ObjectPodChildren<T>`), created on first access and
  cached: `state$.a.b === state$.a.b`. When the parent may be `null` or `undefined`, the child's
  type gains `undefined` (`ChildValue`).
- `Date`, `RegExp`, `Error`, `Promise`, functions and class instances are stored whole, and so are
  a `Map` and a `Set` until [`enableMapsAndSets()`](/reference/collections#enablemapsandsets) is
  called. A child of one reads `undefined`; writing one throws
  `Rocket State: atomic values have no child pods`.
- A key the value does not have reads `undefined`, also one every object inherits (`constructor`,
  `toString`) or every list (`map`).
- Writing a child of a `null` or `undefined` parent turns the parent into a plain object.
- A pod is an object with the methods above, and a child pod for each key. What kind of object it
  is belongs to the engine, not to the API: do not test a pod with `instanceof` or `in`. One rule
  follows from it that you can rely on: a pod **created** with a string, number or boolean has no
  child pods, also if it later holds an object. See [Caveats](/reference/caveats#primitive-root).
- Methods are shared, not bound: call them on the pod. A detached `const { get } = pod$` throws
  when called. That error is a `TypeError` of the engine's own, not a `Rocket State:` message; see
  [A pod method called on its own](/learn/practice/errors#detached-method).
- Assigning a property (`pod$.key = value`) throws `Rocket State: use .set() to change a pod`, or
  `Rocket State: this pod is read-only` on a pod that has no write methods (a computed pod, a
  reducer pod, a read-only view).
- Reserved names: `get`, `peek`, `set`, `onChange`, `snapshot`, `restore`, `reset`, `hydrate`,
  `readonly` on every pod; `push` and `remove` on arrays; `isHydrated` on persisted roots;
  `dispatch` on reducer pods. A field with a reserved name has no child pod: read it from the
  value, `settings$.get().isHydrated`.

### Errors

| Message | Cause |
| :-- | :-- |
| `Rocket State: this pod is read-only` | Assigning a property on a computed pod, a reducer pod or a read-only view |
| `Rocket State: atomic values have no child pods` | A write to a key inside an atomic value |
| `Rocket State: use .set() to change a pod` | Assigning a property on a pod you can write to |
| `Rocket State: persist takes persist('key')` | The `persist` option given a key or an object instead of what `persist()` returns |
| `Rocket State: persist() and pod() come from two copies of rocket-state` | A pod of one copy of the library given what `persist()` of another copy returned |
| `Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod` | `map$.get(key)` or `map$.set(key, value)` before the switch. The other errors of a `Map` and a `Set` are on [`rocket-state/collections`](/reference/collections#errors) |

See [Errors and what they mean](/learn/practice/errors).

## `refPod()` {#refpod}

```ts
// Persisted ref pod of a value with a field called `isHydrated`: that field has no child pod
function refPod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedRefPod<T>;

// Persisted ref pod
function refPod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedRefPod<T>;

// Ref pod
function refPod<T>(initialValue: T, shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>): RefPod<T>;
```

Creates a ref pod: a pod with every method and child pod a pod of the same value has, but `get()`.
It is read with `peek()`, so reading it never subscribes anything, and a write to it wakes no
satellite, computed pod or component. `onChange()` still calls its listener after each change.

- `get` is not in the types and is `undefined` at run time: on the pod, on every child pod, on a
  list's `length` and on the `.readonly()` view (`ReadonlyRefPod<T>`). It stays a reserved name, so
  a field called `get` has no child pod.
- Child pods are ref pods, to any depth. Reading `list$[index]` inside a tracked context does not
  subscribe to `list$.length`, as it does on a pod.
- A function as the first argument is the value the pod holds. It never creates a computed pod.
- `set(fn)` takes `fn` for an updater, as on every pod: it is called with the value held before,
  and what it returns is stored. A callback is stored by returning it from an updater,
  `onSave$.set(() => onSave)`; `onSave$.set(onSave)` compiles and calls `onSave`.
- The options are those of [`pod()`](#pod-options): `shouldUpdate`, `identify` (reported as
  `refPod/<identify>`), `persist` and `restorable`. A persisted ref pod has `isHydrated`, a
  `ReadonlyPod<boolean>` like any persisted pod's.
- A `RefPod<T>` is no `Pod<T>`, `ReadonlyPod<T>` or `PodSource<T>`: `usePodValue()`, `<Satellite>`,
  `<Satellite.Each>` and `liftoff()` do not take one. [`restorePods()`](#restorepods) does.
- Ref pods are bundled only where `refPod()` or `useRefPod()` is used: an app that calls neither
  ships none of their code.

Learn: [Remember a value without re-rendering](/learn/react/ref-pod#refpod).

## `satellite()` {#satellite}

```ts
function satellite(effect: SatelliteEffect, options?: SatelliteOptions): SatelliteControls;

type SatelliteEffect = () => void | SatelliteCleanup;
type SatelliteCleanup = () => void;
type SatelliteOptions = IdentifyOptions;
type SatelliteControls = [disconnect: Disconnect, connect: () => void];
type Disconnect = () => void;
```

| Option | Type | Description |
| :-- | :-- | :-- |
| `identify` | `string` | Reports each run as `satellite/<identify>`, with `{ triggeredBy }` |

- Runs `effect` at once, then again after a pod it read with `.get()` changes, once per launch.
- A queued run is skipped when no dependency's version really changed (a computed pod recalculated
  to an equal value does not wake it).
- Dependencies are re-recorded on every run, so a pod read only conditionally is dropped when it
  is no longer read.
- If `effect` returns a function, it runs before the next run and when the satellite is stopped, untracked.
- An error on the first run is thrown from `satellite()` and leaves nothing subscribed. An error on
  a later run is thrown from the write that woke it, after the other reactions ran.
- After 100 flush passes of a satellite waking itself, throws
  `Rocket State: a satellite keeps updating a pod it reads`.
- Returns `[stop, start]`. `stop()` unsubscribes from every pod it read and runs the pending
  cleanup. `start()` runs `effect` at once, as on its first run, and follows what that run reads.
  `stop()` on a stopped satellite and `start()` on a running one do nothing.

Learn: [Run code when state changes](/learn/state/react-to-changes#satellite).

## `liftoff()` {#liftoff}

```ts
function liftoff<T>(source: PodSource<T>, options?: LiftoffOptions): Promise<Awaited<Truthy<T>>>;
function liftoff<T>(
  source: PodSource<T>,
  onReady: (value: Truthy<T>) => void,
  options?: LiftoffOptions,
): LiftoffControls;

type LiftoffOptions = IdentifyOptions;
type LiftoffControls = [cancel: Disconnect, land: () => void];
type Truthy<T> = Exclude<T, false | 0 | 0n | '' | null | undefined>;
```

| Option | Type | Description |
| :-- | :-- | :-- |
| `identify` | `string` | Reports once, when it fires, as `liftoff/<identify>` with `{ value, triggeredBy }` |

- Waits until `source` (a pod, or a function reading pods) is truthy, then fires exactly once and
  stops watching.
- Without a callback it returns a promise of the truthy value. With one, it calls `onReady`
  (synchronously if the source is already truthy) and returns `[cancel, land]`. `cancel()` stops
  the wait. `land()` starts it over, so `onReady` is called once more the next time the source is
  truthy: at once if it is truthy then, and not at all while the liftoff is still waiting.
- `onReady` runs untracked.
- A selector that throws on its first run rejects the promise, or throws from `liftoff()` in the
  callback form.

Learn: [Wait until something is true](/learn/state/liftoff#liftoff).

## `launchPods()` {#launchpods}

```ts
function launchPods<T>(work: () => T, origin?: Origin): T;
```

- Runs `work` as one launch (a batch) and returns its result.
- With an [`origin()`](#origin), every write made inside is attributed to it, except a write that
  passes its own. The origin ends with the launch: reactions it wakes are not given it.
- Writes inside are visible to `.get()` at once. Satellites, listeners, computed pod readers and
  React notifications wait until the outermost launch closes, then each runs once.
- Launches nest; only the outermost one flushes.
- The launch closes also when `work` throws, so it is never left open. Reactions to the writes
  made before the throw still run, and the error of `work` is the one thrown, also when one of
  those reactions throws too.
- Every single write is already its own launch; `launchPods()` groups several.

Learn: [Update many things, react once](/learn/state/launch-pods#launchpods).

## `restorePods()` {#restorepods}

```ts
function restorePods(options?: RestorePodsOptions, origin?: Origin): void;
function restorePods(origin: Origin): void;

type RestorePodsOptions =
  | { only: ReadonlyArray<RestorablePod | RestorableRefPod>; except?: never }
  | { except: ReadonlyArray<RestorablePod | RestorableRefPod>; only?: never };

interface RestorablePod {
  get(): unknown;
  peek(): unknown;
  snapshot(): unknown;
}

// A ref pod or its view: `onChange()` takes the place of `get()`
interface RestorableRefPod {
  peek(): unknown;
  onChange(listener: never, options?: never): unknown;
  snapshot(): unknown;
}
```

Resets pods to their creation-time values, in one launch.

| Call | Resets |
| :-- | :-- |
| `restorePods()` | Every root pod written since it was created or last restored. Skips `restorable: false` pods and pods owned by components |
| `restorePods({ except: [...] })` | The same, except the listed pods. A listed child pod keeps its value, and stays attached, while its siblings reset; a listed row keeps [its whole list](/reference/caveats#restore-in-list) |
| `restorePods({ only: [...] })` | Only the listed pods, including `restorable: false` and component-owned ones |

- A root pod registers itself on its first write, through a weak reference, and is unregistered when
  restored. A pod never written costs nothing and is not touched.
- `only` and `except` accept writable pods, ref pods, child pods, `.readonly()` views, reducer pods
  and an async pod's `state`. A computed pod may be listed too and is left as it is: it follows its sources.
  Anything that is not a pod throws
  [`restorePods() takes pods`](/learn/practice/errors#restorepods-pods) before any pod is reset.
- A persisted pod whose stored value is still loading is reset too, and then
  [does not load it](/reference/caveats#persistence-timing).
- A reset skips comparators. A reducer pod is reset without dispatching or running middleware.
- An async pod returns to its initial state and `initialArgs`, its request in flight is told
  `reason.reset` and discarded, and no new fetch starts.
- A persisted pod writes its initial value back to storage. Its `isHydrated` is unaffected.
- `only` and `except` are mutually exclusive.
- An [`origin()`](#origin) as the last argument is attributed to every pod the call resets.

Learn: [`restorePods()`](/learn/state/restore-pods#restorepods), [`restorable`](/learn/state/restore-pods#restorable).

## `origin()` {#origin}

```ts
function origin(name: string): Origin;
```

Names the place a write is made from. Pass the result as the **last argument** of the write; Redux
DevTools then shows the action as `pod/Cart [origin] <name>`.

| Accepted by | Position |
| :-- | :-- |
| `set`, `restore`, `hydrate`, `remove` | After their own argument |
| `reset` | As the only argument |
| `push(...items, origin)` | After the last item. It is not appended |
| `reducerPod`'s `dispatch(createAction, origin)` | Second argument |
| `asyncPod`'s `fetch(...args, origin)`, `refetch(origin)`, `cancel(origin)` | After the last argument given. It is not handed to the fetcher and not remembered |
| `launchPods(work, origin)` | Second argument; applies to every write inside |
| `restorePods(origin)`, `restorePods(options, origin)` | Last argument |

- `Origin` is a value of its own kind (an instance, not a plain object), so `push` and `fetch`
  never take an item or an argument for one, and an object such as `{ name: 'x' }` is not one.
- The nearest origin wins: one passed to a write, then the labelled reaction (`satellite`,
  `useSatellite`, an `onChange` listener, a `liftoff` callback) the write is made in, then the
  enclosing `launchPods(work, origin)`.
- An origin ends when the write or launch it was given to returns. Reactions woken by the write are
  not given it, and code that runs after an `await` is outside it.
- Only reports of state show an origin (`pod`, `usePod`, `refPod`, `useRefPod`, `reducerPod`, `useReducerPod`,
  `asyncPod`, `useAsyncPod`), and only for something created with `identify`.

Learn: [`origin()`](/learn/practice/origin#origin).

## `persist()` {#persist}

```ts
function persist(keyOrSettings: string | PersistSettings): PersistOption;
```

Keeps a pod in storage. Pass the result as the `persist` option of `pod()` or `usePod()`:
`pod(cart, { persist: persist('cart') })`.

| Call | Storage |
| :-- | :-- |
| `persist(key)`, `persist({ key })` | `globalThis.localStorage` |
| `persist({ key, storage })` | Any [`StorageAdapter`](/reference/types#pod-options) |

- Calling `persist()` reads no storage. The storage is looked up, and the stored value loaded,
  when the pod is created; what happens next is under [Persisted pods](#pod-persisted).
- The option takes only what `persist()` returns. A key, or a `{ key, storage }` object, given in
  its place is a compile error,
  `Type 'string' is not assignable to type 'PersistOption'`, and in plain JavaScript `pod()` throws
  a `TypeError`, [`Rocket State: persist takes persist('key')`](/learn/practice/errors#persist-call),
  before any storage is read.
- `persist: undefined` and `persist: null` mean the pod is not persisted.
- What `persist()` returns works with the `pod()` of the same copy of the library only. Given to
  a pod of another copy it throws a `TypeError`,
  [`Rocket State: persist() and pod() come from two copies of rocket-state`](/learn/practice/errors#persist-two-copies),
  before any storage is read; see [one copy of the library](/reference/caveats#one-copy).
- One value given to two pods keeps both under its key, as the same key given twice would: each
  pod loads and writes on its own and has its own `isHydrated`, and the last write wins.
- Persistence is bundled only where `persist()` is used: an app that never calls it ships none of it.

Learn: [Keep state across reloads](/learn/state/persist#persist).

<p class="next">Next <a href="/reference/react">rocket-state/react</a></p>
