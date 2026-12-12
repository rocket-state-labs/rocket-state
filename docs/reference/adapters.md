---
title: rocket-state/adapters
description: Reference for what every adapter shares - rocketStateMcp, broadcast(), reportStore(), reportErrors(), redaction, the rules every adapter keeps and recipes for stores with no adapter - and a link to each library's own reference.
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
```

Reports the state of another library to [the MCP server](/reference/mcp), where a coding agent reads it with the same tools as a pod's. Each library has an import path of its own, and none of them loads Rocket State's engine. A store of the app's own, or of a library with no adapter, is reported with [`reportStore()`](#reportstore). This page holds what every adapter shares; each library's own adapter is on [its reference page](#libraries). Learn: [Every library your agent can read](/libraries/).

<MovedAnchors from="reference-adapters" />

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
  [`reportRootErrors()`](/libraries/react/errors#reportrooterrors). What a MobX reaction throws is reported by
  [the MobX adapter](/libraries/mobx/flows-and-reactions#errors).

## `defaultRedactedKeys` {#defaultredactedkeys}

```ts
const defaultRedactedKeys: ReadonlyArray<string | RegExp>;
```

The keys whose values are never sent unless `redact` says otherwise. A list given as `redact` replaces it: `[...defaultRedactedKeys, 'iban']` adds to it, and `false` sends everything. The same list as the one of `rocket-state/devtools`: [What is never sent](/reference/mcp#redact).

## What every adapter does {#every-adapter}

These rules hold for every adapter and for `reportStore()`, and are not repeated on each library's pages.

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
  the component uses is the one that changes. In development, while a session is on, a warning says so, once per label,
  for three labels of a program, then once that more are not listed. Only the report that holds
  the label ends it as it stops.
- **React's hooks number their instances.** Two mounted components that report under one label
  are reported apart: the first under the label, the next as `Row#2` (then `#3`, the lowest
  number free). The bare label is free again once the first unmounts. Recoil numbers the nodes of
  a second `<RecoilRoot>` the same way, and `reportJotaiFamily()` two members that would share a
  name.
- **Nothing is sent or written down while no session is on.** An adapter sends nothing, keeps
  nothing for later and calls none of the app's functions (a sanitizer, a selector, `select`,
  `serializeData`) until a session is on. Each adapter that still does something then says so on
  its own pages: the Redux reporter compares the state's top-level values around each action,
  Jotai mounts the atoms it reports, Recoil's observer reads the atoms each transaction modified
  and asks `identify` for a key it has not seen, Legend-State activates a lazy observable.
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
| `action` | What caused the change, where the library names it: a Redux action, a MobX action and its arguments, an XState event, the write of a Jotai atom, a TanStack Query action | Each adapter; `describeChange` of `reportStore()` |
| `origin` | Where the write came from, where the library says: `persist`, `sync`, `reset`, `setQueryData`, the actor that sent an event, the component that called a setter | Each adapter |
| `error` | `"<name>: <message>"`: an action the store was given threw. The event changes no state | Redux, and the source `error` |
| `changedInPlace` | The state is the same object after the action, with other content: it was mutated in place | Redux |
| `ended` | The label's report was stopped | Every adapter |

How the server shows each: [What an event says](/reference/mcp#events).

| `source` | Reported by |
| :-- | :-- |
| `redux` | [`reduxReporter()`](/libraries/redux/reference#reduxreporter), [`reportReduxStore()`](/libraries/redux/reference#reportreduxstore) |
| `zustand` | [`zustandReporter()`](/libraries/zustand/reference#zustandreporter), [`reportZustandStore()`](/libraries/zustand/reference#reportzustandstore) |
| `mobx` | [`reportMobxObservable()`](/libraries/mobx/reference#reportmobxobservable) |
| `valtio` | [`reportValtioProxy()`](/libraries/valtio/reference#reportvaltioproxy) |
| `jotai` | [`reportJotaiAtoms()`](/libraries/jotai/reference#reportjotaiatoms), [`reportJotaiFamily()`](/libraries/jotai/reference#reportjotaifamily) |
| `recoil` | [`<ReportRecoilState />`](/libraries/recoil/reference#reportrecoilstate), [`useReportRecoilState()`](/libraries/recoil/reference#usereportrecoilstate) |
| `legend` | [`reportLegendObservable()`](/libraries/legend-state/reference#reportlegendobservable) |
| `xstate`, `xstateStore` | [`xstateInspector()`](/libraries/xstate/reference#xstateinspector), [`reportXStateActor()`](/libraries/xstate/reference#reportxstateactor), [`reportXStateStore()`](/libraries/xstate/reference#reportxstatestore) |
| `tanstackQuery` | [`reportQueryClient()`](/libraries/tanstack-query/reference#reportqueryclient) |
| `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic`, `useReport` | [The hooks of `rocket-state/adapters/react`](/libraries/react/reference#every-hook) |
| `store` | [`reportStore()`](#reportstore) |
| `error` | [`reportErrors()`](#reporterrors), [`reportRootErrors()`](/libraries/react/reference#reportrooterrors), a MobX reaction |

## Tested releases {#tested-releases}

Every release of each library from the oldest each adapter supports, each installed on its own and run against that adapter's tests; a new release is run the day it is published. How, and what differs between versions: [Every release of every library, tested](/why/adapter-compatibility).

<VerifiedReleases compact />


## Each library's adapter {#libraries}

What each adapter takes, what it reports and what differs between versions are on its library's own reference page:

- **Redux and Redux Toolkit**: [`rocket-state/adapters/redux`](/libraries/redux/reference), `reduxReporter()` and `reportReduxStore()`.
- **Zustand**: [`rocket-state/adapters/zustand`](/libraries/zustand/reference), `zustandReporter()` and `reportZustandStore()`.
- **MobX**: [`rocket-state/adapters/mobx`](/libraries/mobx/reference), `reportMobxObservable()`.
- **Valtio**: [`rocket-state/adapters/valtio`](/libraries/valtio/reference), `reportValtioProxy()`.
- **Jotai**: [`rocket-state/adapters/jotai`](/libraries/jotai/reference), `reportJotaiAtoms()` and `reportJotaiFamily()`.
- **Recoil**: [`rocket-state/adapters/recoil`](/libraries/recoil/reference), `<ReportRecoilState />` and `useReportRecoilState()`.
- **Legend-State**: [`rocket-state/adapters/legend-state`](/libraries/legend-state/reference), `reportLegendObservable()`.
- **XState and XState Store**: [`rocket-state/adapters/xstate`](/libraries/xstate/reference), `xstateInspector()`, `reportXStateActor()` and `reportXStateStore()`.
- **TanStack Query**: [`rocket-state/adapters/tanstack-query`](/libraries/tanstack-query/reference), `reportQueryClient()`.
- **React's hooks**: [`rocket-state/adapters/react`](/libraries/react/reference), `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic`, `useReport()`, `<Report>` and `reportRootErrors()`.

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
| [`rocket-state/adapters/redux`](/libraries/redux/reference#types) | `ReduxReporter`, `ReduxReporterOptions`, `ReduxStateOptions`, `ReduxAction`, `ReduxMiddlewareApi`, `ReduxStore`, `ReportReduxStoreOptions` |
| [`rocket-state/adapters/zustand`](/libraries/zustand/reference#types) | `ZustandReporter`, `ZustandReporterOptions`, `ZustandStore`, `ReportZustandStoreOptions` |
| [`rocket-state/adapters/mobx`](/libraries/mobx/reference#types) | `ReportMobxObservableOptions` |
| [`rocket-state/adapters/valtio`](/libraries/valtio/reference#types) | `ReportValtioProxyOptions` |
| [`rocket-state/adapters/jotai`](/libraries/jotai/reference#types) | `JotaiAtom`, `JotaiWritableAtom`, `JotaiStore`, `ReportedJotaiAtoms`, `ReportJotaiAtomsOptions`, `JotaiFamily`, `JotaiFamilyEvent`, `ReportJotaiFamilyOptions` |
| [`rocket-state/adapters/recoil`](/libraries/recoil/reference#types) | `ReportRecoilStateOptions`, `ReportRecoilStateProps`, `RecoilNodeDescription`, `RecoilFamilyMember` |
| [`rocket-state/adapters/legend-state`](/libraries/legend-state/reference#types) | `LegendObservable`, `LegendChange`, `LegendLoadingState`, `ReportLegendObservableOptions` |
| [`rocket-state/adapters/xstate`](/libraries/xstate/reference#types) | `XStateInspector`, `ReportXStateOptions`, `ReportXStateActorOptions`, `ReportXStateStoreOptions`, `ReportXStateAtomOptions`, `XStateActor`, `XStateActorState`, `XStateSystem`, `XStateEvent`, `XStateInspectionEvent`, `XStateInspectionObserver`, `XStateStore`, `XStateAtom`, `XStateStoreState`, `XStateSubscribable`, `XStateSubscription` |
| [`rocket-state/adapters/tanstack-query`](/libraries/tanstack-query/reference#types) | `ReportQueryClientOptions`, `TanStackQueryClient`, `TanStackQuery`, `TanStackQueryState`, `TanStackMutation`, `TanStackMutationState` |
| [`rocket-state/adapters/react`](/libraries/react/reference#types) | `ReportedHookOptions`, `ReducerActionArguments`, `ReportProps`, `RootErrorHandlers`, `RootErrorCallbacks`, `RootErrorInfo`, `CaughtErrorInfo` |

The structural types (`ReduxStore`, `ZustandStore`, `JotaiStore`, `LegendObservable`, `XStateActor`, `TanStackQueryClient`) describe the part of a store the adapter uses, so they need no library installed to type-check.

<p class="next">Next <a href="/reference/types">Types</a></p>
