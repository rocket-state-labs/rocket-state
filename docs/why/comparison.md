---
title: Feature comparison
description: How Rocket State compares, feature by feature, with Legend-State, Zustand, Jotai, Valtio, MobX, Redux Toolkit, Recoil and React Context.
---

# Feature comparison

<p class="lede">A map of how each library answers the same questions: where state lives, how a component subscribes, how you derive, react, load and debug. For code side by side, pick your library under <a href="/from/">Coming from</a>.</p>

Each cell describes the library's own recommended way of doing the thing, in the versions used by the benchmark on [Speed](/why/speed).

## State and subscriptions

<div class="table-scroll rs-versus">

| | State lives in | A component subscribes to one field by | Change it by |
| :-- | :-- | :-- | :-- |
| <LibraryLogo id="rocket" />**Rocket State** | A pod: any value, with a child pod per key | Reading the child pod: `usePodValue(state$.user.name)` | `.set()` on any pod; the path to it is copied for you |
| <LibraryLogo id="legend" />Legend-State | An observable: any value, with a child per key | Reading the child observable | `.set()` on any observable |
| <LibraryLogo id="zustand" />Zustand | One store per `create()` | A selector function | `set()` with a partial object or an updater |
| <LibraryLogo id="jotai" />Jotai | Atoms, one per piece of state | Reading that atom; a derived atom for part of one | A setter from `useSetAtom` |
| <LibraryLogo id="valtio" />Valtio | A proxy object | Reading a property of a snapshot | Assigning to the proxy |
| <LibraryLogo id="mobx" />MobX | Observable objects, often classes | Reading a property inside an `observer` component | Assigning inside an action |
| <LibraryLogo id="reduxToolkit" />Redux Toolkit | One store made of slices | A selector function | Dispatching an action to a reducer |
| <LibraryLogo id="recoil" />Recoil | Atoms, one per piece of state | Reading that atom; a selector for part of one | A setter from `useSetRecoilState` |
| React Context | A value passed down by a provider | Not possible: every reader of a context re-renders when its value changes | `setState` in the component that owns it |

</div>

## Deriving, reacting, loading

<div class="table-scroll rs-versus">

| | Derived values | Side effects | Loading data |
| :-- | :-- | :-- | :-- |
| <LibraryLogo id="rocket" />**Rocket State** | `pod(() => ...)`: lazy, memoized | `satellite()`, `.onChange()`, `liftoff()` | `asyncPod()`: remembered arguments, only the newest request writes, `onCancel()` for any request library |
| <LibraryLogo id="legend" />Legend-State | Computed observables | `observe()`, `when()` | Async observables and a sync plugin system |
| <LibraryLogo id="zustand" />Zustand | Selectors | `subscribe()` | Async functions in the store that call `set()` |
| <LibraryLogo id="jotai" />Jotai | Derived atoms | `store.sub()`, or the separate `jotai-effect` package | Async atoms, with Suspense |
| <LibraryLogo id="valtio" />Valtio | Getters on the proxy | `subscribe()` | Async functions that assign to the proxy |
| <LibraryLogo id="mobx" />MobX | `computed` | `autorun()`, `reaction()`, `when()` | `flow` generators or async actions |
| <LibraryLogo id="reduxToolkit" />Redux Toolkit | `createSelector` | Listener middleware | `createAsyncThunk`, RTK Query |
| <LibraryLogo id="recoil" />Recoil | Selectors | Atom effects | Async selectors, with Suspense |
| React Context | `useMemo` | `useEffect` | `useEffect`, or a data-fetching library |

</div>

## Tooling and reach

<div class="table-scroll rs-versus">

| | Redux DevTools | Component-scoped state | React versions (peer dependency) |
| :-- | :-- | :-- | :-- |
| <LibraryLogo id="rocket" />**Rocket State** | Add `identify` to anything; each report names the API and what triggered it | `usePod()`, `useReducerPod()`, `useAsyncPod()` | 16.8 and later |
| <LibraryLogo id="legend" />Legend-State | See its documentation | Hooks such as `useObservable` | 16.8 and later |
| <LibraryLogo id="zustand" />Zustand | `devtools` middleware | A store created in a component and passed by context | 18 and later |
| <LibraryLogo id="jotai" />Jotai | Separate devtools package | Atoms scoped by a `Provider` | 18 and later |
| <LibraryLogo id="valtio" />Valtio | `devtools` utility | A proxy created in a component | 18 and later |
| <LibraryLogo id="mobx" />MobX | Separate devtools | `useLocalObservable` | 18 and 19 (`mobx-react-lite`) |
| <LibraryLogo id="reduxToolkit" />Redux Toolkit | Built in | Not its purpose; use React state | 18 and 19 (`react-redux`) |
| <LibraryLogo id="recoil" />Recoil | Its own snapshot tools | Atoms scoped by a `RecoilRoot` | 16.13.1 and later; does not run on 19 |
| React Context | React DevTools | It is component state | Every version |

</div>

## What the tables do not show {#beyond}

- **Your coding agent.** Rocket State ships an MCP server in the package: run `npx rocket-state mcp` and the agent driving your app reads each change, who made it and what it woke. See [Let a coding agent see your state](/learn/practice/mcp). It works for every library in these tables too: keep the one you chose, connect each store with one line, and the agent reads it the same way. See [Keep your state library, get the MCP server](/learn/practice/adapters).
- **Speed and memory.** Those are measured, not described: [Speed, memory and startup](/why/speed).
- **What runs beside it.** Redux has RTK Query; Jotai and Recoil lean on Suspense; Legend-State has sync plugins. Rocket State keeps to state and works next to whichever data-fetching or sync layer you already use. See [Trade-offs](/why/trade-offs#requests).

## Coming from one of these? {#coming-from}

Each guide puts your code and the same code in Rocket State side by side, and shows how to move one screen at a time while both libraries run.

<Cards columns="3">
<Card title="Redux Toolkit" href="/from/redux-toolkit">

Your slice reducers run as they are, read one field at a time.

</Card>
<Card title="Zustand" href="/from/zustand">

The same small modules, with no selectors to write.

</Card>
<Card title="Jotai" href="/from/jotai">

One pod holds what took many atoms.

</Card>
<Card title="MobX" href="/from/mobx">

Observables and reactions, as plain immutable values.

</Card>
<Card title="Valtio" href="/from/valtio">

The module shape stays; only the write changes.

</Card>
<Card title="Recoil" href="/from/recoil">

A way forward to React 19.

</Card>
<Card title="Legend-State" href="/from/legend-state">

The closest in design; much of the code changes only its import.

</Card>
<Card title="React Context" href="/from/context">

Keep your components; lose the re-renders.

</Card>
</Cards>

<p class="next">Next <a href="/why/react-compatibility">React 16.8 to 19</a></p>
