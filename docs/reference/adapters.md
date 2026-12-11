---
title: rocket-state/adapters
description: Reference for rocketStateMcp, broadcast() and the adapters of Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State and React's hooks - what each reports to the MCP server, and when.
---

# `rocket-state/adapters`

```ts
import { rocketStateMcp, broadcast } from 'rocket-state/adapters';
import { reduxReporter, reportReduxStore } from 'rocket-state/adapters/redux';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { ReportRecoilState, useReportRecoilState } from 'rocket-state/adapters/recoil';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { useState, useReducer, useMemo } from 'rocket-state/adapters/react';
```

Reports the state of another library to [the MCP server](/reference/mcp), where a coding agent reads it with the same tools as a pod's. Each library has an import path of its own, and none of them loads Rocket State's engine. Learn: [Keep your state library, get the MCP server](/learn/practice/adapters).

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

The switch of an app that keeps its state in other libraries: it starts the session every adapter reports to. `McpOptions` is the `mcp` option of [`enable({ mcp })`](/reference/mcp#mcp): `port`, `host`, `lru`, and `only` or `except`.

| Method | Description |
| :-- | :-- |
| `enable(options?)` | Starts the session, under `options.name` (default `"Rocket State"`), and reports what every store connected so far holds. Does nothing when a session is already on, the one the DevTools bridge started included |
| `disable()` | Ends the session this switch started. A session the DevTools bridge started is left on |
| `isEnabled()` | `true` while a session is on, whichever switch started it |

- **One session per program.** An app that has pods as well starts it with
  [`rocketStateReduxDevTools.enable({ mcp })`](/reference/devtools#rocketstatereduxdevtools), and
  every adapter reports to that session. The bridge's `enable({ mcp })` replaces a session this
  switch started.
- **`only` and `except` take the labels given to the stores**, and the names of origins, each
  matched whole.
- It loads the sender alone: no pod, no satellite, no tracking.

## `broadcast()` {#broadcast}

```ts
function broadcast(name: string, payload?: unknown, originName?: string): void;
```

Reports an event that changes no state: `broadcast('checkout started', { cartId })`. The server lists it as `broadcast/<name>`, with the payload as `action` and `originName` as `origin`.

- The `broadcast()` of an app without pods: it reaches the session through the sender and loads
  none of the engine. An app with pods uses the one of
  [`rocket-state/devtools`](/reference/devtools#broadcast), which takes an `origin()` and also
  reaches the Redux DevTools extension. Either reaches the session that is on.
- It does nothing until a session is on, keeps nothing for later, and never throws into the code
  that calls it. A `name` that is not a string reports nothing.
- An app that calls it everywhere and turns the session on behind a build-time check ships the
  function and none of the sender.

## What every adapter does {#every-adapter}

- **It reports under a label.** The label is `identify` (the key of an atom for Jotai and Recoil),
  and the event type is `<source>/<label>`: `redux/Shop`.
- **At connect**, it reports what the store holds, when a session is on; otherwise as the next
  session starts (one the DevTools bridge starts hears of it with the first report of any
  adapter). A store is shown as soon as it is connected, its first event naming the whole label
  as `changed`.
- **At each change**, it reports what the store holds then, with an action where the library names
  one. The server works out which paths changed.
- **It writes the value down at once**, as JSON, with the tags a pod's value has (`Map`, `Set`,
  `Date`, a function, an `Error`). A library that goes on changing its objects in place is shown as
  it was at each change.
- **It never throws into the library or the app.** A store that cannot be read at some moment is
  not reported at that moment.
- **Ending it** stops the reports. What the server holds of the store stays as it was.

| `source` | Reported by |
| :-- | :-- |
| `redux` | [`reduxReporter()`](#reduxreporter), [`reportReduxStore()`](#reportreduxstore) |
| `zustand` | [`reportZustandStore()`](#zustand) |
| `mobx` | [`reportMobxObservable()`](#mobx) |
| `valtio` | [`reportValtioProxy()`](#valtio) |
| `jotai` | [`reportJotaiAtoms()`](#jotai) |
| `recoil` | [`<ReportRecoilState />`, `useReportRecoilState()`](#recoil) |
| `legend` | [`reportLegendObservable()`](#legend-state) |
| `useState`, `useReducer`, `useMemo` | [The hooks of `rocket-state/adapters/react`](#react) |

## Tested releases {#tested-releases}

Every release of each library from the oldest each adapter supports, each installed on its own and run against that adapter's tests; a new release is run the day it is published. How, and what differs between versions: [Every release of every library, tested](/why/adapter-compatibility).

<VerifiedReleases compact />

## `rocket-state/adapters/redux` {#redux}

Redux 1.0.0 and later, and Redux Toolkit 1.0.3 and later: every release of both is tested. It imports nothing of Redux.

### `reduxReporter()` {#reduxreporter}

```ts
function reduxReporter(options: ReduxReporterOptions): ReduxReporter;

interface ReduxReporterOptions {
  identify: string;
}

interface ReduxReporter {
  (api: ReduxMiddlewareApi): <Dispatched>(
    next: (action: Dispatched) => unknown,
  ) => (action: Dispatched) => unknown;
  stopReporting(): void;
}
```

```ts
import { configureStore } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartReducer } from './cart';

export const store = configureStore({
  reducer: { cart: cartReducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

A middleware. It reports the state as the store is created, and after every action the new state with that action. With `createStore`: `applyMiddleware(thunk, reduxReporter({ identify: 'Shop' }))`.

- **Put it last**, after the thunk middleware and every other one: what reaches it is then what
  reaches the reducers. A thunk, a promise, anything that is not an object with a `type`, is
  passed on and not reported, and what the rest of the chain returns is returned untouched.
- **An action that changed nothing is reported too.** It was dispatched, and seeing that it
  changed nothing often answers the question.
- **An action a reducer throws for is not reported**, and the error is the app's, as before.
- **`stopReporting()`** ends the reports of every store the reporter was given to; the store goes
  on working. Call it when a store is thrown away while the program goes on: a store made per
  request on a server, the store of one test.
- It never changes a state or an action.

### `reportReduxStore()` {#reportreduxstore}

```ts
function reportReduxStore(store: ReduxStore, options: ReportReduxStoreOptions): () => void;

interface ReduxStore {
  getState(): unknown;
  subscribe(listener: () => void): () => void;
}
```

For a store the app cannot add a middleware to, one a library made: `reportReduxStore(store, { identify: 'Shop' })`. Returns the function that ends it.

- **It reports what changed, without the action**: a store tells its listeners that something was
  dispatched, never what. Prefer `reduxReporter()` wherever the app creates the store.
- A dispatch that changed nothing is not reported, and with Redux Toolkit's `autoBatchEnhancer`
  several actions may be one report.
- Give a store one of the two, not both: both would report every change.

## `rocket-state/adapters/zustand` {#zustand}

```ts
function reportZustandStore(store: ZustandStore, options: ReportZustandStoreOptions): () => void;

interface ZustandStore {
  getState(): unknown;
  subscribe(listener: (state: unknown, previousState: unknown) => void): () => void;
}
```

```ts
import { create } from 'zustand';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

export const useCart = create(() => ({ items: [] as string[] }));

reportZustandStore(useCart, { identify: 'Cart' });
```

Reports a store made with `create()` (the hook) or `createStore()` (`zustand/vanilla`), in every version of Zustand (before Zustand 3, hand it the `api` that `create()` returns beside the hook). Returns the function that ends it. It imports nothing of Zustand.

- A function the store holds beside its data (an action) is written as its name, and never
  called.
- Zustand names no action for a change: the server shows what changed.

## `rocket-state/adapters/mobx` {#mobx}

```ts
function reportMobxObservable(observable: object, options: ReportMobxObservableOptions): () => void;
```

```ts
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  addItem(item: string) {
    this.items.push(item);
  }
}

export const cartStore = new CartStore();

reportMobxObservable(cartStore, { identify: 'Cart' });
```

Takes an observable object, array, `Map`, `Set` or box, or a class instance made observable with `makeObservable` or `makeAutoObservable`. Returns the function that ends it. MobX 6 or later is a peer dependency.

- **What is reported** is the observable's data, copied with MobX's `toJS`: nested observables
  included, computed values (getters) left out, as the data they come from is there. A field that
  is not observable is copied as it is, but a change of it alone is not reported; `#private`
  fields and methods are not reported.
- **One report per action.** The writes of an action, `runInAction` or `transaction` are one
  report, when the outermost of them ends.
- **The action** is that outermost action, by its MobX name, with its arguments where they are
  plain data: `{ type: 'addItem', args: ['tea'] }`. The step of a `flow` is named as MobX names it
  (`load - runid: 1 - yield 0`). A write outside any action has none.
- **Action names need a development build of MobX.** They come from MobX's `spy`, which a
  production build of MobX leaves out.
- **While a session is on** it reads the whole observable after every change, which is what a
  report of it takes. While none is, it does not read or watch the observable at all.

## `rocket-state/adapters/valtio` {#valtio}

```ts
function reportValtioProxy(proxyObject: object, options: ReportValtioProxyOptions): () => void;
```

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[] });

reportValtioProxy(cart, { identify: 'Cart' });
```

Reports a `proxy()` state. Returns the function that ends it. Valtio 1.0.0 or later is a peer dependency; the adapter imports `subscribe` and `snapshot` from `valtio/vanilla`, which loads no React.

- **What is reported** is Valtio's `snapshot()`: nested objects and arrays as plain data, a getter
  as the value it gives, a `proxyMap()` or a `proxySet()` as a `Map` or a `Set`.
- **One report per turn**, as Valtio tells a component: three writes in one click are one event,
  and `items.push(item)` is one event too.
- **A `ref()` value** is written as it is when a change is reported: Valtio announces no change
  made inside it.
- **A promise** is written as a promise (`{ __type: 'Promise' }`) with Valtio 2, which keeps it in the snapshot as it is. Valtio 1
  puts the value it settled with there, and reports a change as it settles.
- Valtio names no action for a change: the server shows what changed.

## `rocket-state/adapters/jotai` {#jotai}

```ts
function reportJotaiAtoms<Atoms extends Record<string, JotaiAtom<unknown>>>(
  store: JotaiStore,
  atoms: Atoms & ReportedJotaiAtoms<Atoms>,
): () => void;
```

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);
export const countAtom = atom((get) => get(cartAtom).length);

reportJotaiAtoms(getDefaultStore(), { Cart: cartAtom, Count: countAtom });
```

Reports each atom under its key in `atoms`, with the store the app gives its `<Provider>`, or `getDefaultStore()`. Returns the function that ends all of it. Jotai 2.0.0 and later; it imports nothing of Jotai.

- **Reporting an atom mounts it.** Each atom is subscribed to in the store: its `onMount` runs now,
  not when a component first uses it, and it stays mounted (a derived atom keeps its dependencies
  mounted too) until the function this returns is called. This holds whether or not a session is
  on, so connect it where the session is turned on, in development.
- **A derived atom** is reported like any other: its value is state. A write-only atom
  (`atom(null, write)`) holds nothing, and the types refuse it.
- **An async atom** is reported as `undefined` while its promise is pending, then as the value it
  resolved to, or the reason it was rejected with. An atom whose read throws is reported as what
  it threw.
- **Atoms of two stores** are reported by two calls, under labels of their own.
- An atom whose `onMount` throws makes the call throw that error, as mounting it in a component
  would, and leaves no atom of the call connected.
- Jotai names no action for a change: the server shows what changed.

## `rocket-state/adapters/recoil` {#recoil}

```ts
function ReportRecoilState(props: ReportRecoilStateOptions): null;
function useReportRecoilState(options?: ReportRecoilStateOptions): void;

interface ReportRecoilStateOptions {
  identify?: ((key: string) => string | undefined) | undefined;
}
```

```tsx
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
import { App } from './App';

export function Root() {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState />}
      <App />
    </RecoilRoot>
  );
}
```

Reports the atoms of the `<RecoilRoot>` it is rendered in, each as a piece of state of its own. `<ReportRecoilState />` renders nothing; `useReportRecoilState()` is the same as a hook. Render it once in each root. Recoil 0.0.11 or later is a peer dependency.

- **As it mounts**, it reports every atom that has been read and has a value; after that, every
  atom a transaction modified, once per transaction. Unmounting ends it.
- **The label is the atom's key** by default. `identify(key)` returns another label, or
  `undefined` to leave the atom out; it is asked once per atom. Two roots hold atoms of the same
  keys: give each its own labels (`` (key) => `Editor ${key}` ``).
- **Atoms are reported, selectors are not.** Recoil tells no observer which selectors a
  transaction changed, and the reporter never runs one itself, which would run the app's code and
  start its requests where the app did not.
- **An atom that is loading** is reported once it has a value; one that failed is reported with
  its error. An atom whose default is another atom or a selector is reported while it holds a
  value of its own: once it is set, and not when it is reset.
- **Render it in development only.** It is built on Recoil's transaction observer, which copies
  the root's state at every transaction whether a session is on or not.
- Recoil names no action for a change: the server shows what changed.

## `rocket-state/adapters/legend-state` {#legend-state}

```ts
function reportLegendObservable(
  observable: LegendObservable,
  options: ReportLegendObservableOptions,
): () => void;

interface LegendObservable {
  peek(): unknown;
  onChange(listener: (change: LegendChange) => void): () => void;
}
```

```ts
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ cart: { items: [] as string[] } });

reportLegendObservable(shop$, { identify: 'Shop' });
```

Reports an observable of Legend-State 1.2.0 and later, version 3's pre-releases included: one made with `observable()`, a child of one (`shop$.cart`), one that holds a primitive or an array, a `computed()`. Returns the function that ends it. It imports nothing of Legend-State. Its events are `legend/<label>`.

- **A change anywhere inside the observable is reported**: `shop$.cart.items[0].qty` changing is a
  report of `shop$`, once per `set()` or once per `batch()`.
- **Where a change came from**, in version 3: one that a sync plugin's remote data made has the
  origin `sync`, and one that persisted data made has `persist`. In a batch that mixes both, the
  first write of the batch decides.
- **Connecting activates a lazy observable**, as any listener does: a `computed()`, and in
  version 3 an observable made of a function, `linked()` or `synced()`, runs or starts loading as
  it is connected, also while no session is on.
- A function inside a version 3 observable (a computed child) is reported as a function until
  something reads it, and by its value from then on.
- Legend-State names no action for a change: the server shows what changed.

## `rocket-state/adapters/react` {#react}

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

```tsx
import React from 'react';
import { useMemo, useReducer, useState } from 'rocket-state/adapters/react';

type FormAction = { type: 'typed'; email: string } | { type: 'cleared' };

function formReducer(form: { email: string }, action: FormAction) {
  return action.type === 'typed' ? { email: action.email } : { email: '' };
}

export function Checkout({ prices }: { prices: number[] }) {
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  const [form, dispatch] = useReducer(formReducer, { email: '' }, { identify: 'Checkout form' });
  const total = useMemo(() => prices.reduce((sum, price) => sum + price, 0), [prices], {
    identify: 'Cart total',
  });

  return (
    <form>
      <input value={coupon} onChange={(event) => setCoupon(event.target.value)} />
      <input
        value={form.email}
        onChange={(event) => dispatch({ type: 'typed', email: event.target.value })}
      />
      <output>{total}</output>
    </form>
  );
}
```

React's own `useState`, `useReducer` and `useMemo`, which also report the value they hold when they are given a label as one more, last argument. Each returns what React's hook returns: the state and the same stable setter or `dispatch`, or React's value. Without the label each is React's hook and reports nothing. React 16.8 or later.

- **Give the label on every render of a component, or on none**, as the hooks a component calls
  must be the same on every render.
- **Give each mounted component a label of its own** (`` `Row ${id}` ``): two components mounted
  under one label both report to it, and the one that committed last is what the server holds.
- **Reported as React commits**: when the component mounts, then after every commit that changed
  the value, from effects, never from a render React may throw away. Unmounting ends it.
- **`useReducer` reports the action** that changed the state, as a Redux event carries it. When
  several dispatches are applied in one render, the commit is one report whose action is
  `{ batched: [first, second, third] }`, in the order React applied them; an action that changed
  nothing is left out of that list. The reducer is called exactly as often as React calls it.
  With an `init` function, the label is the fourth argument.
- **`useMemo`** reports the value when it is first committed and whenever a new one is. `factory`
  is called exactly when React calls it. `dependencies` may be `undefined`, as React 16.8 to 18
  allow.
- `useState` names no cause for a change: the server shows what changed.

## Types {#types}

Each import path exports the types of its own functions:

| Import path | Types |
| :-- | :-- |
| `rocket-state/adapters` | `RocketStateMcp`, `McpSessionOptions`, `McpOptions`, `McpConnectionOptions` |
| `rocket-state/adapters/redux` | `ReduxReporter`, `ReduxReporterOptions`, `ReduxMiddlewareApi`, `ReduxStore`, `ReportReduxStoreOptions` |
| `rocket-state/adapters/zustand` | `ZustandStore`, `ReportZustandStoreOptions` |
| `rocket-state/adapters/mobx` | `ReportMobxObservableOptions` |
| `rocket-state/adapters/valtio` | `ReportValtioProxyOptions` |
| `rocket-state/adapters/jotai` | `JotaiAtom`, `JotaiStore`, `ReportedJotaiAtoms` |
| `rocket-state/adapters/recoil` | `ReportRecoilStateOptions` |
| `rocket-state/adapters/legend-state` | `LegendObservable`, `LegendChange`, `ReportLegendObservableOptions` |
| `rocket-state/adapters/react` | `ReportedHookOptions`, `ReducerActionArguments` |

The structural types (`ReduxStore`, `ZustandStore`, `JotaiStore`, `LegendObservable`) describe the part of a store the adapter uses, so they need no library installed to type-check.

<p class="next">Next <a href="/reference/types">Types</a></p>
