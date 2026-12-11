---
title: rocket-state/adapters
description: Reference for what every adapter shares - rocketStateMcp, broadcast(), reportStore(), reportErrors(), redaction and the rules every adapter keeps - with the adapters of Recoil and React's hooks, and a link to each other library's own reference.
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
import { ReportRecoilState, useReportRecoilState } from 'rocket-state/adapters/recoil';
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
  [`reportRootErrors()`](#reportrooterrors). What a MobX reaction throws is reported by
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
  until a session is on. Each adapter whose library does something as it is watched says so on
  its own pages: Jotai mounts the atoms it reports, Recoil's observer reads the atoms each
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
| `recoil` | [`<ReportRecoilState />`, `useReportRecoilState()`](#recoil) |
| `legend` | [`reportLegendObservable()`](/libraries/legend-state/reference#reportlegendobservable) |
| `xstate`, `xstateStore` | [`xstateInspector()`](/libraries/xstate/reference#xstateinspector), [`reportXStateActor()`](/libraries/xstate/reference#reportxstateactor), [`reportXStateStore()`](/libraries/xstate/reference#reportxstatestore) |
| `tanstackQuery` | [`reportQueryClient()`](/libraries/tanstack-query/reference#reportqueryclient) |
| `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic`, `useReport` | [The hooks of `rocket-state/adapters/react`](#react) |
| `store` | [`reportStore()`](#reportstore) |
| `error` | [`reportErrors()`](#reporterrors), [`reportRootErrors()`](#reportrooterrors), a MobX reaction |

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
- **Recoil**: [`rocket-state/adapters/recoil`](#recoil), below.
- **Legend-State**: [`rocket-state/adapters/legend-state`](/libraries/legend-state/reference), `reportLegendObservable()`.
- **XState and XState Store**: [`rocket-state/adapters/xstate`](/libraries/xstate/reference), `xstateInspector()`, `reportXStateActor()` and `reportXStateStore()`.
- **TanStack Query**: [`rocket-state/adapters/tanstack-query`](/libraries/tanstack-query/reference), `reportQueryClient()`.
- **React's hooks**: [`rocket-state/adapters/react`](#react), below.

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
| [`rocket-state/adapters/redux`](/libraries/redux/reference#types) | `ReduxReporter`, `ReduxReporterOptions`, `ReduxStateOptions`, `ReduxAction`, `ReduxMiddlewareApi`, `ReduxStore`, `ReportReduxStoreOptions` |
| [`rocket-state/adapters/zustand`](/libraries/zustand/reference#types) | `ZustandReporter`, `ZustandReporterOptions`, `ZustandStore`, `ReportZustandStoreOptions` |
| [`rocket-state/adapters/mobx`](/libraries/mobx/reference#types) | `ReportMobxObservableOptions` |
| [`rocket-state/adapters/valtio`](/libraries/valtio/reference#types) | `ReportValtioProxyOptions` |
| [`rocket-state/adapters/jotai`](/libraries/jotai/reference#types) | `JotaiAtom`, `JotaiWritableAtom`, `JotaiStore`, `ReportedJotaiAtoms`, `ReportJotaiAtomsOptions`, `JotaiFamily`, `JotaiFamilyEvent`, `ReportJotaiFamilyOptions` |
| `rocket-state/adapters/recoil` | `ReportRecoilStateOptions`, `ReportRecoilStateProps`, `RecoilNodeDescription`, `RecoilFamilyMember` |
| [`rocket-state/adapters/legend-state`](/libraries/legend-state/reference#types) | `LegendObservable`, `LegendChange`, `LegendLoadingState`, `ReportLegendObservableOptions` |
| [`rocket-state/adapters/xstate`](/libraries/xstate/reference#types) | `XStateInspector`, `ReportXStateOptions`, `ReportXStateActorOptions`, `ReportXStateStoreOptions`, `ReportXStateAtomOptions`, `XStateActor`, `XStateActorState`, `XStateSystem`, `XStateEvent`, `XStateInspectionEvent`, `XStateInspectionObserver`, `XStateStore`, `XStateAtom`, `XStateStoreState`, `XStateSubscribable`, `XStateSubscription` |
| [`rocket-state/adapters/tanstack-query`](/libraries/tanstack-query/reference#types) | `ReportQueryClientOptions`, `TanStackQueryClient`, `TanStackQuery`, `TanStackQueryState`, `TanStackMutation`, `TanStackMutationState` |
| `rocket-state/adapters/react` | `ReportedHookOptions`, `ReducerActionArguments`, `ReportProps`, `RootErrorHandlers`, `RootErrorCallbacks`, `RootErrorInfo`, `CaughtErrorInfo` |

The structural types (`ReduxStore`, `ZustandStore`, `JotaiStore`, `LegendObservable`, `XStateActor`, `TanStackQueryClient`) describe the part of a store the adapter uses, so they need no library installed to type-check.

<p class="next">Next <a href="/reference/types">Types</a></p>
