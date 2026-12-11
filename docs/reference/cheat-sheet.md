---
title: Every export on one page
description: Every function, hook, component, option and pod method of Rocket State, one line each, with where to learn it.
---

# Every export on one page

One line per export, grouped by import path, each linked to the page that teaches it. Exact
signatures are on the reference page of each import path.

<EntryPoints />

## `rocket-state`

```ts
import { pod, refPod, satellite, liftoff, launchPods, restorePods, origin, persist } from 'rocket-state';
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `pod(value, options?)` | Create a pod: a reactive value whose objects and arrays have a child pod per key | [Hold a value](/learn/state/hold-a-value#pod) |
| `pod(() => ...)` | Derive a lazy, read-only value from other pods; glitch-free | [Derive state](/learn/state/derive#computed) |
| `refPod(value, options?)` | A pod with no `.get()`, read with `.peek()`: a value code needs that nothing re-runs for. A function given to it is its value; store a new one with `.set(() => fn)` | [Remember a value without re-rendering](/learn/react/ref-pod#refpod) |
| `satellite(effect, options?)` | Run code now and again whenever a pod it read changes. Returns `[stop, start]` | [Run code when state changes](/learn/state/react-to-changes#satellite) |
| `liftoff(source, onReady?, options?)` | Wait until a pod or selector is truthy, then run once (or resolve a promise). With `onReady`, returns `[cancel, land]` | [Wait until something is true](/learn/state/liftoff#liftoff) |
| `launchPods(work, origin?)` | Make many updates as one launch, so each reaction runs once | [Update many things, react once](/learn/state/launch-pods#launchpods) |
| `restorePods(options?, origin?)` | Reset every changed pod, or `only` / `except` some, in one launch | [Undo, reset and restore](/learn/state/restore-pods#restorepods) |
| `origin(name)` | Name the place a write is made from. Passed as the last argument of any write; your coding agent and Redux DevTools show it on that change | [Name where a change came from](/learn/practice/origin#origin) |
| `persist(key)`, `persist({ key, storage })` | Keep a pod in storage across reloads: pass the result as the `persist` option of `pod()` or `usePod()` | [Keep state across reloads](/learn/state/persist#persist) |

Reference: [`rocket-state`](/reference/core).

## `rocket-state/react`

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
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `usePodValue(source, isEqualOrOptions?)` | Read a pod or selector in a component; re-render when the result changes | [Read state in a component](/learn/react/use-pod-value#usepodvalue) |
| `usePod(value, options?)` | A pod owned by one component instance | [State owned by one component](/learn/react/local-state#usepod) |
| `useRefPod(value, options?)` | A ref pod owned by one component instance: the `useRef` of pods, which renders nothing when written | [Remember a value without re-rendering](/learn/react/ref-pod#userefpod) |
| `useReducerPod(reducer, initialState, options?)` | A reducer pod owned by one component instance | [Redux-style reducers](/learn/actions/reducers#usereducerpod) |
| `useAsyncPod(fetcher, options?)` | An async pod owned by one component; fetches on mount, cancels on unmount | [Fetch data](/learn/async/fetch-data#useasyncpod) |
| `useSyncedPod(value, options?)` | Mirror a prop, `useState` or another hook's value into a read-only pod, in the same render | [Bring props and other hooks into pods](/learn/react/synced-pod#usesyncedpod) |
| `useSatellite(effect, options?)` | A satellite that lives as long as the component is mounted | [Side effects in a component](/learn/react/use-satellite#usesatellite) |
| `<Satellite>` | Re-render one piece of a component, not the whole component | [Re-render one piece of a component](/learn/react/satellite#satellite) |
| `<Satellite.Each>` | Render a list where a change re-renders only the row it touches | [Render long lists](/learn/react/lists#satellite-each) |
| `startHydration()` | Call right before `hydrateRoot()`: the HTML shows what the pods hold now | [Say where hydration starts](/learn/react/server-rendering#starthydration) |

Reference: [`rocket-state/react`](/reference/react).

## `rocket-state/async`

```ts
import { asyncPod, onCancel } from 'rocket-state/async';
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `asyncPod(fetcher, options?)` | Reactive `data`, `error`, `isLoading`, `isReady` for an async function; only the newest request writes | [Fetch data](/learn/async/fetch-data#asyncpod) |
| `onCancel(cancelRequest)` | Inside a fetcher, say how to cancel its request (abort a `fetch`, cancel a call) | [Fetch data](/learn/async/fetch-data#oncancel) |

Reference: [`rocket-state/async`](/reference/async).

## `rocket-state/reducer`

```ts
import { reducerPod } from 'rocket-state/reducer';
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `reducerPod(reducer, initialState, options?)` | A Redux-style pod that changes only through `dispatch()`; only changed leaves notify | [Redux-style reducers](/learn/actions/reducers#reducerpod) |

Reference: [`rocket-state/reducer`](/reference/reducer).

## `rocket-state/collections`

```ts
import { enableMapsAndSets } from 'rocket-state/collections';
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `enableMapsAndSets()` | Call once at startup: a pod that holds a `Map` or a `Set` becomes a pod of its entries, `users$.get(id).name.set('Ada')`, `tags$.add('red')` | [Look things up by key](/learn/state/maps-and-sets#enablemapsandsets) |
| `enableMapsAndSets()` from `rocket-state/collections/react` | The same, for a React app that also lists a `Map` or a `Set` with `<Satellite.Each>` | [Look things up by key](/learn/state/maps-and-sets#satellite-each) |

Reference: [`rocket-state/collections`](/reference/collections).

## `rocket-state/devtools`

```ts
import { rocketStateReduxDevTools, broadcast } from 'rocket-state/devtools';
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `rocketStateReduxDevTools` | Report everything created with `identify`: `.enable()`, `.disable()`, `.isEnabled()` | [Debug with Redux DevTools](/learn/practice/devtools#rocketstatereduxdevtools) |
| `enable({ mcp })` | Report to `npx rocket-state mcp`, where a coding agent reads it | [Let a coding agent see your state](/learn/practice/mcp#mcp-option) |
| `broadcast(name, payload?, origin?)` | Report an event that changes no state, a checkout started or a socket closed, to both. Does nothing until `.enable()` | [Debug with Redux DevTools](/learn/practice/devtools#broadcast) |

Reference: [`rocket-state/devtools`](/reference/devtools), [the MCP server](/reference/mcp).

## `rocket-state/adapters`

```ts
import { rocketStateMcp, broadcast, reportStore, reportErrors } from 'rocket-state/adapters';
import { reduxReporter, reportReduxStore } from 'rocket-state/adapters/redux';
import { zustandReporter, reportZustandStore } from 'rocket-state/adapters/zustand';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import { reportJotaiAtoms, reportJotaiFamily } from 'rocket-state/adapters/jotai';
import { ReportRecoilState, useReportRecoilState } from 'rocket-state/adapters/recoil';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { xstateInspector, reportXStateActor, reportXStateStore } from 'rocket-state/adapters/xstate';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import { useState, useReducer, useMemo, useReport, reportRootErrors } from 'rocket-state/adapters/react';
```

| Export | What it is for | Learn |
| :-- | :-- | :-- |
| `rocketStateMcp` | Turn on the MCP session of an app that keeps its state in other libraries: `.enable()`, `.disable()`, `.isEnabled()` | [Keep your state library](/learn/practice/adapters#rocketstatemcp) |
| `broadcast(name, payload?, originName?)` | Report an event that changes no state, in an app without pods | [Keep your state library](/learn/practice/adapters#broadcast) |
| `reportStore(subscribe, getSnapshot, { identify })` | Report any other store, with the cause of a change where `describeChange` says | [Any other store](/learn/practice/adapters#reportstore) |
| `reportErrors()` | Report what the app throws and nothing catches | [What threw](/learn/practice/adapters#reporterrors) |
| `reduxReporter({ identify })` | A Redux middleware that reports the store and every action. Put it last | [Redux](/learn/practice/adapters#redux) |
| `reportReduxStore(store, { identify })` | Report a Redux store you cannot add a middleware to | [Reference](/reference/adapters#reportreduxstore) |
| `zustandReporter({ identify })` | A Zustand middleware that reports the store and the action of each change | [Zustand](/learn/practice/adapters#zustand) |
| `reportZustandStore(store, { identify })` | Report a Zustand store you cannot add a middleware to | [Zustand](/learn/practice/adapters#zustand) |
| `reportMobxObservable(observable, { identify })` | Report a MobX observable or store, with the name of each action | [MobX](/learn/practice/adapters#mobx) |
| `reportValtioProxy(proxy, { identify })` | Report a Valtio `proxy()` | [Valtio](/learn/practice/adapters#valtio) |
| `reportJotaiAtoms(store, { Label: atom })`, `reportJotaiFamily()` | Report Jotai atoms, each under its key, or every member of a family | [Jotai](/learn/practice/adapters#jotai) |
| `<ReportRecoilState />`, `useReportRecoilState()` | Report the atoms of a `<RecoilRoot>`, and its selectors, from inside it | [Recoil](/learn/practice/adapters#recoil) |
| `reportLegendObservable(observable, { identify })` | Report a Legend-State observable, and its sync state | [Legend-State](/learn/practice/adapters#legend-state) |
| `xstateInspector({ identify })`, `reportXStateActor()` | Report an XState actor and its children, and every event of its system | [XState](/learn/practice/adapters#xstate) |
| `reportXStateStore(store, { identify })` | Report a store or an atom of XState Store | [XState](/learn/practice/adapters#xstate) |
| `reportQueryClient(client, { identify })` | Report every query and mutation of a TanStack Query client | [TanStack Query](/learn/practice/adapters#tanstack-query) |
| `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic` | React's hooks, which report their value given `{ identify }` as one more, last argument | [React's own hooks](/learn/practice/adapters#react) |
| `useReport(value, { identify })`, `<Report />` | Report any value a component has committed | [React's own hooks](/learn/practice/adapters#react) |
| `reportRootErrors()` | The error callbacks of a React root, which report what React caught | [What threw](/learn/practice/adapters#reporterrors) |

Reference: [`rocket-state/adapters`](/reference/adapters).

## Pod methods

| Method | On | What it is for | Learn |
| :-- | :-- | :-- | :-- |
| `.get()` | Every pod but a ref pod | Read the value and subscribe the running reaction | [Hold a value](/learn/state/hold-a-value#get) |
| `.peek()` | Every pod | Read the value without subscribing | [Hold a value](/learn/state/hold-a-value#peek) |
| `.set(valueOrUpdater)` | Writable pods, ref pods | Replace the value, or derive it from the previous one. A function is always an updater: store one with `.set(() => fn)` | [Hold a value](/learn/state/hold-a-value#set) |
| `.onChange(listener, options?)` | Every pod | Call a function with `(value, previousValue)` after a change, once per launch. Returns `[unsubscribe, subscribe]` | [Run code when state changes](/learn/state/react-to-changes#onchange) |
| `.snapshot()` | Every pod | Take a deep copy for a later `.restore()` | [Undo, reset and restore](/learn/state/restore#snapshot) |
| `.restore(snapshot)` | Writable pods | Put a snapshot back | [Undo, reset and restore](/learn/state/restore#restore) |
| `.reset()` | Writable pods | Go back to the creation-time value | [Undo, reset and restore](/learn/state/restore#reset) |
| `.hydrate(value)` | Writable pods | Load server or stored state as one change | [Server rendering](/learn/react/server-rendering#hydrate) |
| `.readonly()` | Writable pods | Get a view with the same reads and no writes | [Reach into objects](/learn/state/objects#readonly) |
| `.push(...items)` | Array pods | Append items; returns the new length | [Work with lists](/learn/state/lists#push) |
| `.remove(shouldRemove)` | Array pods | Remove matching items; returns them | [Work with lists](/learn/state/lists#remove) |
| `.length` | Array pods | The length, as its own read-only pod | [Work with lists](/learn/state/lists#length) |
| `.get(key)` | `Map` pods | The pod of one entry, the same pod every time | [Look things up by key](/learn/state/maps-and-sets#get-key) |
| `.set(key, value)` | `Map` pods | Write one entry; returns the pod | [Look things up by key](/learn/state/maps-and-sets#set-key) |
| `.add(item)` | `Set` pods | Add a member; returns the pod | [Look things up by key](/learn/state/maps-and-sets#add) |
| `.delete(key)`, `.clear()` | `Map` and `Set` pods | Take one entry or member out (`true` if it was there), or all of them | [Look things up by key](/learn/state/maps-and-sets#set-key) |
| `.has(key)` | `Map` and `Set` pods | Whether a key is there; its reader runs when the key arrives or leaves | [Look things up by key](/learn/state/maps-and-sets#has) |
| `.size` | `Map` and `Set` pods | The number of entries, a tracked number | [Look things up by key](/learn/state/maps-and-sets#size) |
| `.isHydrated` | Persisted pods | A read-only pod that turns `true` once stored state has loaded | [Keep state across reloads](/learn/state/persist#ishydrated) |
| `.dispatch((type) => action)` | Reducer pods | Send an action through the reducer and middleware. `type.SET` is `'SET'`: no action types to import | [Redux-style reducers](/learn/actions/reducers#dispatch) |
| `.fetch(...args)` | Async pods | Start a request with new arguments and remember them | [Fetch data](/learn/async/fetch-data#fetch) |
| `.refetch()` | Async pods | Start a request with the remembered arguments | [Fetch data](/learn/async/fetch-data#refetch) |
| `.cancel()` | Async pods | Stop waiting for the request in flight | [Fetch data](/learn/async/fetch-data#cancel) |

## Options

| Option | Accepted by | What it is for | Learn |
| :-- | :-- | :-- | :-- |
| `identify` | `pod()`, `refPod()`, `satellite()`, `liftoff()`, `.onChange()`, `reducerPod()`, `asyncPod()`, every hook, `<Satellite>` (not `<Satellite.Each>`: label what is inside a row) | Name it for your coding agent and for Redux DevTools | [Debug with Redux DevTools](/learn/practice/devtools#identify) |
| `shouldUpdate` | `pod()`, `usePod()`, `refPod()`, `useRefPod()`, `useSyncedPod()` | Decide whether a new value counts as a change; `true` applies it | [Decide what counts as a change](/learn/state/should-update#shouldupdate) |
| `persist` | `pod()`, `usePod()`, `refPod()`, `useRefPod()` | Keep the value in storage across reloads: `persist: persist('settings')` | [Keep state across reloads](/learn/state/persist#persist) |
| `restorable` | `pod()`, `refPod()` | `false` leaves the pod out of a bare `restorePods()`. Pods made by `usePod()`, `useRefPod()`, `useReducerPod()` and `useAsyncPod()` are always left out | [Undo, reset and restore](/learn/state/restore-pods#restorable) |
| `isEqual` | `usePodValue()` | Decide whether a new result is equal; `true` skips the re-render | [Read state in a component](/learn/react/use-pod-value#isequal) |
| `keyExtractor` | `<Satellite.Each>` | Give rows a stable key so they follow their item on reorder | [Render long lists](/learn/react/lists#keyextractor) |
| `initialArgs`, `initialData` | `asyncPod()`, `useAsyncPod()` | Fetch at once with these arguments; the data before the first result | [Fetch data](/learn/async/fetch-data#asyncpod) |
| `middleware` | `reducerPod()`, `useReducerPod()` | Observe every dispatch after it is applied | [Redux-style reducers](/learn/actions/reducers#middleware) |
| `devtools` | `reducerPod()`, `useReducerPod()` | `false` silences a labelled reducer pod in DevTools | [Reference](/reference/reducer#reducerpod) |

### What is read-only {#read-only}

Readers get pods, writers get functions. Each of these has no write method, in the types and at run time:

| Surface | What readers get | How it changes |
| :-- | :-- | :-- |
| `pod$.readonly()` | The pod and its children | Functions exported by the owning module |
| A computed pod, `pod(() => ...)` | Its derived value | Its source pods |
| `list$.length` | The length of a list | `.set()`, `.push()`, `.remove()` on the list |
| `pod$.isHydrated` | Whether stored state has loaded | The persistence layer |
| `useSyncedPod(value)` | A value React owns, as a pod | The React state or prop it mirrors |
| `reducerPod(...)` | The state and its children | `.dispatch()` only |
| `asyncPod(...)` | `state`, `data`, `error`, `isLoading`, `isReady` | `.fetch()`, `.refetch()`, `.cancel()` only |

### Options by API {#options-by-api}

Every combination within a row is valid.

| API | Comparator | `identify` | Other options |
| :-- | :-- | :-- | :-- |
| `pod(value, ...)` | `shouldUpdate` | Yes | `persist`, `restorable` |
| `usePod(value, ...)` | `shouldUpdate` | Yes | `persist` (it is never restorable) |
| `refPod(value, ...)` | `shouldUpdate` | Yes | `persist`, `restorable` |
| `useRefPod(value, ...)` | `shouldUpdate` | Yes | `persist` (it is never restorable) |
| `pod(() => ..., ...)`, `usePod(() => ..., ...)` | `shouldUpdate` | Yes | none |
| `useSyncedPod(value, ...)` | `shouldUpdate` | Yes | none |
| `usePodValue(source, ...)` | `isEqual` | Yes | none |
| `.onChange()`, `satellite()`, `liftoff()`, `useSatellite()`, `<Satellite>` | none | Yes | none |
| `reducerPod(reducer, initialState, ...)` | none | Yes | `devtools`, `middleware` |
| `asyncPod(fetcher, ...)` | none | Yes | `initialArgs`, `initialData` |

Every method that changes state also takes an `origin(name)` as its last argument: `.set()`, `.push()`,
`.remove()`, `.add()`, `.delete()`, `.clear()`, `.restore()`, `.reset()`, `.hydrate()`, `.dispatch()`,
`.fetch()`, `.refetch()` and `.cancel()`.

Options combine: `pod(0, { identify: 'Score', shouldUpdate: (next, previous) => next > previous, persist: persist('score') })`.
See [Combining options](/learn/state/should-update#combining-options).

## Types

Every public type is exported from `rocket-state`, and each subpath re-exports the ones it uses.
`rocket-state/react` adds the types of `<Satellite>` and `<Satellite.Each>` (`SatelliteProps`,
`SatelliteEachProps`, `ListPod`, `SatelliteEachMapProps`, and the rest). The
full list with definitions is on [Types](/reference/types); the two you will type most are
[`Pod<T>`](/learn/practice/typescript#pod-type) and [`ReadonlyPod<T>`](/learn/practice/typescript#readonlypod-type).
`Origin` is what [`origin()`](/reference/core#origin) returns: a value of its own kind, so a write can tell it from an item or an argument.

## Stability and support {#stability}

| | |
| :-- | :-- |
| **Versions** | Semantic versioning, chosen from the commits by the release tooling. The first releases are pre-releases, alpha and then beta, each numbered after the last (`alpha.3`, `alpha.4`), and any of them may change the API. From the first full release on: a fix is a patch, a feature a minor, and only a breaking change a major, or a minor while the version is below 1.0 |
| **React** | 16.8.0 through 19, with one build; the whole suite runs on 16.8.0, 17, 18 and 19 for every change. See [React 16.8 to 19](/why/react-compatibility) |
| **Dependencies** | None at run time. `react` is a peer of `rocket-state/react` only |
| **Module formats** | ES modules and CommonJS for every entry point, each with its own types; resolved under `bundler`, `node16` and `node10` on every change |
| **Size** | Every entry point is held under a limit that fails the build: the picture at the top of this page reads those limits |
| **Server and native** | No module touches a browser global when imported. Checked against a [Next.js app](/learn/react/server-rendering) and a [React Native app](/learn/react/react-native) built from the published files |

The details that are easy to trip over, each with its reason, are on [Caveats](/reference/caveats).

<p class="next">Next <a href="/reference/core">rocket-state</a></p>
