---
title: rocket-state/adapters
description: Reference for rocketStateMcp, broadcast(), reportStore(), reportErrors() and the adapters of Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's hooks - what each reports to the MCP server, and when.
---

# `rocket-state/adapters`

```ts
import {
  rocketStateMcp,
  broadcast,
  reportStore,
  reportErrors,
  defaultRedactedKeys,
} from 'rocket-state/adapters';
import { reduxReporter, reportReduxStore } from 'rocket-state/adapters/redux';
import { zustandReporter, reportZustandStore } from 'rocket-state/adapters/zustand';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import { reportJotaiAtoms, reportJotaiFamily } from 'rocket-state/adapters/jotai';
import { ReportRecoilState, useReportRecoilState } from 'rocket-state/adapters/recoil';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { xstateInspector, reportXStateActor, reportXStateStore } from 'rocket-state/adapters/xstate';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import {
  useState,
  useReducer,
  useMemo,
  useActionState,
  useOptimistic,
  useReport,
  Report,
  reportRootErrors,
} from 'rocket-state/adapters/react';
```

Reports the state of another library to [the MCP server](/reference/mcp), where a coding agent reads it with the same tools as a pod's. Each library has an import path of its own, and none of them loads Rocket State's engine. A store of the app's own, or of a library with no adapter, is reported with [`reportStore()`](#reportstore). Learn: [Keep your state library, get the MCP server](/learn/practice/adapters).

<AdapterEntries />

## `rocketStateMcp` {#rocketstatemcp}

```ts
const rocketStateMcp: RocketStateMcp;

interface RocketStateMcp {
  enable(options?: McpSessionOptions): void;
  disable(): void;
  isEnabled(): boolean;
}

type McpSessionOptions = McpOptions & {
  name?: string | undefined;
};
```

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Shop', redact: [...defaultRedactedKeys, 'iban'] });
}
```

The switch of an app that keeps its state in other libraries: it starts the session every adapter reports to.

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `name` | `string` | `'Rocket State'` | The name `status` shows for the app |
| `port` | `number` | `7717` | The port `npx rocket-state mcp` listens on |
| `host` | `string` | `'127.0.0.1'` | The machine the server runs on, as the app reaches it |
| `lru` | `number` | `100` | How many events the server keeps before it drops the oldest |
| `only` | `ReadonlyArray<string>` | none | Report only these labels, `broadcast()` names and origin names, each matched whole |
| `except` | `ReadonlyArray<string>` | none | Report everything but these |
| `redact` | `false`, or a list of strings and `RegExp`s | `defaultRedactedKeys` | The keys whose values never leave the app: [What is never sent](/reference/mcp#redact) |

| Method | Description |
| :-- | :-- |
| `enable(options?)` | Starts the session, and tells it what every store connected so far holds. Does nothing when a session is already on, the one the DevTools bridge started included: that session is joined, and its options stay |
| `disable()` | Ends the session this switch started. A session the DevTools bridge started is left on |
| `isEnabled()` | `true` while a session is on, whichever switch started it |

- **One session per program.** An app that has pods as well starts it with
  [`rocketStateReduxDevTools.enable({ mcp })`](/reference/devtools#rocketstatereduxdevtools), and
  every adapter reports to that session. The bridge's `enable({ mcp })` replaces a session this
  switch started, and the new session is told what every store holds.
- **`only` and `except` take the labels given to the stores**, and the names of origins, each
  matched whole. `only` and `except` together are a type error. An error
  [`reportErrors()`](#reporterrors) reports is no store: it is sent under `only` too, and
  `except` leaves one out by its kind (`except: ['unhandled rejection']`).
- It loads the sender alone: no pod, no satellite, no tracking. Behind a
  `process.env.NODE_ENV` check, a production build carries none of it.

## `broadcast()` {#broadcast}

```ts
function broadcast(name: string, payload?: unknown, originName?: string): void;
```

```ts
import { broadcast } from 'rocket-state/adapters';

broadcast('checkout started', { cartId: 'c1' }, 'CheckoutButton');
```

Reports an event that changes no state. The server lists it as `broadcast/<name>`, with the payload as `action` and `originName` as `origin`:

```json
{
  "id": 32666151283044,
  "msSinceSessionStart": 306,
  "type": "broadcast/checkout started",
  "origin": "CheckoutButton",
  "action": { "cartId": "c1" }
}
```

- The `broadcast()` of an app without pods: it reaches the session through the sender and loads
  none of the engine. An app with pods uses the one of
  [`rocket-state/devtools`](/reference/devtools#broadcast), which takes an `origin()` and also
  reaches the Redux DevTools extension. Either reaches the session that is on.
- It does nothing until a session is on, keeps nothing for later, and never throws into the code
  that calls it. A `name` that is not a string reports nothing.
- An app that calls it everywhere and turns the session on behind a build-time check ships the
  function and none of the sender.

## `reportStore()` {#reportstore}

```ts
function reportStore<ListenerArguments extends unknown[] = unknown[]>(
  subscribe: (listener: (...listenerArguments: ListenerArguments) => void) => StoreSubscription,
  getSnapshot: () => unknown,
  options: ReportStoreOptions<ListenerArguments>,
): () => void;

type StoreSubscription =
  | (() => void)
  | { unsubscribe(): void }
  | { remove(): void }
  | { destroy(): void }
  | undefined
  | void;

interface ReportStoreOptions<ListenerArguments extends unknown[] = unknown[]> {
  identify: string;
  describeChange?:
    | ((...listenerArguments: ListenerArguments) => StoreChangeCause | undefined)
    | undefined;
}

interface StoreChangeCause {
  action?: unknown;
  origin?: string | undefined;
}
```

```ts
import { reportStore } from 'rocket-state/adapters';

type SearchState = { query: string; results: string[] };

let searchState: SearchState = { query: '', results: [] };
const listeners = new Set<(reason: string) => void>();

export const search = {
  subscribe(listener: (reason: string) => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => searchState,
  set(next: Partial<SearchState>, reason: string) {
    searchState = { ...searchState, ...next };
    listeners.forEach((listener) => listener(reason));
  },
};

reportStore(search.subscribe, search.getSnapshot, {
  identify: 'Search',
  describeChange: (reason) => ({ action: { type: reason }, origin: 'SearchBox' }),
});
```

Reports any store by the two functions React's `useSyncExternalStore` takes: `subscribe`, which is given a listener, and `getSnapshot`, which returns what the store holds now. Its events are `store/<label>`. Returns the function that ends it. For a store of the app's own, and for a library with no adapter: see [Libraries with no adapter](#no-adapter).

| Option | Description |
| :-- | :-- |
| `identify` | The label |
| `describeChange` | Called with what the library hands its listener, at a change reported to a session that is on. What it returns is the change's `action` and `origin`. A change for which it returns nothing, or throws, is reported without them. Its parameters type the listener |

- **`subscribe` may return** the function that removes the listener, or an object with an
  `unsubscribe`, `remove` or `destroy` method (RxJS, XState, React Native's events), or nothing.
  The method is called on its object.
- **It touches the store only once a session is on.** `subscribe` is called when a session first
  reads the store: at the call if one is on, or as one starts. A listener can cost the app or
  change what it does (it mounts a Nanostores store, starts a cold observable). From then on it
  stays subscribed, through the end of that session and those that follow, until the function it
  returned is called. `getSnapshot` is called only while a session is on: as a session reads the
  store, and after every call of the listener.
- **A library that calls its listener as it is added** (a `BehaviorSubject`, a signal's
  `subscribe`) reports nothing for that call: the snapshot read right after it does.
- What `getSnapshot` returns is written down at once, so a store that changes its state in place
  is reported as it was then. A `getSnapshot` that throws is one report that is not made.
- Nothing names a change but `describeChange`: without it, the server shows what changed.

## `reportErrors()` {#reporterrors}

```ts
function reportErrors(options?: ReportErrorsOptions): () => void;

interface ReportErrorsOptions {
  uncaught?: boolean | undefined;
  unhandledRejections?: boolean | undefined;
}
```

```ts
import { reportErrors, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable();
  reportErrors();
}
```

Reports what the app throws and nothing catches: a coding agent driving an app whose console it cannot read (React Native, a Node process, a page it does not watch) learns that something threw, and what. Each is an event of its own, `error/uncaught` or `error/unhandled rejection`, with `error` and the action `{ message, name, source }`, and `status` counts them:

```json
{
  "id": 32666151283046,
  "msSinceSessionStart": 308,
  "type": "error/uncaught",
  "action": { "message": "Cannot read properties of null (reading 'price')", "name": "TypeError" },
  "error": "TypeError: Cannot read properties of null (reading 'price')"
}
```

| Option | Default | Description |
| :-- | :-- | :-- |
| `uncaught` | `true` | Report what was thrown and caught by nothing |
| `unhandledRejections` | `true` | Report promises rejected with no handler |

| Where it runs | What it listens to | What it does not report |
| :-- | :-- | :-- |
| A browser, a worker, Deno | The global `error` and `unhandledrejection` events; `source` is `app.js:12` where the event says | The error of a script of another origin, which the browser hands over as its message alone, `Script error.` |
| React Native | `ErrorUtils`' global handler, which it hands every error on to (the red screen in development, the crash of a fatal error in a release) | A rejection no handler took |
| Node | `uncaughtExceptionMonitor`, which observes and does not handle | An uncaught error ends the process right after it unless the app handles `uncaughtException`, and the report, which leaves in the next turn, is lost. A rejection is reported only when Node raises it as an uncaught error (its default) |

- It never handles an error and never calls `preventDefault()`: the browser, React Native and Node
  do what they did without it.
- Never the stack, nor the error itself: an HTTP client's error holds the request's headers. A
  message is cut at 500 characters.
- It reads nothing of an error while no session is on, and keeps nothing for later. It touches no
  global until it is called, and the function it returns removes everything it added; in React
  Native, the handler that was there is put back, unless another was set since.
- What React catches is not an uncaught error: report it with
  [`reportRootErrors()`](#reportrooterrors). What a MobX reaction throws is reported by
  [the MobX adapter](#mobx).

## `defaultRedactedKeys` {#defaultredactedkeys}

```ts
const defaultRedactedKeys: ReadonlyArray<string | RegExp>;
```

The keys whose values are never sent unless `redact` says otherwise. A list given as `redact` replaces it: `[...defaultRedactedKeys, 'iban']` adds to it, and `false` sends everything. The same list as the one of `rocket-state/devtools`: [What is never sent](/reference/mcp#redact).

## What every adapter does {#every-adapter}

These rules hold for every adapter below and for `reportStore()`, and are not repeated under each.

- **It reports under a label.** The label is `identify` (for Recoil, the key of an atom, and for
  Jotai, the key of an atom in the object given), and an event's type is `<source>/<label>`:
  `redux/Shop`. A store is shown as soon as it is connected, its first event naming the whole
  label as changed. Every session that starts is told at once what every connected store holds.
- **A stopped report ends its label.** The function a `report...()` returned, `stopReporting()`,
  or a component that unmounts sends one last event with `ended: true` and no value. The server
  takes the label out of the state and keeps the ending as an event: `status` says the label
  ended, and `get_state` answers a path of it with `ended`. A later report under the label makes
  it live again.
- **One label shows one thing.** The server keeps one value per label, whichever library reports
  it. A second report connected under a label that is live takes it, and the first goes quiet; a
  quiet report that changes takes it back. So the label shows the report that connected or changed
  last: under React's StrictMode a store made in a `useState` initializer is made twice, and the one
  the component uses is the one that changes. In development a warning says so, once per label,
  for three labels of a program, then once that more are not listed. Only the report that holds
  the label ends it as it stops.
- **React's hooks number their instances.** Two mounted components that report under one label
  are reported apart: the first under the label, the next as `Row#2` (then `#3`, the lowest
  number free). The bare label is free again once the first unmounts. Recoil numbers the nodes of
  a second `<RecoilRoot>` the same way, and `reportJotaiFamily()` two members that would share a
  name.
- **Nothing is read while no session is on.** An adapter sends nothing, keeps nothing for later
  and calls none of the app's functions (a sanitizer, a selector, `select`, `serializeData`)
  until a session is on. Each adapter whose library does something as it is watched says so under
  its own heading: Jotai mounts the atoms it reports, Recoil's observer reads the atoms each
  transaction modified and asks `identify` for a key it has not seen, Legend-State activates a
  lazy observable.
- **An adapter never throws into the app.** A store that cannot be read at some moment is not
  reported at that moment. The app's own errors stay the app's: a Redux reducer that throws, an
  `onMount` of a Jotai atom that throws, reach the app as they would without the adapter.
- **Secrets are redacted by the name of their key** before anything leaves the app, in the state,
  in an action and in a payload: [What is never sent](/reference/mcp#redact).
- **A value is written down at once**, as JSON, with the tags a pod's value has (`Map`, `Set`,
  `Date`, a function, an `Error`, a promise): [the tags](/reference/mcp#mcp). A library that goes
  on changing its objects in place is shown as it was at each change.

### What an event may carry {#event-fields}

The server works out which paths changed, as for a pod; an adapter never says. Besides the change, an adapter's event may carry:

| Field | What it holds | From |
| :-- | :-- | :-- |
| `action` | What caused the change, where the library names it: a Redux action, a MobX action and its arguments, an XState event, the write of a Jotai atom, a TanStack Query action | Each adapter, below; `describeChange` of `reportStore()` |
| `origin` | Where the write came from, where the library says: `persist`, `sync`, `reset`, `setQueryData`, the actor that sent an event, the component that called a setter | Each adapter, below |
| `error` | `"<name>: <message>"`: an action the store was given threw. The event changes no state | Redux, and the source `error` |
| `changedInPlace` | The state is the same object after the action, with other content: it was mutated in place | Redux |
| `ended` | The label's report was stopped | Every adapter |

How the server shows each: [What an event says](/reference/mcp#events).

| `source` | Reported by |
| :-- | :-- |
| `redux` | [`reduxReporter()`](#reduxreporter), [`reportReduxStore()`](#reportreduxstore) |
| `zustand` | [`zustandReporter()`, `reportZustandStore()`](#zustand) |
| `mobx` | [`reportMobxObservable()`](#mobx) |
| `valtio` | [`reportValtioProxy()`](#valtio) |
| `jotai` | [`reportJotaiAtoms()`, `reportJotaiFamily()`](#jotai) |
| `recoil` | [`<ReportRecoilState />`, `useReportRecoilState()`](#recoil) |
| `legend` | [`reportLegendObservable()`](#legend-state) |
| `xstate`, `xstateStore` | [`xstateInspector()`, `reportXStateActor()`, `reportXStateStore()`](#xstate) |
| `tanstackQuery` | [`reportQueryClient()`](#tanstack-query) |
| `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic`, `useReport` | [The hooks of `rocket-state/adapters/react`](#react) |
| `store` | [`reportStore()`](#reportstore) |
| `error` | [`reportErrors()`](#reporterrors), [`reportRootErrors()`](#reportrooterrors), a MobX reaction |

## Tested releases {#tested-releases}

Every release of each library from the oldest each adapter supports, each installed on its own and run against that adapter's tests; a new release is run the day it is published. How, and what differs between versions: [Every release of every library, tested](/why/adapter-compatibility).

<VerifiedReleases compact />

## `rocket-state/adapters/redux` {#redux}

```ts
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as Array<{ id: number; name: string }> },
  reducers: {
    added(state, action: PayloadAction<{ id: number; name: string }>) {
      state.items.push(action.payload);
    },
  },
});

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      reduxReporter({
        identify: 'Shop',
        selectors: { count: (state: { cart: { items: unknown[] } }) => state.cart.items.length },
      }),
    ),
});
```

A Redux store, plain Redux or Redux Toolkit: its state as the store is created, and after every action, the new state with that action. It imports nothing of Redux.

### `reduxReporter()` {#reduxreporter}

```ts
function reduxReporter<State = unknown>(options: ReduxReporterOptions<State>): ReduxReporter;

interface ReduxReporter {
  (api: ReduxMiddlewareApi): <Dispatched>(
    next: (action: Dispatched) => unknown,
  ) => (action: Dispatched) => unknown;
  stopReporting(): void;
}
```

A middleware. With `createStore`: `applyMiddleware(thunk, reduxReporter({ identify: 'Shop' }))`. The options that quiet it are named, and read, as the Redux DevTools extension names its own, so one object can be handed to both.

| Option | Type | Description |
| :-- | :-- | :-- |
| `identify` | `string` | The label |
| `stateSanitizer` | `(state) => unknown` | What of the state is reported: `(state) => ({ ...state, api: undefined })` leaves a cache out, `(state) => state.cart` reports one slice. A report it throws for is not made |
| `selectors` | `Record<string, (state) => unknown>` | Named selectors, or a slice's `selectors` as they are, whose results are reported under a second label, `<identify> selectors` (`Shop selectors.count`). They run when the state is a new object, and are reported when a result changed (`Object.is`). One that throws is shown as the error it threw |
| `actionsDenylist` | `string \| string[]` | Actions left out, by a pattern matched anywhere in a string `type`, the list joined with `\|`: `'api/'` |
| `actionsAllowlist` | `string \| string[]` | The only actions reported; when given, the denylist is not read |
| `predicate` | `(state, action) => boolean` | Whether an action is reported, given the state it left |
| `actionSanitizer` | `(action) => unknown` | The action reported in place of the one dispatched: `(action) => ({ type: action.type })` for one that carries the whole state (`persist/REHYDRATE`) |

- **Put it last**, after the thunk middleware and every other one: what reaches it is then what
  reaches the reducers. A thunk, a promise, anything that is not an object with a `type`, is
  passed on and not reported, and what the rest of the chain returns is returned untouched.
- **With RTK Query, after the API's middleware**, which hands some of its own actions straight
  to the next middleware. RTK Query's cache is state like any other, and its actions are reported;
  two options quiet it (below).
- **An action left out still moves the state forward.** What it changed is reported at once,
  without an action, so the server's state is never stale and no change is put down to an action
  that did not make it; if it changed nothing that is reported, nothing is reported.
- **An action that changed nothing is reported too.** It was dispatched, and seeing that it
  changed nothing often answers the question.
- **A dispatch the chain throws for** (a reducer that throws, a middleware after the reporter, a
  store listener) is reported as an event of the label with `error` and what was dispatched, also
  for an action the options leave out. Then the very same error is thrown on.
- **A state changed in place is flagged.** After an action, a state that is the very object it was
  (or holds the same top-level values) is reported as such; if its content changed all the same,
  the server marks the event `changedInPlace`. A correct reducer, and Toolkit's `createSlice`,
  never leave that.
- **Actions are reported in the order the reducers ran them**, each with the state it left, also
  when a store listener or a later middleware dispatches inside another dispatch.
- **`stopReporting()`** ends the labels of every store the reporter was given; the store goes on
  working, and the reporter passes every action on. A store it is given afterwards is reported
  afresh.
- The options' functions are called only while a session is on; one that throws keeps the action
  in. It never changes a state or an action.

```ts
import { reduxReporter } from 'rocket-state/adapters/redux';

// RTK Query's actions and cache left out, for an API whose reducerPath is `api`
export const reporter = reduxReporter({
  identify: 'Shop',
  actionsDenylist: 'api/',
  stateSanitizer: (state: { api: unknown }) => ({ ...state, api: undefined }),
});
```

### `reportReduxStore()` {#reportreduxstore}

```ts
function reportReduxStore<State>(
  store: ReduxStore<State>,
  options: ReportReduxStoreOptions<State>,
): () => void;

interface ReduxStore<State = unknown> {
  getState(): State;
  subscribe(listener: () => void): () => void;
}

type ReportReduxStoreOptions<State = unknown> = ReduxStateOptions<State>;
```

For a store the app cannot add a middleware to, one a library made: `reportReduxStore(store, { identify: 'Shop' })`. It takes `identify`, `stateSanitizer` and `selectors`. Returns the function that ends it.

- **It reports what changed, without the action**: a store tells its listeners that something was
  dispatched, never what. Prefer `reduxReporter()` wherever the app creates the store.
- A dispatch that changed nothing is not reported, and several actions may be one report: Toolkit
  2's `configureStore` delays its listeners for the actions tagged `meta.RTK_autoBatch` (most of
  RTK Query's) to the next animation frame.
- What `replaceReducer()` changed is reported as it happens. A state changed in place is flagged,
  as by the middleware.
- Give a store one of the two, not both: both would report every change.

### What an agent sees {#redux-agent}

Two labels: `<identify>` holds the state (or what `stateSanitizer` returns), and `<identify> selectors` the results of `selectors`, with the same action. The action is the one dispatched, or what `actionSanitizer` returns. No origin. One `cart/added`, then an action whose reducer threw:

```json
{
  "id": 32666151283103,
  "msSinceSessionStart": 313,
  "type": "redux/Shop",
  "action": { "type": "cart/added", "payload": { "id": 7, "name": "Tea" } },
  "changes": [{ "path": "Shop.cart.items[0]", "after": { "id": 7, "name": "Tea" } }]
}
```

```json
{
  "id": 32666151283105,
  "msSinceSessionStart": 314,
  "type": "redux/Shop",
  "action": { "type": "cart/broken" },
  "error": "TypeError: Cannot read properties of undefined (reading 'length')"
}
```

A plain reducer that pushed onto its list and returned it:

```json
{
  "id": 32666151283007,
  "msSinceSessionStart": 311,
  "type": "redux/Todos",
  "action": { "type": "todos/added", "title": "Fuel" },
  "changedInPlace": true,
  "changes": [{ "path": "Todos.todos[0]", "after": "Fuel" }]
}
```

### What it does not show {#redux-not-shown}

- The action of a change `reportReduxStore()` reports, and of a change `replaceReducer()` made
  past the middleware (reported, without an action, as the next action arrives). A slice injected
  with Toolkit 2's `combineSlices().inject()` changes no state until the next action, which reports
  it.
- The actions the options leave out, by name: their changes are shown.
- The Redux DevTools extension is not told of a store.

### Where it lives in an app {#redux-in-an-app}

| Where the store is made | What to do |
| :-- | :-- |
| At module level | `reduxReporter()` in its middleware, as above. With no session on, it reports nothing |
| In a component (`useState(() => makeStore())`) | The same. Under StrictMode the store is made twice: the label shows the one that changes |
| Per request, on a server | A reporter made with each store, stopped with it (below) |
| In a test | Nothing: with no session on, nothing is read. Or `stopReporting()` after each test |

```ts
import { configureStore, type Reducer } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

export function makeStore(reducer: Reducer<{ cart: string[] }>) {
  const reporter = reduxReporter({ identify: 'Shop' });
  const store = configureStore({
    reducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
  return { store, stopReporting: reporter.stopReporting };
}
```

One reporter is for one store: to report several, give each a reporter and a label of its own. Given to more than one store, it reports each under the one label, and the server shows the one made or changed last. It holds no list of the stores: a store thrown away is let go of.

### Versions {#redux-versions}

Redux 1.0.0 and later, and Redux Toolkit 1.0.3 and later. Its types fit those of Redux 4 and 5 and Toolkit 1 and 2.

- Toolkit 1.0.3 to 1.3 take the list itself: `middleware: [...getDefaultMiddleware(), reporter]`.
- Redux 3's types refuse it (a middleware must return the action it is given): cast it to
  `Middleware`.
- Placed before RTK Query's middleware, the reporter misses
  `api/internalSubscriptions/subscriptionsUpdated` (Toolkit 1.9 and later) and, from Toolkit
  2.14, `api/config/middlewareRegistered`.
- Under Reselect 4 (Toolkit 1) a selector remembers one call: name selectors that take the state
  alone, or the reporter's call evicts a component's.

## `rocket-state/adapters/zustand` {#zustand}

```ts
import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

type Cart = { items: string[]; add: (item: string) => void };

export const useCart = create<Cart>()(
  devtools(
    persist(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      })),
      { name: 'cart' },
    ),
  ),
);
```

A Zustand store: its state as it is created, and every change with its action, where the app named one, and its origin. It imports nothing of Zustand.

### `zustandReporter()` {#zustandreporter}

```ts
function zustandReporter(options: ZustandReporterOptions): ZustandReporter;

interface ZustandReporterOptions {
  identify: string;
}

interface ZustandReporter {
  <Creator>(initializer: Creator): Creator;
  stopReporting(): void;
}
```

A middleware. It hands the store on with the type it was given, so the middlewares outside and inside it keep theirs.

- **Put it around the function that makes the state, inside every other middleware.** Outside
  `devtools`, no change has an action; outside `persist`, a hydration has no origin. Put
  `combine(...)` inside it, whole. `immer` and `subscribeWithSelector` may go on either side.
- **The action of a change** is the third argument of the `set` that made it, as `devtools` takes
  it: a name is `{ type: name }`, an object is as it was given (the `redux` middleware passes each
  action it dispatches). The `set` handed to the store's function and `store.setState` are both
  read. A write given none has no action: nothing is guessed.
- **`stopReporting()`** ends the label; the store goes on working, its `set` passing writes on
  unread, and `store.setState` is put back. A store made afterwards is reported afresh.
- What it costs: one listener of the store, and one more call and one small object in every
  write. It never changes a write.

### `reportZustandStore()` {#reportzustandstore}

```ts
function reportZustandStore(store: ZustandStore, options: ReportZustandStoreOptions): () => void;

interface ZustandStore {
  getState(): unknown;
  subscribe(listener: () => void): () => void;
}

interface ReportZustandStoreOptions {
  identify: string;
}
```

For a store the app cannot change where it is created, one a library made: `reportZustandStore(useCart, { identify: 'Cart' })`, with a store made by `create()` (the hook) or `createStore()` (`zustand/vanilla`). Returns the function that ends it. A store tells its listeners that it changed, never who changed it, so its changes have no action; they have the same origins.

### What an agent sees {#zustand-agent}

One label, the store's state. A function the store holds beside its data (an action) is written as its name, `{ "__type": "Function", "value": "add" }`, and never called. The origin of a change:

| Origin | When |
| :-- | :-- |
| `persist` | A hydration of the `persist` middleware, `rehydrate()` included. With `zustandReporter()` inside `persist`, the hydration from synchronous storage too; the app's own writes while asynchronous storage answers keep their actions |
| `reset` | The store went back to the very object it was created with: `store.setState(store.getInitialState(), true)` |

```json
{
  "id": 32666151283009,
  "msSinceSessionStart": 311,
  "type": "zustand/Cart",
  "action": { "type": "cart/add" },
  "changes": [{ "path": "Cart.items[0]", "after": "tea" }]
}
```

```json
{
  "id": 32666151283010,
  "msSinceSessionStart": 311,
  "type": "zustand/Cart",
  "origin": "reset",
  "changes": [{ "path": "Cart.items[0]", "before": "tea" }]
}
```

### What it does not show {#zustand-not-shown}

- The action of a write given no name, and of every change `reportZustandStore()` reports.
- A reset that merges, or builds a new object, is a change like another.
- With `reportZustandStore()` and asynchronous storage, a write of the app made while a hydration
  waits cannot be told from the hydration: the first change is called `persist`. A hydration that
  failed is never said to end, and the first change after it is called `persist` too.
- A state a listener of the app replaced before the adapter heard of it.

### Where it lives in an app {#zustand-in-an-app}

| Where the store is made | What to do |
| :-- | :-- |
| At module level | `zustandReporter()` inside the other middlewares, as above |
| In a component or a context (`useState(() => createStore(...))`) | The same. Under StrictMode the store is made twice: the label shows the one that changes |
| Per request, on a server | A reporter made with each store, and its `stopReporting()` when the store is thrown away |
| In a test | Nothing: with no session on, nothing is read |

```ts
import { createStore } from 'zustand/vanilla';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export function makeCartStore() {
  const reporter = zustandReporter({ identify: 'Cart' });
  const store = createStore<{ items: string[] }>()(reporter(() => ({ items: [] })));
  return { store, stopReporting: reporter.stopReporting };
}
```

### Versions {#zustand-versions}

`reportZustandStore()` works with Zustand 0.0.1 and later, `zustandReporter()` with 0.2.1 and later (before, a middleware is handed no store, and it reports nothing). 1.0.5 is not supported: it was published without its files.

- Before Zustand 3, `create()` returns `[useStore, api]`: hand `reportZustandStore()` the `api`.
- `devtools` takes an action's name from 3.1.0, `redux` passes its actions from 3.6.6. Before
  3.6.6, `devtools` passes a `store.setState()` on without its name.
- `persist`: `zustandReporter()` reads hydrations from 3.6.3, `reportZustandStore()` from 3.6.5.
  On 4.2.0 with the `storage` option, a hydration from synchronous storage comes after the store
  is created, with the origin `persist`.
- `reset` needs `getInitialState()`, from 4.5.0.

## `rocket-state/adapters/mobx` {#mobx}

```ts
import { flow, makeAutoObservable, reaction } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: string[] = [];
  label = '';

  constructor() {
    makeAutoObservable(this, { load: flow });
  }

  get total() {
    return this.items.length;
  }

  addItem(item: string) {
    this.items.push(item);
  }

  *load(id: number) {
    const items: string[] = yield fetchItems(id);
    this.items = items;
  }
}

declare function fetchItems(id: number): Promise<string[]>;

export const cartStore = new CartStore();

reaction(
  () => cartStore.items.length,
  (count) => {
    cartStore.label = `${count} items`;
  },
  { name: 'updateLabel' },
);

reportMobxObservable(cartStore, { identify: 'Cart', computeds: ['total'] });
```

A MobX store, and every change with the action that made it. It imports a few functions of MobX (a peer dependency).

### `reportMobxObservable()` {#reportmobxobservable}

```ts
function reportMobxObservable(observable: object, options: ReportMobxObservableOptions): () => void;

interface ReportMobxObservableOptions {
  identify: string;
  computeds?: true | readonly string[] | undefined;
  omit?: readonly string[] | undefined;
}
```

Takes an observable object, array, `Map`, `Set` or box, a class instance made observable with `makeObservable` or `makeAutoObservable`, or a plain object or class instance that holds such stores: a root store, `{ cart: cartStore, user: userStore }`. Returns the function that ends it.

| Option | Description |
| :-- | :-- |
| `identify` | The label |
| `computeds` | Reports computed values beside the data, `Cart.total`: `true` for every one of the store, or a list of names. For an observable object or class instance. Off by default: while a session is on, MobX keeps a reported computed value and computes it again after every change of what it reads, read or not. One that throws is shown as its error |
| `omit` | Members of the store to leave out, by their exact names: `['api', 'rootStore']`. An omitted member is not read, so nothing of it reaches the session and a change of it alone is not reported. The store's own members only |

- **What is reported** is the store's data, copied with MobX's `toJS`: nested observables
  included, computed values left out unless `computeds` asks for them. A store that is not
  observable, and an observable object with `omit`, is copied member by member, functions left
  out, a reference back to the store shown as `Circular`. A store that holds no observable at all
  is said so once on the console, in development.
- **One report per action.** The writes of an action, `runInAction` or `transaction` are one
  report, when the outermost of them ends.
- **The action** is that outermost action by its MobX name, with its arguments where they are
  plain data. A step of a `flow` is named by the flow, with the arguments of its call, and
  `flow: { run, step }`: `run` is the same for every step of one call, `step` is `0` up to the
  first `yield`, `1` to the next, or `cancel`. `via` lists the reactions of the app (`reaction`,
  `autorun`, `when`) that wrote state as the action ended, by name. A write outside any action has
  no action.
- **Errors of reactions.** MobX catches what a reaction throws and only prints it. While a store is
  watched for a session, each is an event of its own, `error/mobx reaction`, with the error and
  `{ reaction: <its name> }`.
- **While a session is on** it reads the whole store (all but what `omit` names) after every
  change, which a report of it takes, and listens to MobX's `spy`. At the first change after the
  session ended it stops both, and while no session is on it does not read or watch the store.
- It never writes to the store. Reading inside a reaction makes MobX call the `onBecomeObserved`
  handlers of what it reads: a store that starts work there (`fromResource`, an atom of
  `createAtom`) starts as a session asks what the store holds. A member named in `omit` starts
  nothing.

### What an agent sees {#mobx-agent}

One label, the store's data and the computed values asked for. An action that set off a reaction of the app, then a step of a `flow`:

```json
{
  "id": 32666151283023,
  "msSinceSessionStart": 315,
  "type": "mobx/Cart",
  "action": { "type": "addItem", "args": ["tea"], "via": ["updateLabel"] },
  "changes": [
    { "path": "Cart.items[0]", "after": "tea" },
    { "path": "Cart.label", "before": "", "after": "1 items" },
    { "path": "Cart.total", "before": 0, "after": 1 }
  ]
}
```

```json
{
  "id": 32666151283024,
  "msSinceSessionStart": 315,
  "type": "mobx/Cart",
  "action": { "type": "load", "args": [7], "flow": { "run": 1, "step": 1 } },
  "changes": [{ "path": "Cart.items[0]", "before": "tea", "after": "milk" }]
}
```

### What it does not show {#mobx-not-shown}

- Action names in a production build of MobX, which has no `spy`; and an action already running
  when the watching began.
- `runInAction(() => ...)` after an `await` is named as MobX names it, `<unnamed action>`: give it
  a named function, `runInAction(function saveItems() { ... })`.
- A field that is not observable is copied as it is, but a change of it alone is not reported.
  `#private` fields and methods are not reported.
- The computed values of the objects a store holds, and those not asked for.
- What a reaction with an `onError` option of its own throws, and what an `observer` component
  throws as it renders, which `mobx-react-lite` throws on to React.

### Where it lives in an app {#mobx-in-an-app}

| Where the store is made | What to do |
| :-- | :-- |
| At module level, or a root store | `reportMobxObservable()` beside it. A root store that holds its stores, with `omit` for what is not state |
| In a component (`useState(() => new CartStore())`) | Turn the session on as the app starts, before such stores are made: a store watched for a session takes its label back as it changes. Or give each its own label |
| In a test | Nothing: with no session on, nothing is read |

### Versions {#mobx-versions}

MobX 6.0.0 and later.

- From MobX 6.2, `toJS` copies the methods of `observable({ ... })` and the arrow-function fields
  `makeAutoObservable` makes actions; the server shows them as functions (`omit` leaves them out).
- A field declared with `@observable accessor` is reported from MobX 7.1.0; before, neither it
  nor a change of it alone is reported.

## `rocket-state/adapters/valtio` {#valtio}

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[], coupon: null as string | null });

reportValtioProxy(cart, { identify: 'Cart' });
```

A Valtio `proxy()` state, and every change of it. The adapter imports `subscribe` and `snapshot` from `valtio/vanilla`, which loads no React.

### `reportValtioProxy()` {#reportvaltioproxy}

```ts
function reportValtioProxy<State extends object>(
  proxyObject: State,
  options: ReportValtioProxyOptions<State>,
): () => void;

interface ReportValtioProxyOptions<State extends object = object> {
  identify: string;
  select?: (snapshot: State) => unknown;
}
```

Returns the function that ends it.

| Option | Description |
| :-- | :-- |
| `identify` | The label |
| `select` | What of the state is reported, made from its snapshot: `select: (snapshot) => snapshot.value`. Without it, the whole snapshot. A report it throws for is not made |

- **Report the proxy made with `proxy()`**, not one inside it: `reportValtioProxy(state.items)`
  hears nothing more once `state.items = []` puts another proxy there.
- **One report per turn**, after every mutation made in it: three writes in one click are one
  event, and `items.push(item)`, which sets an item and the length, is one event too.
- **What is reported** is Valtio's `snapshot()`: nested objects and arrays as plain data, a getter
  of an object as the value it gives (one that throws as `{ getterThrew: error }`), a `proxyMap()`
  or a `proxySet()` as a `Map` or a `Set`.
- **A promise** in the state is written as a promise while it is pending. With Valtio 2, while a
  session is on, the state is reported again as it settles, with the value in its place or
  `{ promiseRejectedWith: reason }`; the handler attached also keeps a rejection from being
  unhandled.
- An object that is not a proxy reports nothing, and throws nothing.

### What an agent sees {#valtio-agent}

One label, the snapshot or what `select` makes of it. No action, no origin: Valtio names neither. A turn that pushed an item and set a field:

```json
{
  "id": 32666151283015,
  "msSinceSessionStart": 310,
  "type": "valtio/Cart",
  "changes": [
    { "path": "Cart.items[0]", "after": "tea" },
    { "path": "Cart.coupon", "before": null, "after": "SPRING" }
  ]
}
```

### What it does not show {#valtio-not-shown}

- Who made a change.
- A change made inside a `ref()` value, or inside a `Map`, a `Set` or a `Date` of the language,
  until the next change Valtio announces: Valtio announces none made inside one. `select` can
  leave out a `ref()` of a DOM node or of a large object.
- A getter of a class, which is on its prototype: `select` can read it.

### Where it lives in an app {#valtio-in-an-app}

| Where the state is made | What to do |
| :-- | :-- |
| At module level | `reportValtioProxy()` beside it |
| In a component (`useRef(proxy(...))`, `useState(() => proxy(...))`) | Report it in an effect: `useEffect(() => reportValtioProxy(state, { identify: 'Form' }), [state])` |
| In a test | Nothing: with no session on, nothing is read |

### Versions {#valtio-versions}

Valtio 1.0.0 and later. 1.1.1 to 1.2.0 are not tested: their ES module build cannot be imported by Node, adapter or not; a bundler, or `require`, loads them.

- A promise: Valtio 1 leaves it out while it is pending and puts the value it was fulfilled with
  in its place; 1.7.3 to 1.13 write `{ promiseRejectedWith: reason }` once it was rejected, which
  1.7.3 to 1.10.0 keep out of JSON, so there it stays left out.
- A `proxyMap()` or a `proxySet()` is written as `{}` on Valtio 1.2.9 to 1.7.2, whose own JSON of
  them is that.

## `rocket-state/adapters/jotai` {#jotai}

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);
export const countAtom = atom((get) => get(cartAtom).length);
export const addToCartAtom = atom(null, (get, set, item: string) => {
  set(cartAtom, [...get(cartAtom), item]);
});

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  reportJotaiAtoms(
    getDefaultStore(),
    { Cart: cartAtom, Count: countAtom },
    { actions: { AddToCart: addToCartAtom } },
  );
}
```

Jotai atoms, each under its own label, and every change with the write that made it. It imports nothing of Jotai.

### `reportJotaiAtoms()` {#reportjotaiatoms}

```ts
function reportJotaiAtoms<Atoms extends Record<string, JotaiAtom<unknown>>>(
  store: JotaiStore,
  atoms: Atoms & ReportedJotaiAtoms<Atoms>,
  options?: ReportJotaiAtomsOptions,
): () => void;

interface ReportJotaiAtomsOptions {
  actions?: Record<string, JotaiWritableAtom> | undefined;
}
```

Reports each atom under its key in `atoms`, with the store the app gives its `<Provider>`, or `getDefaultStore()`. Returns the function that ends all of it. Atoms of two stores are reported by two calls, under labels of their own.

| Option | Description |
| :-- | :-- |
| `actions` | Atoms whose writes are actions, under the names the actions are given: `{ AddToCart: addToCartAtom }`. A write-only atom (`atom(null, write)`) holds no state and is named here; any atom that can be written may be |

- **Reporting an atom mounts it.** Each atom is subscribed to in the store: its `onMount` runs now,
  not when a component first uses it, and it stays mounted (a derived atom keeps its dependencies
  mounted too) until the function this returns is called. So a query atom starts fetching as
  reporting starts. This holds whether or not a session is on.
- **The write of a change.** While atoms of a store are reported, its `set` is replaced by a
  wrapper, which `useSetAtom` and `useAtom` call too: each reported atom a `store.set` changed is
  reported with `{ type, args }`, the name of the atom written and what it was given. An atom is
  named by its key in `actions`, else by its label, else by its `debugLabel`; one with none has no
  action. A function among the arguments (an updater) is left out, and so is the one argument of
  a reported atom that is now its value. A `store.set` made inside another is part of the outer
  one. The wrapper is put back when the last call that reports the store ends; a store that cannot
  be changed (a frozen one) is reported with no actions.
- **A derived atom** is reported like any other: its value is state. A write-only atom holds
  nothing, and the types refuse it among the atoms.
- **An async atom** is reported as its promise while it is pending, then as the value it resolved
  to, or `{ promiseRejectedWith: reason }`; no rejection is left unhandled. An atom whose read
  throws is reported as what it threw.
- **An atom held in a value** is read through, as Jotai's guides hold them (`atom(nameAtom)`, a
  list of atoms, the value of `splitAtom()`, a plain object of atoms): it is shown as what the
  store holds for it, `Todos[1].done`, not Jotai's own object. Only the value and its first level
  are looked at. Each held atom a report finds is subscribed to, which mounts it, and its changes
  are reported under the label of the atom that holds it.
- **An atom whose `onMount` throws** makes the call throw, as mounting it in a component would,
  and ends every atom of the call. The function it returns hands on the first error an
  `onUnmount` threw, after it has ended every atom.

### `reportJotaiFamily()` {#reportjotaifamily}

```ts
function reportJotaiFamily<Param>(
  store: JotaiStore,
  family: JotaiFamily<Param>,
  options: ReportJotaiFamilyOptions<Param>,
): () => void;

interface ReportJotaiFamilyOptions<Param> {
  identify: string;
  identifyParam?: ((param: Param) => string) | undefined;
}
```

```ts
import { atom, getDefaultStore } from 'jotai';
import { atomFamily } from 'jotai-family';
import { reportJotaiFamily } from 'rocket-state/adapters/jotai';

export const todoFamily = atomFamily((id: number) => atom({ id, title: '', done: false }));

reportJotaiFamily(getDefaultStore(), todoFamily, { identify: 'Todo' });
```

Every member of a family, each under the name of the family and its param: `Todo:3`. Each is reported exactly as by `reportJotaiAtoms()`, mounted while it is reported, and a write of it is `{ type: 'Todo:3' }`.

| Option | Description |
| :-- | :-- |
| `identify` | The name of the family |
| `identifyParam` | The text that names a member whose param is not a string or a number. By default the JSON of the param, with the properties of each object in the order of their names: `Cell:{"x":1,"y":2}` |

- The family must list its members: `atomFamily()` of `jotai/utils` from Jotai 2.9.2, or of the
  `jotai-family` package. Given one that cannot, it throws an error that says so.
- The members that exist at the call are reported now. A member the family makes later is
  reported once the code that made it has finished; one it removes is ended at once, and its label
  ends. Two members that would share a name are numbered, `Todo:3#2`.
- A family the app never cleans up grows as the app's own does, and so does what this keeps
  mounted.

### What an agent sees {#jotai-agent}

One label per atom. A write of the write-only atom named in `actions`, as `Cart` saw it (`Count` has an event of its own with the same action):

```json
{
  "id": 32666151283018,
  "msSinceSessionStart": 308,
  "type": "jotai/Cart",
  "action": { "type": "AddToCart", "args": ["tea"] },
  "changes": [{ "path": "Cart[0]", "after": "tea" }]
}
```

### What it does not show {#jotai-not-shown}

The action of a change no `store.set` made while it runs, each reported with no action:

- what an `onMount` writes, and what a write function writes after it awaits;
- a promise that settles;
- a write that does not go through `store.set`: an effect or an extension that writes inside the
  store.

An atom deeper than the first level of a value, or in the value of a held atom, is shown as Jotai's own object.

### Where it lives in an app {#jotai-in-an-app}

Call it in the browser only, in development, where the session is turned on: it mounts atoms whether or not a session is on, and while a server renders, the default store is shared by every request.

| Where the store is | What to do |
| :-- | :-- |
| `getDefaultStore()`, or a store made at module level | Call it once, in code that runs only on the client, as above |
| A `<Provider>` given no store | A component inside it, with Jotai's `useStore()` (below) |
| In a test | Call the function it returns after each test: the atoms stay mounted until then |

```tsx
import React, { useEffect } from 'react';
import { useStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { cartAtom } from './atoms';

export function ReportAtoms() {
  const store = useStore();
  useEffect(() => reportJotaiAtoms(store, { Cart: cartAtom }), [store]);
  return null;
}
```

### Versions {#jotai-versions}

Jotai 2.0.0 and later, Jotai 3 included.

- `reportJotaiFamily()` needs `atomFamily()` of `jotai/utils` from 2.9.2 (deprecated from 2.16.0,
  gone in Jotai 3), or of `jotai-family`.
- Jotai 2.0.0 to 2.8.4 write a `status` on an atom's promise, shown beside the promise tag.
- An `onMount` that throws: up to 2.12.1 the call throws the error itself; from 2.12.2 an
  `AggregateError` whose `errors` hold it (in Jotai 3 an `Error` with those `errors`).

## `rocket-state/adapters/recoil` {#recoil}

```tsx
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
import { App } from './App';

export function Root() {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      <App />
    </RecoilRoot>
  );
}
```

The atoms of a `<RecoilRoot>`, and if asked its selectors, each as a piece of state of its own. It imports Recoil's own hooks (a peer dependency).

### `<ReportRecoilState />` {#reportrecoilstate}

```ts
function ReportRecoilState(props: ReportRecoilStateProps): null;
function useReportRecoilState(options?: ReportRecoilStateOptions): void;

interface ReportRecoilStateOptions {
  identify?: ((key: string, description: RecoilNodeDescription) => string | undefined) | undefined;
}

interface ReportRecoilStateProps extends ReportRecoilStateOptions {
  selectors?: boolean | undefined;
}

interface RecoilNodeDescription {
  type: 'atom' | 'selector';
  family: RecoilFamilyMember | undefined;
}

interface RecoilFamilyMember {
  key: string;
  parameter: unknown;
}
```

Renders nothing. `useReportRecoilState()` is the same as a hook, without `selectors`. Render it once in each root; unmounting ends every label it reported.

| Prop | Description |
| :-- | :-- |
| `identify` | The label of a node from its key, or `undefined` to leave it out. The key itself by default. Asked once per key, told whether the node is an atom or a selector and, for a member of an `atomFamily` or a `selectorFamily`, the family's key and the member's parameter, read back from the key |
| `selectors` | Reports the selectors too, by the value Recoil already has for each. Off by default. A prop of the component only |

```tsx
<ReportRecoilState
  identify={(key, { family }) =>
    family === undefined ? key : `${family.key} ${JSON.stringify(family.parameter)}`
  }
/>
```

reports the member `todo__{"id":3}` as `todo {"id":3}`.

- **As it mounts**, it reports every atom that has been read; after that, at every transaction,
  every atom the transaction modified and every atom first read since the last one.
- **An atom that is loading** is reported as its promise, then with its value or its error as it
  settles. An atom whose default is another atom or a selector is reported once it is set.
- **Selectors, with `selectors`**: it never runs a selector, which would run the app's code and
  start its requests where the app did not. Recoil computes a selector as a component reads it, so
  the reporter renders again after every transaction and looks, once React has rendered, at the
  selectors downstream of what changed and at those not reported yet. One with a value for the
  current state is reported with it; one that is loading as a promise; one that nothing reads and
  that has no value for the current state ends its label, and is reported afresh once something
  reads it again.
- Two roots hold nodes of the same keys: the root that reports a key first has the label, the
  other reports it as `key#2`, unless `identify` gives each root labels of its own.
- **Render it in development only.** It is built on Recoil's transaction observer, for which
  Recoil copies the root's state at every transaction, session or not.

### What an agent sees {#recoil-agent}

One label per atom and, with `selectors`, per selector: `cart` and `cartCount` after one click.

```json
{
  "id": 32666151283063,
  "msSinceSessionStart": 332,
  "type": "recoil/cartCount",
  "changes": [{ "path": "cartCount", "before": 0, "after": 1 }]
}
```

### What it does not show {#recoil-not-shown}

- Who asked for a change: Recoil names no action.
- Selectors, without `selectors`; and a selector nothing has read.
- An atom whose default is a selector, until it is set; when it is reset, the server keeps the
  value it was last set to.
- The nodes Recoil makes for itself: an atom's fallback to its default, `waitForAll()` and the
  other `waitFor` helpers, `noWait()`, `constSelector()`, `errorSelector()`, recoil-relay's
  wrappers.
- An atom first read without a transaction, until the next transaction.

### Where it lives in an app {#recoil-in-an-app}

Inside each `<RecoilRoot>`, as above, behind a development check. A tree bridged with `useRecoilBridgeAcrossReactRoots_UNSTABLE` shares its root's reporter. Under StrictMode, the unmount and mount React makes as it mounts are no ending: the reports go on.

### Versions {#recoil-versions}

Recoil 0.0.11 to 0.7.7, the last release: 0.0.11 is the first whose snapshots list their atoms. Recoil itself renders on React up to 18.

- A selector that is loading is reported while it loads from Recoil 0.5.0; on 0.2.0 to 0.4.1, and
  for a selector whose only reader suspends on its first render, once it settles.
- Before 0.3.0 every atom of an `atomFamily` has a selector as its default: each is reported once
  it is set.

## `rocket-state/adapters/legend-state` {#legend-state}

```ts
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ cart: { items: [{ id: 1, qty: 1 }] } });

reportLegendObservable(shop$, { identify: 'Shop' });
```

A Legend-State observable of version 1, 2 or 3: one made with `observable()`, a child of one (`shop$.cart`), one that holds a primitive or an array, a `computed()`. Its events are `legend/<label>`. It imports nothing of Legend-State.

### `reportLegendObservable()` {#reportlegendobservable}

```ts
function reportLegendObservable(
  observable: LegendObservable,
  options: ReportLegendObservableOptions,
): () => void;

interface ReportLegendObservableOptions {
  identify: string;
  loadingState?: LegendLoadingState | undefined;
  syncState?: LegendObservable | undefined;
}
```

Returns the function that ends it.

| Option | Description |
| :-- | :-- |
| `identify` | The label |
| `syncState` | The observable's sync state, reported beside it under `<identify> sync`: `syncState(todos$)` in version 3, `todos$.state` after `persistObservable()` in version 2 (in 2.0.0, the second item of the pair it returns), what `persistObservable()` returns in version 1 |
| `loadingState` | For versions 1.10.0 to 2.x, whose listeners are not told where a change came from: `internal.globalState` of `@legendapp/state`. A change made while it says data is loading has the origin `persist` or `sync`, as version 3 says by itself |

```ts
import { observable, syncState } from '@legendapp/state';
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage';
import { syncObservable } from '@legendapp/state/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const todos$ = observable<Record<string, { title: string }>>({});
const savedOnTheDevice = { name: 'todos', plugin: ObservablePersistLocalStorage };
syncObservable(todos$, { persist: savedOnTheDevice });

reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState(todos$) });
```

- **A change anywhere inside the observable is reported**: `shop$.cart.items[0].qty` changing is a
  report of `shop$`, once per `set()` or once per `batch()`.
- **Where a change came from**, in version 3: `sync` for what Legend-State marks as coming from its
  sync layer (remote data, the answer to a save, a revert after a failed save, a `reset()`),
  `persist` for what was loaded from a persistence plugin. A plugin that reads synchronously
  (`localStorage`, MMKV) makes no such change: its data is the observable's first value.
- **The sync state** shows its flags as Legend-State gives them (`isPersistLoaded`, `isLoaded`,
  `isGetting`, `isSetting`, `numPendingGets`, `numPendingSets`, `lastSync`, `error` in version 3;
  `isLoadedLocal`, `isLoadedRemote`, `error`, `remoteError`, `dateModified` and the others in
  versions 1 and 2), and `pendingChanges`, Legend-State's pending list by its path (`'items/1'`),
  each entry `{ previous, value }`. Legend-State fills the list a moment after a change and tells
  nobody, so while a session is on it is read again a task after each change, and reported if it is
  another. It is the list of changes queued for the remote, which is not always the list of
  changes not yet saved.
- **Connecting activates a lazy observable**, as any listener does: a `computed()`, and in version 3
  an observable made of a function, `linked()` or `synced()`, runs or starts loading as it is
  connected, also while no session is on, and stays active until reporting stops.
- A function inside a version 3 observable (a computed child) is reported as a function until
  something reads it, and by its value from then on.

### What an agent sees {#legend-state-agent}

One label, the observable's value, and `<identify> sync` when `syncState` is given. No action; the origin `sync` or `persist` where Legend-State says.

```json
{
  "id": 32666151283021,
  "msSinceSessionStart": 307,
  "type": "legend/Shop",
  "changes": [{ "path": "Shop.cart.items[0].qty", "before": 1, "after": 2 }]
}
```

### What it does not show {#legend-state-not-shown}

- Who made a change: Legend-State names no action.
- In versions 1 and 2, an observable placed inside another stays the observable itself, linked to
  nothing: while it is there, the outer one is written `{ __type: 'Unserializable' }` (one of a
  primitive, as Legend-State's own object). Report the inner one under a label of its own.
- The sync state's functions and its counters of loads under way. Versions 1 and 2 change no flag
  as a save starts or ends.

### Where it lives in an app {#legend-state-in-an-app}

Beside the observable, at module level. An observable made in a component is reported in an effect: `useEffect(() => reportLegendObservable(form$, { identify: 'Form' }), [form$])`. In a test, nothing: with no session on, nothing is read, but a lazy observable is activated as it is connected.

### Versions {#legend-state-versions}

Legend-State 1.2.0 and later, and the pre-releases of version 3 from 3.0.0-alpha.35 (every 3.0.0-beta).

- Where a change came from is said by version 3 itself, and by 1.10.0 to 2.x with `loadingState`.
- The pending list: version 3 from its betas takes a change off after a save that does not fail;
  3.0.0-alpha releases only for an observable also persisted on the device; versions 1 and 2 only
  after the remote plugin's save resolves to an object, and even then a saved change can stay.
- In version 1 a promise placed inside an observable is reported as a promise. Before 1.9.0 a
  `computed()` placed inside an observable is not shown, as an observable placed inside is not.

## `rocket-state/adapters/xstate` {#xstate}

```ts
import { assign, createActor, setup } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const checkoutMachine = setup({
  types: {} as {
    context: { items: string[] };
    events: { type: 'ADD'; item: string } | { type: 'SUBMIT' } | { type: 'PAID' };
  },
  guards: { hasItems: ({ context }) => context.items.length > 0 },
}).createMachine({
  id: 'checkout',
  context: { items: [] },
  initial: 'cart',
  states: {
    cart: {
      on: {
        ADD: { actions: assign({ items: ({ context, event }) => [...context.items, event.item] }) },
        SUBMIT: { guard: 'hasItems', target: 'payment' },
      },
    },
    payment: { tags: ['busy'], on: { PAID: 'done' } },
    done: { type: 'final' },
  },
});

export const checkout = createActor(checkoutMachine, {
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
```

An XState 5 actor with its children, and every event of its system; or a store or an atom of XState Store (`@xstate/store`). It imports nothing of either library.

### `xstateInspector()` {#xstateinspector}

```ts
function xstateInspector(options: ReportXStateActorOptions): XStateInspector;

interface XStateInspector {
  next(inspectionEvent: XStateInspectionEvent): void;
  stopReporting(): void;
}

type ReportXStateActorOptions = ReportXStateOptions<XStateActorState>;

interface ReportXStateOptions<State> {
  identify: string;
  select?: ((state: State) => unknown) | undefined;
  ignoreEvent?: ((event: XStateEvent) => boolean) | undefined;
}
```

An observer for XState's own `inspect` option: it sees the actor from its first event. `stopReporting()` ends the label; XState keeps the observer for the actor's life, and what it is told from then on is not read.

| Option | Description |
| :-- | :-- |
| `identify` | The label |
| `select` | What is shown, made from the actor's state below: for leaving out what is large or must not leave the app. A report it throws for is not made |
| `ignoreEvent` | `true` for an event that is not to be named (a pointer move, an event that carries a secret): a change it made is reported without it, the sender still named, and one that changed nothing is not reported. An event it throws for is named |

- **It reports one actor.** Handed to a second (an actor made again by StrictMode, or for a new
  machine), it follows the root it last saw process an event: give each actor an inspector of its
  own.
- **The report lives until `stopReporting()`**, also after the actor stopped: the last snapshot is
  worth showing.

### `reportXStateActor()` {#reportxstateactor}

```ts
function reportXStateActor(actor: XStateActor, options: ReportXStateActorOptions): () => void;
```

For an actor that is already made: `reportXStateActor(checkout, { identify: 'Checkout' })`. Hand it the root actor, the one `createActor()` made; its children are shown inside it. It attaches an inspection observer to the actor's system as it is called, and reads the actor and its children when a session first reads it and as every session starts. The same options and the same report as `xstateInspector()`. Returns the function that ends the label and removes the observer.

### `reportXStateStore()` {#reportxstatestore}

```ts
function reportXStateStore(store: XStateStore, options: ReportXStateStoreOptions): () => void;
function reportXStateStore<Value>(
  atom: XStateAtom<Value>,
  options: ReportXStateAtomOptions<Value>,
): () => void;
```

```ts
import { createStore } from '@xstate/store';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

export const cartStore = createStore({
  context: { items: [] as string[] },
  on: { add: (context, event: { item: string }) => ({ items: [...context.items, event.item] }) },
});

reportXStateStore(cartStore, { identify: 'Cart store' });
reportXStateStore(
  cartStore.select((context) => context.items.length),
  { identify: 'Cart size' },
);
```

A store of XState Store, or one of its atoms (`createAtom()`, a computed atom, `createAsyncAtom()`, `store.select(...)`). Its events are `xstateStore/<label>`. Returns the function that ends it.

- **A store** shows `{ status, context }`, with `output` and `error` when it has them, and
  `hydrated` for a store the `persist` extension made. What extensions add beside (the histories of
  `undoRedo` and `persist`) is left out; `select` is given the whole snapshot as plain data.
  `store.with(extension)` makes a new store: report that one.
- **Each report of a store** has the event it was sent as its action, every send included, one
  that changed nothing too. A hydration of `persist` is `{ type: '__persist.rehydrate' }` with the
  origin `persist`, without the stored text.
- **An atom** shows what `get()` returns, through `select`; its changes have no action. It is
  subscribed to when a session first reads it (a subscription makes a computed atom compute).

### What an agent sees {#xstate-agent}

One label per actor: the root as plain data, `{ value, status, context, tags, handles, output, error, children }`, each field only where the snapshot has it.

| Field | What it holds |
| :-- | :-- |
| `value`, `status`, `context`, `output`, `error` | The snapshot's. `tags` while there are any |
| `handles` | The event types the active states have transitions for, guards not asked, internal ones too (`xstate.after.<delay>.<state>`, `xstate.done.actor.<id>`) |
| `children` | Each child by its id, invoked and spawned, shown the same way, with `src` when that is a string; a child that is not a machine (a promise, a callback) shows `status`, `context`, `output`, `error` and `input`. Five levels down and fifty per actor; `childrenNotShown` counts the rest |

Each report is one event an actor of the system processed: its action is the event as XState gave it (`xstate.init`, `xstate.done.actor.<id>`, `xstate.after.<delay>.<state>` keep their types), and its origin the id of the actor that sent it, none for an event the app sent. A chain of `always` transitions and raised events is one report.

- **An event that changed nothing is reported too.** With `handles`: its type is listed, so a guard
  refused it; or it is not, so no active state handles it. Here `SUBMIT` with an empty cart, then
  `SUBMIT` after an `ADD`:

```json
{
  "id": 32666151283027,
  "msSinceSessionStart": 313,
  "type": "xstate/Checkout",
  "action": { "type": "SUBMIT" }
}
```

```json
{
  "id": 32666151283029,
  "msSinceSessionStart": 314,
  "type": "xstate/Checkout",
  "action": { "type": "SUBMIT" },
  "changes": [
    { "path": "Checkout.value", "before": "cart", "after": "payment" },
    { "path": "Checkout.handles[0]", "before": "ADD", "after": "PAID" },
    { "path": "Checkout.handles[1]", "before": "SUBMIT" },
    { "path": "Checkout.tags", "after": ["busy"] }
  ]
}
```

- **An event sent to an actor that has stopped** (or is `done`, or in `error`) is reported as it
  arrives, with `notProcessed: '<id> is stopped'` added to its action.
- **An error an action or a guard of the root threw** puts the root in `error` without telling an
  inspector: it is reported with the event that caused it, a promise later. A child's reaches its
  parent as `xstate.error.actor.<id>`.

A store's event:

```json
{
  "id": 32666151283030,
  "msSinceSessionStart": 314,
  "type": "xstateStore/Cart store",
  "action": { "type": "add", "item": "tea" },
  "changes": [{ "path": "Cart store.context.items[0]", "after": "tea" }]
}
```

### What it does not show {#xstate-not-shown}

- Of an actor: the events it emits (`emit`), the actions it runs, the steps inside one event
  (microsteps), the guards it asked. Never the machine, the state nodes, the history or the timers.
  An actor kept in `context` is written as XState writes it, `{ xstate$$type: 1, id }`.
- Of a store: the events it emits, its effects, the events a transition sends on with
  `enqueue.trigger` (one report, of the event that started it), and a send a transition or a schema
  refused by throwing.
- `handles` where the snapshot has no list of active state nodes.

### Where it lives in an app {#xstate-in-an-app}

| Where the actor is made | What to do |
| :-- | :-- |
| `createActor()` at module level | `inspect: xstateInspector({ identify })`, as above |
| `useMachine()` or `useActorRef()` of `@xstate/react` | An inspector made once, outside the component, handed as `inspect`; or `reportXStateActor()` in an effect (below) |
| An actor made per request, or per test | `reportXStateActor()`, and the function it returns when the actor is thrown away |

```tsx
import React, { useEffect } from 'react';
import { useActorRef } from '@xstate/react';
import { createMachine } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

export function Toggle() {
  const toggleRef = useActorRef(toggleMachine);
  useEffect(() => reportXStateActor(toggleRef, { identify: 'Toggle' }), [toggleRef]);
  return <button onClick={() => toggleRef.send({ type: 'TOGGLE' })}>Toggle</button>;
}
```

The report does not end when the actor stops: `@xstate/react` stops an actor at unmount and may start the same one again. Under StrictMode, `xstate.stop` and `xstate.init` are reported as React stops and starts the actor.

### Versions {#xstate-versions}

XState 5.0.0 and later; XState 4 is served by [`reportStore()`](#recipe-xstate-4). `@xstate/store` 1.0.0 and later, but 3.17.4, which was published broken.

- On XState 5.0.0 to 5.13.x an observer cannot be removed from a system: after the report ends it
  stays attached, doing nothing.
- `handles` is read from an internal field of the snapshot (`_nodes`; `nodes` in XState 6).
- A store's events are reported from `@xstate/store` 2.2.0 (`store.inspect()`); before, each change
  is reported with no action.

## `rocket-state/adapters/tanstack-query` {#tanstack-query}

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
}
```

The queries and mutations of a TanStack Query client, and every change with what the library says caused it. Takes the `QueryClient` of `@tanstack/query-core`, which every binding re-exports. It imports nothing of TanStack Query.

### `reportQueryClient()` {#reportqueryclient}

```ts
function reportQueryClient(
  queryClient: TanStackQueryClient,
  options: ReportQueryClientOptions,
): () => void;

interface ReportQueryClientOptions {
  identify: string;
  shouldReportQuery?: ((query: TanStackQuery) => boolean) | undefined;
  shouldReportMutation?: ((mutation: TanStackMutation) => boolean) | undefined;
  serializeData?: ((data: unknown, owner: TanStackQuery | TanStackMutation) => unknown) | undefined;
  trackCalls?: boolean | undefined;
}
```

Returns the function that ends it.

| Option | Description |
| :-- | :-- |
| `identify` | The first word of every label: `Queries` gives `Queries ["todos",1]`, `Queries mutations` and `Queries calls`. Two clients reported at once need two |
| `shouldReportQuery` | Whether a query is reported. Asked once per query; one it refuses, or throws for, is left out |
| `shouldReportMutation` | The same for a mutation. `variables` are what the app passed to `mutate`, and may be a password: leave such a mutation out here |
| `serializeData` | What of a query's or a mutation's data is reported: a summary, a part, or `undefined` to leave it out. Called at each report while a session is on; when it throws, that report leaves the data out |
| `trackCalls` | `true` to see the calls of the client that change queries, each with how many queries it matched (below) |

```ts
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

const queryClient = new QueryClient();

const isInfinite = (data: unknown): data is InfiniteData<unknown> =>
  typeof data === 'object' && data !== null && 'pages' in data;

reportQueryClient(queryClient, {
  identify: 'Queries',
  serializeData: (data) =>
    isInfinite(data) ? { pageCount: data.pages.length, lastPage: data.pages.at(-1) } : data,
  shouldReportMutation: (mutation) =>
    !(Array.isArray(mutation.options.mutationKey) && mutation.options.mutationKey[0] === 'login'),
});
```

- **What it costs.** It subscribes to the query cache and the mutation cache as it is called;
  while no session is on, its listeners only ask whether one is on. It subscribes to nothing else
  (not the focus or online managers). While a session is on, every report reads the query and
  sends its data again: trim large data, an infinite query's `pages` above all, with
  `serializeData`.
- **`trackCalls: true`** is the one option that changes something of the app's: while the report
  lasts, it replaces seven methods of this client (`invalidateQueries`, `refetchQueries`,
  `resetQueries`, `removeQueries`, `cancelQueries`, `setQueryData`, `setQueriesData`), as
  properties of the instance. Each call is passed on as it was made, its result and its errors
  untouched. The function returned puts each back, unless something replaced it since.

### What an agent sees {#tanstack-query-agent}

| Label | Its value |
| :-- | :-- |
| `<identify> <queryHash>`, one per query: `Queries ["todos",1]` | `queryKey`; `state`, the word TanStack Query's devtools show (`fetching`, `inactive`, `paused`, `stale`, `fresh`); `status` (4's `loading` is `pending`); `fetchStatus`; `fetchMore`, the direction of the page an infinite query is fetching; `isStale`; `isInvalidated`; `observers`; `data`; `dataUpdatedAt`; `error`; `errorUpdatedAt`; `fetchFailureCount`; `fetchFailureReason`; `meta` when the query has one |
| `<identify> mutations` | The latest twenty mutations, newest last, by `mutationId`: `mutationKey`, `status`, `isPaused`, `failureCount`, `failureReason`, `error`, `submittedAt`, `variables`, `data`, `scope` |
| `<identify> calls`, with `trackCalls` | The latest twenty calls, `{ method, filters, matched }`: the plain filters (`queryKey`, `exact`, `type`, `refetchType`, `stale`, and `predicate: true`), and how many queries they matched before the call ran |

A query's label is made as a session first sees the query and ends as the cache removes it (`removeQueries`, garbage collection, `clear()`). A label holds a `[`, so a path of it is quoted: `["Queries [\"todos\",1]"].data`. An error with a message is `"<name>: <message>"`, so that what it holds beside (an `AxiosError` holds the request's headers) is not sent.

| Action | When |
| :-- | :-- |
| `added` | The cache made the query while a session is on (one it held before is first reported with no action) |
| `fetch`, `success`, `invalidate`, `pause`, `continue` | The cache's own action |
| `error` with `message` | The query failed |
| `failed` with `failureCount` and `message` | A try failed and will be retried |
| `setState` | A hydration of a query that existed, a reset |
| `cancelled` | A fetch was cancelled |
| `observers` | The number of observers changed |
| `stale` | Only the staleness turned, with time, while the query has observers |
| `{ type, mutationId, mutationKey }` | A mutation: `type` is `added`, `pending`, `success`, `error`, `failed`, `pause`, `continue` or `removed` |
| `{ type: <method>, matched }` | A tracked call: an `invalidateQueries` that matched no query, of which the cache says nothing, is one event |

A `success` the app wrote (`setQueryData`, an optimistic update, its rollback) has the origin `setQueryData`. With `trackCalls`, every query report made while a tracked call runs has the method as its origin; what the call starts and finishes later (a refetch's `success`) has none. An `invalidateQueries` that marked the query:

```json
{
  "id": 32666151283038,
  "msSinceSessionStart": 365,
  "type": "tanstackQuery/Queries [\"todos\",1]",
  "origin": "invalidateQueries",
  "action": { "type": "invalidate" },
  "changes": [
    { "path": "[\"Queries [\\\"todos\\\",1]\"].isInvalidated", "before": false, "after": true }
  ]
}
```

### What it does not show {#tanstack-query-not-shown}

- Why a fetch started: a mount, a window focus, an interval, an invalidation and a reconnect look
  alike to the cache. The order of events says it: an `invalidate` followed by a `fetch` of the
  same query is an invalidation.
- A mutation's `context`, the value `onMutate` returned.
- The events that change nothing shown: an observer's options set at every render, results worked
  out again to the same state.

### Where it lives in an app {#tanstack-query-in-an-app}

| Where the client is made | What to do |
| :-- | :-- |
| At module level | `reportQueryClient()` beside it, as above |
| In a component, `useState(() => new QueryClient())` | From a component under the provider, with the library's own hook, never in the initializer, which React may run twice (below) |
| Next.js, `getQueryClient()` | On the browser's branch only, never for a client made per request on the server: each would take the labels over and stay subscribed |
| In a test | Nothing: with no session on, nothing is read. Or the function it returns |

```tsx
import React, { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export function ReportQueries() {
  const client = useQueryClient();
  useEffect(() => reportQueryClient(client, { identify: 'Queries' }), [client]);
  return null;
}
```

### Versions {#tanstack-query-versions}

`@tanstack/query-core` 4.0.0 and later, and every binding that re-exports it; TanStack Query 3 is served by [`reportStore()`](#recipe-tanstack-query-3). 4.39.0 and 5.94.4 are not tested: each was published without its JavaScript.

- `fetchFailureReason` and `failureReason`, and the `message` of `failed`, from 4.13.0.
- `submittedAt` of a mutation from 5.
- A cancelled fetch: before 5.85.2 the library dispatches an `error` that carries a
  `CancelledError`; from 5.85.2 it puts the query back with a `setState`. Both are `cancelled`.

## `rocket-state/adapters/react` {#react}

```tsx
import React from 'react';
import { useReducer, useState } from 'rocket-state/adapters/react';

type CartAction = { type: 'added'; item: string };

function cartReducer(items: string[], action: CartAction) {
  return action.type === 'added' ? [...items, action.item] : items;
}

function AddButton({ onAdd }: { onAdd: () => void }) {
  return <button onClick={onAdd}>Add</button>;
}

export function Cart() {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  return (
    <AddButton
      onAdd={() => {
        dispatch({ type: 'added', item: 'tea' });
        dispatch({ type: 'added', item: 'milk' });
        setCoupon('SPRING');
      }}
    />
  );
}
```

React's own hooks, which also report the value they hold when they are given a label as one more, last argument; without it each is React's hook and reports nothing. `useReport()` reports any value a component has committed, and `reportRootErrors()` what React catches. It imports React and nothing of Rocket State's engine.

### `useState`, `useReducer`, `useMemo` {#hooks}

```ts
function useState<State>(
  initialState: State | (() => State),
  options?: ReportedHookOptions,
): [State, React.Dispatch<React.SetStateAction<State>>];

function useReducer<State, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialState: State,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];

function useReducer<State, Initial, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialArgument: Initial,
  init: (initialArgument: Initial) => State,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];

function useMemo<Value>(
  factory: () => Value,
  dependencies: ReadonlyArray<unknown> | undefined,
  options?: ReportedHookOptions,
): Value;

interface ReportedHookOptions {
  identify: string;
}

type ReducerActionArguments = [] | [action: unknown];
```

Each returns what React's hook returns. With a label, the setter or `dispatch` is a stable function of the adapter's (the same for the life of the component, as React's is), which calls React's once, at once.

- **Give the label on every render of a component, or on none**, as the hooks a component calls
  must be the same on every render. With an `init` function, the label is the fourth argument,
  also after an `init` of `undefined`.
- **Reported as React commits**: when the component mounts, then after every commit that changed
  the value, from effects, never from a render React may throw away. Unmounting ends the label.
- **`useReducer` reports the actions** React applied in the render it committed: the one action, or
  `{ batched: [first, second] }` in the order React applied them, a hundred at most
  (`actionsNotListed` counts the rest). An action that changed nothing is left out. An action React
  applies again (a transition an urgent update overtook) is listed with every commit that applied
  it. The reducer is called exactly as often as React calls it.
- **`useMemo`** reports the value when it is first committed and whenever a new one is. `factory`
  is called exactly when React calls it. `dependencies` may be `undefined`, as React 16.8 to 18
  allow.

### `useActionState()` {#useactionstate}

```ts
function useActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean];

function useActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  permalink: string | undefined,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean];
```

```tsx
import React from 'react';
import { useActionState } from 'rocket-state/adapters/react';

async function signUpAction(message: string, form: FormData) {
  return form.get('email') ? 'Welcome' : 'Enter an email';
}

export function SignUp() {
  const [message, signUp, isPending] = useActionState(signUpAction, '', { identify: 'Sign-up' });
  return (
    <form action={signUp}>
      <input name="email" />
      <button disabled={isPending}>Sign up</button>
      <p>{message}</p>
    </form>
  );
}
```

React 19's `useActionState`. Reported as `{ state, isPending }`. The action of a report is what the dispatch function was called with: a commit that is pending lists the payloads dispatched since the last commit (the request in flight); the commit that is no longer pending lists every payload React then applied. A `FormData` is written as its fields, a field named like a secret redacted. With a `permalink`, the label is the fourth argument, also after a `permalink` of `undefined`. The origin names the components that called the dispatch function; a form's `action`, which React calls itself, names none.

- The action function is handed to React as it is, and called only by React, once per dispatch,
  in StrictMode too. The payloads are noted at the dispatch function the hook returns, which
  carries React's own fields: a form a server renders with a Server Function still posts before
  the JavaScript loads.
- An async action's state is reported when React commits it, not when its promise settles.

### `useOptimistic()` {#useoptimistic}

```ts
function useOptimistic<State>(
  passthrough: State,
  options?: ReportedHookOptions,
): [State, (action: State | ((pendingState: State) => State)) => void];

function useOptimistic<State, Action>(
  passthrough: State,
  reducer: (state: State, action: Action) => State,
  options?: ReportedHookOptions,
): [State, (action: Action) => void];
```

```tsx
import React from 'react';
import { useOptimistic } from 'rocket-state/adapters/react';

function appendTodo(todos: string[], title: string) {
  return [...todos, title];
}

export function Todos({ todos, save }: { todos: string[]; save: (title: string) => Promise<void> }) {
  const [shownTodos, addTodo] = useOptimistic(todos, appendTodo, { identify: 'Todos shown' });
  async function add(form: FormData) {
    const title = String(form.get('title'));
    addTodo(title);
    await save(title);
  }
  return (
    <form action={add}>
      <input name="title" />
      <ul>
        {shownTodos.map((title) => (
          <li key={title}>{title}</li>
        ))}
      </ul>
    </form>
  );
}
```

React 19's `useOptimistic`. Reported as `{ state, isOptimistic }`: `state` is what the component shows, and `isOptimistic` is `true` while that is not the value passed in, an update the server has not confirmed. With a reducer, the action lists what the setter was given since the last commit; without one, the change shows the state. When React drops the optimistic state, the commit that shows the value passed in again has the origin `settled`, and its `state` says whether the screen converged or rolled back. The reducer is handed to React as it is; the adapter never calls it.

### `useReport()` and `<Report>` {#usereport}

```ts
function useReport<Value>(value: Value, options: ReportedHookOptions): Value;
function Report(props: ReportProps): null;

interface ReportProps extends ReportedHookOptions {
  value: unknown;
}
```

```tsx
import React from 'react';
import { useReport } from 'rocket-state/adapters/react';

const ThemeContext = React.createContext<'light' | 'dark'>('light');

export function Toolbar({ query }: { query: string }) {
  const theme = useReport(React.useContext(ThemeContext), { identify: 'Theme' });
  const [isPending] = React.useTransition();
  useReport(isPending, { identify: 'Search pending' });
  const shownQuery = useReport(React.useDeferredValue(query), { identify: 'Shown query' });
  return <p className={theme}>{shownQuery}</p>;
}
```

Reports any value a component has committed, under a label, and returns it: a context's value, `useTransition`'s `isPending`, what `useDeferredValue` hands back, a snapshot of `useSyncExternalStore`, what a data-fetching or a router hook returned. `<Report value={this.state.filters} identify="Filters" />` does the same in a class component, and renders nothing. The label is required.

- Reported as the other hooks of this entry report: after every commit whose value is another one
  than the last (`Object.is`). A value made anew in every render (an object literal) is reported
  after every commit: wrap it in `useMemo`, and the server counts the repeats as
  [`unchangedRepeats`](/reference/mcp#status).
- Hand it data, not a React element or a DOM node. It holds no state, never makes the component
  render, and calls nothing of the app's.

### `reportRootErrors()` {#reportrooterrors}

```ts
function reportRootErrors(handlers?: RootErrorHandlers): RootErrorCallbacks;

interface RootErrorHandlers {
  onCaughtError?: ((error: unknown, errorInfo: CaughtErrorInfo) => void) | undefined;
  onUncaughtError?: ((error: unknown, errorInfo: RootErrorInfo) => void) | undefined;
  onRecoverableError?: ((error: unknown, errorInfo: RootErrorInfo) => void) | undefined;
}

interface RootErrorCallbacks {
  onCaughtError: (error: unknown, errorInfo: CaughtErrorInfo) => void;
  onUncaughtError: (error: unknown, errorInfo: RootErrorInfo) => void;
  onRecoverableError: (error: unknown, errorInfo: RootErrorInfo) => void;
}
```

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportRootErrors } from 'rocket-state/adapters/react';
import { App } from './App';

createRoot(document.getElementById('root')!, { ...reportRootErrors() }).render(<App />);
```

The three error callbacks of a root, which report what React catches or recovers from. From React 19 such errors are no longer thrown again, so an agent that cannot read the console learns of them only this way. Each is an event of its own, `error/react caught`, `error/react uncaught` or `error/react recoverable`, with `error` and the action `{ message, name, components }`: the names of the first five components of React's component stack, the one that threw first.

- Giving a root a callback replaces what React does by default for that kind of error, so each
  callback does what React's default does, unless the app hands its own
  (`reportRootErrors({ onCaughtError: logToService })`), which is called after the report. The
  console reads as it does without it.
- It reports only while a session is on, never throws, and keeps nothing.

### What an agent sees {#react-agent}

One label per hook, numbered per mounted instance (`Row`, `Row#2`); its source is the hook's name. The origin of a change is the component that made the call: the one that created the element whose handler called the setter or `dispatch`, as React's owner stack names it, each component once when several called. Two dispatches and a set in one click, then a click in the second `Row`:

```json
{
  "id": 32666151283052,
  "msSinceSessionStart": 332,
  "type": "useReducer/Cart",
  "origin": "AddButton",
  "action": {
    "batched": [
      { "type": "added", "item": "tea" },
      { "type": "added", "item": "milk" }
    ]
  },
  "changes": [
    { "path": "Cart[0]", "after": "tea" },
    { "path": "Cart[1]", "after": "milk" }
  ]
}
```

```json
{
  "id": 32666151283054,
  "msSinceSessionStart": 334,
  "type": "useState/Row#2",
  "origin": "Row",
  "changes": [{ "path": "Row#2", "before": false, "after": true }]
}
```

| Hook | Value | Action | Origin |
| :-- | :-- | :-- | :-- |
| `useState` | The state | none | The calling component |
| `useReducer` | The state | The actions applied | The calling component |
| `useMemo`, `useReport` | The value | none | none |
| `useActionState` | `{ state, isPending }` | The payloads | The calling component; none for a form's `action` |
| `useOptimistic` | `{ state, isOptimistic }` | What the setter was given, with a reducer | The calling component, or `settled` |

### What it does not show {#react-not-shown}

- An origin where React's owner stack cannot name the caller: before React 19.1, in every
  production build, after an `await`, in a timer, in a form's action, during a render, or in an
  effect (where the owner stack names the component that rendered the effect's component).
- The arguments bound to an action function (`signUpAction.bind(null, userId)`), which never pass
  through the dispatch function.
- A value React computed in a render it did not commit.
- What `useReducer` names as callers is the calls since the last commit, which is not always the
  actions it lists: a dispatch a transition holds back is named by the first commit after it.

### Where it lives in an app {#react-in-an-app}

| Case | What happens |
| :-- | :-- |
| Several mounted instances of one component | Give each a label of its own (`` `Row ${id}` ``), or let them be numbered: the first under the label, the next as `Row#2` |
| StrictMode | The mount and the effects React runs twice are reported once: no ending, no second mount |
| A hidden `<Activity>` (React 19.2 and later), which cleans effects up | Reported as if unmounted: the label ends while hidden and is live again when shown, with the value shown then |
| Server rendering | Renders as React's hook does, reporting nothing |
| A test | Nothing: with no session on, nothing is sent |

### Versions {#react-versions}

React 16.8 and later.

- `useActionState` and `useOptimistic` are React 19's: on 16.8 to 18 the entry still loads, and
  calling them throws what calling React's missing hook throws.
- The origin needs `captureOwnerStack()`, which React has from 19.1, in development builds.
- `reportRootErrors()`: React 19 calls all three callbacks, React 18 only `onRecoverableError`,
  React 16.8 and 17 none. React 18.0 and 18.1 hand over no component stack: no component is listed.
- On React 16, which cleans up and sets up one component after another, a label two components
  swap in one commit is numbered.

## Libraries with no adapter {#no-adapter}

[`reportStore()`](#reportstore) reports any store that has a way to listen and a way to read. Each recipe below was type-checked against the library's own types and run against the server.

### XState 4 {#recipe-xstate-4}

```ts
import { interpret } from 'xstate';
import { reportStore } from 'rocket-state/adapters';
import { checkoutMachine } from './checkoutMachine';

const checkout = interpret(checkoutMachine).start();

reportStore(
  (listener) => checkout.subscribe(listener),
  () => {
    const state = checkout.getSnapshot();
    return { value: state.value, context: state.context };
  },
  {
    identify: 'Checkout',
    describeChange: (state: typeof checkout.state) => ({ action: state.event }),
  },
);
```

### TanStack Query 3 {#recipe-tanstack-query-3}

```ts
import { QueryClient } from 'react-query';
import { reportStore } from 'rocket-state/adapters';

const queryClient = new QueryClient();

type QueryEvent = { type: string; query: { queryHash: string }; action?: { type: string } };
const queryCache = queryClient.getQueryCache();

reportStore(
  // A query's own events (`queryAdded`, `queryUpdated`, `queryRemoved`), not its observers'
  (listener: (event: QueryEvent) => void) =>
    queryCache.subscribe((event) => {
      if (event?.type.startsWith('query')) listener(event);
    }),
  () =>
    Object.fromEntries(
      queryCache.getAll().map((query) => [
        query.queryHash,
        { status: query.state.status, data: query.state.data, error: query.state.error },
      ]),
    ),
  {
    identify: 'Queries',
    describeChange: (event) => ({
      action: { type: event.action?.type ?? event.type, query: event.query.queryHash },
    }),
  },
);
```

### MobX-State-Tree {#recipe-mobx-state-tree}

The snapshot after each change, with the action that made it:

```ts
import { getSnapshot, onAction, onSnapshot, type ISerializedActionCall } from 'mobx-state-tree';
import { reportStore } from 'rocket-state/adapters';
import { cartStore } from './cartStore';

reportStore(
  (listener) => {
    // The action that is running when a snapshot is taken is the cause of its change
    let latestAction: ISerializedActionCall | undefined;
    const stopActions = onAction(cartStore, (call) => {
      latestAction = call;
    });
    const stopSnapshots = onSnapshot(cartStore, () => {
      listener(latestAction);
      latestAction = undefined;
    });
    return () => {
      stopActions();
      stopSnapshots();
    };
  },
  () => getSnapshot(cartStore),
  {
    identify: 'Cart',
    describeChange: (call?: ISerializedActionCall) =>
      call && { action: { type: call.name, args: call.args } },
  },
);
```

### mobx-keystone {#recipe-mobx-keystone}

```ts
import { getSnapshot, onActionMiddleware, onSnapshot, type ActionCall } from 'mobx-keystone';
import { reportStore } from 'rocket-state/adapters';
import { cartStore } from './cartStore';

reportStore(
  (listener) => {
    // The outermost action under way when a snapshot is taken is the cause of its change
    let latestAction: ActionCall | undefined;
    const stopActions = onActionMiddleware(cartStore, {
      onStart(call, context) {
        if (context.parentContext === undefined) latestAction = call;
      },
    });
    const stopSnapshots = onSnapshot(cartStore, () => {
      listener(latestAction);
      latestAction = undefined;
    });
    return () => {
      stopActions();
      stopSnapshots();
    };
  },
  () => getSnapshot(cartStore),
  {
    identify: 'Cart',
    describeChange: (call?: ActionCall) =>
      call && { action: { type: call.actionName, args: call.args } },
  },
);
```

### Nanostores {#recipe-nanostores}

```ts
import { atom } from 'nanostores';
import { reportStore } from 'rocket-state/adapters';

export const $cart = atom<string[]>([]);

// (`listen`, not `subscribe`: it does not call the listener as it is added)
reportStore((listener) => $cart.listen(listener), () => $cart.get(), { identify: 'Cart' });
```

### A signal {#recipe-signals}

```ts
import { signal } from '@preact/signals-core';
import { reportStore } from 'rocket-state/adapters';

export const cart = signal<string[]>([]);

// (`peek()` reads the value without making whatever runs now depend on it)
reportStore((listener) => cart.subscribe(listener), () => cart.peek(), { identify: 'Cart' });
```

### An RxJS `BehaviorSubject` {#recipe-rxjs}

```ts
import { BehaviorSubject } from 'rxjs';
import { reportStore } from 'rocket-state/adapters';

export const cart$ = new BehaviorSubject<string[]>([]);

reportStore((listener) => cart$.subscribe(listener), () => cart$.getValue(), { identify: 'Cart' });
```

### A router's state {#recipe-router}

The location and the navigation under way of a React Router data router, with how each change was made (`PUSH`, `POP`, `REPLACE`):

```ts
import { createBrowserRouter, type RouterState } from 'react-router';
import { reportStore } from 'rocket-state/adapters';
import { routes } from './routes';

export const router = createBrowserRouter(routes);

reportStore(
  (listener) => router.subscribe(listener),
  () => ({
    location: router.state.location,
    navigation: router.state.navigation.state,
    errors: router.state.errors,
  }),
  {
    identify: 'Router',
    describeChange: (state: RouterState) => ({ action: { type: state.historyAction } }),
  },
);
```

## Types {#types}

Each import path exports the types of its own functions:

| Import path | Types |
| :-- | :-- |
| `rocket-state/adapters` | `RocketStateMcp`, `McpSessionOptions`, `McpOptions`, `McpConnectionOptions`, `ReportStoreOptions`, `StoreChangeCause`, `StoreSubscription`, `ReportErrorsOptions` |
| `rocket-state/adapters/redux` | `ReduxReporter`, `ReduxReporterOptions`, `ReduxStateOptions`, `ReduxAction`, `ReduxMiddlewareApi`, `ReduxStore`, `ReportReduxStoreOptions` |
| `rocket-state/adapters/zustand` | `ZustandReporter`, `ZustandReporterOptions`, `ZustandStore`, `ReportZustandStoreOptions` |
| `rocket-state/adapters/mobx` | `ReportMobxObservableOptions` |
| `rocket-state/adapters/valtio` | `ReportValtioProxyOptions` |
| `rocket-state/adapters/jotai` | `JotaiAtom`, `JotaiWritableAtom`, `JotaiStore`, `ReportedJotaiAtoms`, `ReportJotaiAtomsOptions`, `JotaiFamily`, `JotaiFamilyEvent`, `ReportJotaiFamilyOptions` |
| `rocket-state/adapters/recoil` | `ReportRecoilStateOptions`, `ReportRecoilStateProps`, `RecoilNodeDescription`, `RecoilFamilyMember` |
| `rocket-state/adapters/legend-state` | `LegendObservable`, `LegendChange`, `LegendLoadingState`, `ReportLegendObservableOptions` |
| `rocket-state/adapters/xstate` | `XStateInspector`, `ReportXStateOptions`, `ReportXStateActorOptions`, `ReportXStateStoreOptions`, `ReportXStateAtomOptions`, `XStateActor`, `XStateActorState`, `XStateSystem`, `XStateEvent`, `XStateInspectionEvent`, `XStateInspectionObserver`, `XStateStore`, `XStateAtom`, `XStateStoreState`, `XStateSubscribable`, `XStateSubscription` |
| `rocket-state/adapters/tanstack-query` | `ReportQueryClientOptions`, `TanStackQueryClient`, `TanStackQuery`, `TanStackQueryState`, `TanStackMutation`, `TanStackMutationState` |
| `rocket-state/adapters/react` | `ReportedHookOptions`, `ReducerActionArguments`, `ReportProps`, `RootErrorHandlers`, `RootErrorCallbacks`, `RootErrorInfo`, `CaughtErrorInfo` |

The structural types (`ReduxStore`, `ZustandStore`, `JotaiStore`, `LegendObservable`, `XStateActor`, `TanStackQueryClient`) describe the part of a store the adapter uses, so they need no library installed to type-check.

<p class="next">Next <a href="/reference/types">Types</a></p>
