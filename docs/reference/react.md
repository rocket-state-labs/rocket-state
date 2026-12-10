---
title: rocket-state/react
description: Reference for the React entry point - usePodValue, the local pod hooks including useRefPod, useSyncedPod, useSatellite and the Satellite components.
---

# `rocket-state/react`

```ts
import {
  usePodValue,
  usePod,
  useRefPod,
  useReducerPod,
  useAsyncPod,
  useSyncedPod,
  useSatellite,
  Satellite,
  startHydration,
} from 'rocket-state/react';
import type {
  SatelliteProps,
  SatelliteEachComponent,
  SatelliteEachProps,
  ListPod,
  ListPodItems,
  ListItemPod,
  SatelliteEachMapProps,
  SatelliteEachSetProps,
  MapListPod,
  SetListPod,
  MapEntryKey,
  MapEntryPod,
  SetMember,
} from 'rocket-state/react';
```

Hooks and components for React 16.8 through 19, built on `useSyncExternalStore` (React's own on 18
and 19, the package's own version of it on 16.8 and 17). Every hook follows React's rules of hooks:
never call one conditionally.

<RenderScopeDiagram />

The entry also re-exports the types its hooks use, so a component file needs one import:

```ts
import type {
  UsePodValueOptions, EqualityComparator, SyncedPodOptions, Origin,
  Reducer, ReducerMiddleware, ReducerPod, ReducerPodOptions, ActionTypes, ActionCreator,
  AsyncFetcher, AsyncPod, AsyncPodOptions, AsyncPodState, CancelReason, CancelRequest,
} from 'rocket-state/react';
```

## `usePodValue()` {#usepodvalue}

```ts
function usePodValue<T>(
  source: PodSource<T>,
  isEqualOrOptions?: EqualityComparator<T> | UsePodValueOptions<T>,
): T;

interface UsePodValueOptions<T> extends IdentifyOptions {
  isEqual?: EqualityComparator<T> | undefined;
}
```

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `isEqual` | `EqualityComparator<T>` | `Object.is` | Return `true` to **skip** the re-render and keep the previous value |
| `identify` | `string` | none | Reports each change of the returned value as `usePodValue/<identify>`, with `{ value, triggeredBy }` |

- Returns the value of a pod, or of a selector function that reads pods, and re-renders the
  component when that result changes.
- A function as the second argument is shorthand for `{ isEqual: fn }`.
- A ref pod is no `PodSource`: it has no `get()` to follow, so passing one is a compile error.
- `isEqual` means the opposite of `shouldUpdate`: `true` skips.
- An inline selector is a new function every render, so it is evaluated again on each render and may
  close over current props. A stable selector or the same pod is not re-evaluated.
- A selector that throws while pods are updating is not thrown there; React re-runs it in render,
  where an error boundary can catch it.

Learn: [Read state in a component](/learn/react/use-pod-value#usepodvalue), [`isEqual`](/learn/react/use-pod-value#isequal).

## `usePod()` {#usepod}

```ts
function usePod<Compute extends () => unknown>(
  compute: Compute,
  shouldUpdateOrOptions?: Comparator<ReturnType<Compute>> | ComputedPodOptions<ReturnType<Compute>>,
): ComputedPod<ReturnType<Compute>>;
function usePod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedPod<T>;
function usePod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedPod<T>;
function usePod<T>(initialValue: T, shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>): Pod<T>;
function usePod<T>(
  compute: () => T,
  shouldUpdateOrOptions?: Comparator<T> | ComputedPodOptions<T>,
): ComputedPod<T>;
```

- Same arguments and options as [`pod()`](/reference/core#pod); a function creates a computed pod.
- Creates one pod per component instance on the first render and returns it on every render.
  Arguments of later renders are ignored.
- The pod is created with `restorable: false`: a bare `restorePods()` never resets it.
  `restorePods({ only: [pod$] })` and `pod$.reset()` do.
- `identify` reports as `usePod/<identify>`.

Learn: [`usePod()`](/learn/react/local-state#usepod).

## `useRefPod()` {#userefpod}

```ts
function useRefPod<T>(
  initialValue: T,
  options: PersistedPodOptions<T> & WhenFieldNamed<T, 'isHydrated'>,
): StrictPersistedRefPod<T>;
function useRefPod<T>(initialValue: T, options: PersistedPodOptions<T>): PersistedRefPod<T>;
function useRefPod<T>(initialValue: T, shouldUpdateOrOptions?: Comparator<T> | PodOptions<T>): RefPod<T>;
```

- Same arguments, options and result as [`refPod()`](/reference/core#refpod): a pod with no
  `get()`, read with `peek()`. Reading it, in render or anywhere, never re-renders a component.
- Creates one ref pod per component instance on the first render and returns it on every render.
  Arguments of later renders are ignored.
- A function is the value it holds. `set(fn)` takes `fn` for an updater, as on every pod: store a
  callback with `onSave$.set(() => onSave)`, since `onSave$.set(onSave)` calls `onSave`.
- The pod is created with `restorable: false`: a bare `restorePods()` never resets it.
  `restorePods({ only: [ref$] })` and `ref$.reset()` do.
- `identify` reports as `useRefPod/<identify>`, while the component is on screen.

Learn: [`useRefPod()`](/learn/react/ref-pod#userefpod).

## `useReducerPod()` {#usereducerpod}

```ts
function useReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State & WhenFieldNamed<State, 'dispatch'>,
  options?: ReducerPodOptions<State, Action>,
): StrictReducerPod<State, Action>;
function useReducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;
```

- Same arguments, options and result as [`reducerPod()`](/reference/reducer#reducerpod).
- Created once per component instance. Every dispatch runs the reducer of the **latest render
  React committed**: a render that is waiting in a transition does not change what a click on the
  screen runs. `initialState` and the options are read once.
- Never reset by a bare `restorePods()`.
- `identify` reports as `useReducerPod/<identify>`.

Learn: [`useReducerPod()`](/learn/actions/reducers#usereducerpod).

## `useAsyncPod()` {#useasyncpod}

```ts
function useAsyncPod<Data, Args extends ReadonlyArray<unknown>>(
  fetcher: AsyncFetcher<Data, Args>,
  options?: AsyncPodOptions<Data, Args>,
): AsyncPod<Data, Args>;
```

- Same arguments, options and result as [`asyncPod()`](/reference/async#asyncpod).
- Created once per component instance. Every request calls the fetcher of the **latest render
  React committed**. The options are read once: when a prop changes, call `.fetch()`.
- With `initialArgs`, the first fetch starts when the component mounts (in an effect), never during
  render, and `isLoading` is already `true` on the first render.
- On unmount, the request in flight is told `reason.unmounted` and nothing is written afterwards.
  A `.fetch()` on the pod of a component that has unmounted starts no request.
- On a server no effect runs, so nothing is fetched.
- Under `<StrictMode>` in development React mounts, unmounts and mounts again: the first request is
  told `reason.unmounted` and a new one starts.
- Never reset by a bare `restorePods()`.
- `identify` reports as `useAsyncPod/<identify>`.

Learn: [`useAsyncPod()`](/learn/async/fetch-data#useasyncpod).

## `useSyncedPod()` {#usesyncedpod}

```ts
function useSyncedPod<T>(
  value: T,
  shouldUpdateOrOptions?: Comparator<T> | SyncedPodOptions<T>,
): ReadonlyPod<T>;

interface SyncedPodOptions<T> extends IdentifyOptions {
  shouldUpdate?: Comparator<T> | undefined;
}
```

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `shouldUpdate` | `Comparator<T>` | `!Object.is(next, previous)` | Return `false` to keep the pod's current value. Called with the new value and the one React last committed; not called for an identical value. The function of the render that is running is used |
| `identify` | `string` | none | Reports each change as `useSyncedPod/<identify>`. Read once |

- Mirrors a value React owns (a prop, `useState`, another library's hook) into a read-only pod.
- The pod is updated during the render that received the new value, so reads in that render pass
  are already current. Other components, satellites and `.onChange()` listeners are notified in the
  commit that follows, in a layout effect, before paint (a passive effect on a server).
- If the render that updated the pod never commits, its value is never sent to anyone: the next
  render that commits, or the unmount, puts the pod back to the value React last committed.
- A function is stored as a value, never called and never turned into a computed pod.
- One pod per component instance, created with `restorable: false`.
- Both options can be combined. A function as the second argument is shorthand for
  `{ shouldUpdate: fn }`.

Learn: [Bring props and other hooks into pods](/learn/react/synced-pod#usesyncedpod).

## `startHydration()` {#starthydration}

```ts
function startHydration(): void;
```

- Says that server HTML is about to be hydrated which shows what the pods hold **now**. Call it
  right before `hydrateRoot()`.
- From then on, a part of that HTML that React hydrates late renders what the pods held at the
  call, whatever was written since, and the current values right after: React keeps its DOM.
- Without it, hydration is taken to start the first time React hydrates a component that reads a
  pod. A page whose first part reads none, and a root hydrated later from newer HTML, need the call.
  A root whose HTML came with the page
  [must not have it](/learn/react/server-rendering#starthydration).
- `renderToString()` in a browser needs nothing: it renders what the pods hold now.

Learn: [Say where hydration starts](/learn/react/server-rendering#starthydration).

## `useSatellite()` {#usesatellite}

```ts
function useSatellite(effect: SatelliteEffect, options?: SatelliteOptions): void;
```

| Option | Type | Description |
| :-- | :-- | :-- |
| `identify` | `string` | Reports each run as `useSatellite/<identify>`, with `{ triggeredBy }`. Read once |

- Starts a satellite after mount, in an effect, and disconnects it on unmount (running its pending
  cleanup).
- Every run calls the effect of the **latest render React committed**, so it sees the props that
  are on screen. A new prop alone does not trigger a run; the next change of a pod it read does.
- Under `<StrictMode>` exactly one satellite stays live.

Learn: [Side effects in a component](/learn/react/use-satellite#usesatellite).

## `Satellite` {#satellite}

```ts
const Satellite: ((props: SatelliteProps) => ReactElement | null) & {
  Each: SatelliteEachComponent;
};

// A list's rows, and a Map's or a Set's once enableMapsAndSets() of
// rocket-state/collections/react was called
interface SatelliteEachComponent {
  <MapPod extends MapListPod>(props: SatelliteEachMapProps<MapPod>): ReactElement | null;
  <SetPod extends SetListPod>(props: SatelliteEachSetProps<SetPod>): ReactElement | null;
  <List extends ListPod>(props: SatelliteEachProps<List>): ReactElement | null;
}

interface SatelliteProps extends IdentifyOptions {
  children: PodSource<ReactNode>;
}
```

| Prop | Type | Description |
| :-- | :-- | :-- |
| `children` | `PodSource<ReactNode>` | A pod (its value is rendered) or a render function (its result is rendered) |
| `identify` | `string` | Reports each re-render caused by a pod as `Satellite/<identify>`, with `{ triggeredBy }`, plus `value` for a pod child |

- Re-renders only itself, never its parent, when a pod it read changes.
- Adds no wrapper element, so it works inside DOM text and inside a React Native `<Text>`.
- The render function runs only during React's render, tracked, once per render. It is the closure
  of the parent's latest render, so it may read props.
- Do not call hooks in the render function. Read pods with `.get()`.

Learn: [Re-render one piece of a component](/learn/react/satellite#satellite).

### `Satellite.Each` {#satellite-each}

```ts
type ListPod = ReadonlyPodMethods<ReadonlyArray<unknown> | null | undefined> & {
  readonly [index: number]: unknown;
};

type ListPodItems<List extends ListPod> = NonNullable<ReturnType<List['get']>>;

// The pod a row is given. A row exists only for an item that is there, so for a list
// that may be `null` its value is the item, never `undefined` on account of the list
type ListItemPod<List extends ListPod> = [ReturnType<List['get']>] extends [
  ListPodItems<List>
]
  ? List[number]
  : List extends { set: unknown }
    ? Pod<ListPodItems<List>[number]>
    : ReadonlyPod<ListPodItems<List>[number]>;

interface SatelliteEachProps<List extends ListPod> {
  pod: List;
  keyExtractor?: (item: ListPodItems<List>[number], index: number) => Key;
  children: (item$: ListItemPod<List>, index: number) => ReactNode;
}
```

| Prop | Type | Description |
| :-- | :-- | :-- |
| `pod` | `List` | A pod holding an array: writable, read-only or computed, possibly `null` or `undefined` |
| `keyExtractor` | `(item, index) => Key` | Stable identity of an item. Rows follow their item on reorder |
| `children` | `(item$, index) => ReactNode` | Renders one row from the item's pod |

| Mode | Rows keyed by | Container re-renders when |
| :-- | :-- | :-- |
| With `keyExtractor` | `keyExtractor(item, index)` | The list or one of its direct items is replaced |
| Without | The item's pod (rows are recycled) | The length changes. A same-length change updates rows in place |

- A row re-renders when a pod its render function read changes. In both modes, item pods follow
  their items when the list resizes, so removing or inserting an item re-renders no surviving row,
  also when one launch removes as many rows as it adds. One write that replaces the list by
  another of the same length is matched by position.
- A computed list keeps the rows of the items that stay, also when it comes out as long as it was.
- `index` is passed only when `children` declares a second parameter. A function declaring exactly
  `(item$)` receives `-1`. That is what lets its rows stay still when their position shifts: a
  row that was never told its index has nothing to render again when a row above it is removed.
- A row whose item left the list is unmounted without its function being called again.
- Rows receive read-only item pods when `pod` is read-only (a view, a reducer pod, a computed pod).
- No `identify`. Label a `<Satellite>` or `usePodValue()` inside the row instead.
- Do not call hooks in the row function. Render a component instead:
  `{(item$) => <Row item$={item$} />}`.

Learn: [Render long lists](/learn/react/lists#satellite-each), [`keyExtractor`](/learn/react/lists#keyextractor).

#### Over a `Map` or a `Set` {#satellite-each-collections}

```ts
// Any pod holding a Map or a Set: writable or read-only, possibly null or undefined
type MapListPod = ReadonlyPodMethods<ReadonlyMap<unknown, unknown> | null | undefined>;
type SetListPod = ReadonlyPodMethods<ReadonlySet<unknown> | null | undefined>;

interface SatelliteEachMapProps<MapPod extends MapListPod> {
  pod: MapPod;
  children: (value$: MapEntryPod<MapPod>, key: MapEntryKey<MapPod>) => ReactNode;
}

interface SatelliteEachSetProps<SetPod extends SetListPod> {
  pod: SetPod;
  children: (item$: ReadonlyPod<SetMember<SetPod>>, item: SetMember<SetPod>) => ReactNode;
}
```

`MapEntryPod<MapPod>` is `Pod<Value>`, or `ReadonlyPod<Value>` for a read-only pod;
`MapEntryKey<MapPod>` is the `Map`'s key type and `SetMember<SetPod>` the `Set`'s item type.

| Prop | Type | Description |
| :-- | :-- | :-- |
| `pod` | `MapPod`, `SetPod` | A pod holding a `Map` or a `Set`: writable, read-only or computed, possibly `null` or `undefined` |
| `children` | `(value$, key) => ReactNode`, `(item$, item) => ReactNode` | Renders one row: from the entry's pod and its key, or from a read-only pod of the member and the member |

- Needs [`enableMapsAndSets()`](/reference/collections#enablemapsandsets) of
  `rocket-state/collections/react`. Without it, the list throws an error that names the switch
  and the entry to import it from.
- One row per entry, in the collection's order. `value$` is `map$.get(key)`, the same pod, and
  `key` is the key as it is (a number stays a number, an object stays that object).
- A row belongs to its key: it keeps its DOM node and its state for as long as its key is in the
  collection. A new order moves the rows, and renders none of them.
- Only a row that read what changed renders: a field of one entry renders that row, a key added
  renders the new row, a key taken out removes its row. The component that renders the list
  never renders for a change of the collection.
- No `keyExtractor`: the key is the row's. A function declaring exactly `(value$)` is not passed
  the key.
- Rows receive read-only entry pods when `pod` is read-only.

Learn: [Look things up by key](/learn/state/maps-and-sets#satellite-each).

<p class="next">Next <a href="/reference/async">rocket-state/async</a></p>
