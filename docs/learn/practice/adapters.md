---
title: Keep your state library, get the MCP server
description: Report Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query, React's own hooks or any other store to the MCP server, so a coding agent reads that state, what changed it and what threw.
---

# Keep your state library, get the MCP server

<p class="lede">Your state stays where it is: Redux, Zustand, MobX, XState, TanStack Query, React's own hooks. Add one line per store, and the coding agent driving your app stops guessing from the screen. It reads what each store holds, what every click changed, the action that changed it, and what threw. Nothing to migrate, and none of Rocket State's engine in your app.</p>

<div class="rs-visual vp-raw rs-bay">
<AdapterScene />
</div>

Rocket State is first a power-up for your coding agent, for the state library you already use: an [MCP server](/learn/practice/mcp) that ships in the package, and an adapter for each library. Its own state engine, pods, is there when you want the fastest one, and it reports to the same server with the same tools.

## The first two minutes {#first-two-minutes}

**1. The app turns the session on.** In its entry file, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

**2. The store gets a label.** The adapter of its library reports it under that name. A Redux Toolkit store takes the reporter as its last middleware:

```ts
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const prices: Record<string, number> = { 'fuel-cell': 40 };

const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] as string[], total: 0 },
  reducers: {
    added(cart, action: PayloadAction<string>) {
      cart.items.push(action.payload);
      cart.total += prices[action.payload];
    },
  },
});

export const store = configureStore({
  reducer: { cart: cartSlice.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

**3. The agent gets the server.** `npx rocket-state mcp` ships in the package. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

**4. Ask.** Run the app, and ask: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, whose `cursor` marks now, clicks, then calls `wait_for_event` with that cursor and `detail: "changes"`. The answer is the event itself:

```json
{
  "events": [
    {
      "id": 55101763446002,
      "msSinceSessionStart": 411,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "fuel-cell" },
      "changes": [
        { "path": "Shop.cart.items[0]", "after": "fuel-cell" },
        { "path": "Shop.cart.total", "before": 0, "after": 40 }
      ]
    }
  ],
  "cursor": "55101763447-55101763446002",
  "timedOut": false
}
```

- **The click reached the store.** `redux/Shop` is your Redux store, under the label you gave it.
- **Which action did it.** `cart/added`, with its payload, exactly as it reached the reducers.
- **What it changed.** Each path with its value before and after, worked out by the server. If the screen still shows an empty cart, the store is right and the fault is in the component that reads it.

Other clients (Cursor, Codex, any MCP client) connect as they do for pods: [Let a coding agent see your state](/learn/practice/mcp#the-server).

## Turn the session on {#rocketstatemcp}

One switch per program, and which one depends on whether the app has pods:

<div class="table-scroll">

| Your app | Turns the session on with |
| :-- | :-- |
| Keeps all its state in other libraries | `rocketStateMcp.enable()`, from `rocket-state/adapters` |
| Has pods as well, or is moving to them | `rocketStateReduxDevTools.enable({ mcp })`, from `rocket-state/devtools`: see [Alongside pods](#alongside-pods) |

</div>

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

rocketStateMcp.enable({ name: 'Orbit Supply', port: 7717, except: ['Theme'] });
```

`rocketStateMcp` starts the session your stores report to. It takes the options of [`enable({ mcp })`](/learn/practice/mcp#mcp-option), and `name`, what the server shows for the app.

<div class="table-scroll">

| Option | Default | What it does |
| :-- | :-- | :-- |
| `name` | `'Rocket State'` | The name `status` shows for the app |
| `port` | `7717` | The port `npx rocket-state mcp` listens on |
| `host` | `'127.0.0.1'` | The machine that server runs on, as the app reaches it |
| `lru` | `100` | How many events the server keeps |
| `only`, `except` | none | Send only what carries one of these labels, or everything but that |
| `redact` | passwords, secrets, tokens and the like | The keys whose values never leave the app: [below](#redaction) |

</div>

- **Connect your stores before or after**, in any order. A store connected before the session starts is reported as it starts.
- **`isEnabled()`** is `true` while a session is on, and **`disable()`** ends the session it started.
- **It loads the sender and nothing more.** No pod, no satellite, no tracking: your app's state stays where it is.

## Connect a store {#connect}

One call per store, under a label of its own. The label is what the agent asks for, and an event's type is the library and that label: `zustand/Ui`, `xstate/Checkout`. Every adapter reports nothing until a session is on, never throws into your store, and returns the function that ends it (a hook or a component ends as it unmounts).

<div class="table-scroll">

| Library | Connect it with | The agent sees, at each change |
| :-- | :-- | :-- |
| [Redux, Redux Toolkit](#redux) | `reduxReporter()`, the last middleware | The action, what it changed, what threw, state changed in place |
| [Zustand](#zustand) | `zustandReporter()`, around the store's function | The action named in `set()`, and a `persist` hydration |
| [MobX](#mobx) | `reportMobxObservable()` | The action by name with its arguments, and the reactions that wrote |
| [Valtio](#valtio) | `reportValtioProxy()` | What one turn of writes changed |
| [Jotai](#jotai) | `reportJotaiAtoms()`, `reportJotaiFamily()` | The write that made the change, atom by atom |
| [Recoil](#recoil) | `<ReportRecoilState />` | Each atom by its key, and selectors by their value |
| [Legend-State](#legend-state) | `reportLegendObservable()` | What changed, whether it came from `sync` or `persist`, and the sync state |
| [XState, XState Store](#xstate) | `xstateInspector()`, `reportXStateStore()` | Each event, who sent it, and the events the state handles now |
| [TanStack Query](#tanstack-query) | `reportQueryClient()` | Every query and mutation, with the cache's action |
| [React's own hooks](#react) | `useState`, `useReducer` and more, from `rocket-state/adapters/react` | What changed, the actions, and the component that made the call |
| [Any other store](#reportstore) | `reportStore()` | What changed, and its cause where you say |

</div>

The [reference](/reference/adapters#every-adapter) holds every option and every case, and for each library what the agent is shown and what it is not. Whichever version of a library your app is on, its adapter has been run against it: [Every release of every library, tested](/why/adapter-compatibility).

### Redux and Redux Toolkit {#redux}

```ts
import { configureStore } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartReducer } from './cart';

export const store = configureStore({
  reducer: { cart: cartReducer },
  // Last in the chain, after RTK Query's: it reports what reaches the reducers
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

Every action, in the order the reducers ran it, with what it changed. A reducer that throws is an event with `error` and the action that failed, and the error reaches your code as before. A reducer that changed the state in place, so that Redux's subscribers saw no change, is marked:

```json
{
  "id": 55101763446030,
  "msSinceSessionStart": 2611,
  "type": "redux/Orders",
  "action": { "type": "cart/pushedInPlace", "item": { "id": 1 } },
  "changedInPlace": true,
  "changes": [{ "path": "Orders.cart.items[0]", "after": { "id": 1 } }]
}
```

`actionsDenylist`, `stateSanitizer` and the other options of Redux DevTools quiet RTK Query or anything noisy, and `selectors` reports derived values beside the state. A store made by a library, which you cannot add a middleware to, is connected with `reportReduxStore(store, { identify })`: it reports what changed, without the action. [Reference](/reference/adapters#redux).

### Zustand {#zustand}

```ts
import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

export const useCart = create<Cart>()(
  devtools(
    persist(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        add: (item) =>
          set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      })),
      { name: 'cart' },
    ),
  ),
);
```

Every change with its action, the name given to `set()` as `devtools` takes it: `{ "type": "cart/add" }`. A change made by the `persist` middleware's hydration has the origin `persist`, and a store set back to its initial state has `reset`. Put the reporter inside every other middleware. For a store created where you cannot add a middleware, `reportZustandStore(useCart, { identify: 'Cart' })` reports what changed, without the action. [Reference](/reference/adapters#zustandreporter).

### MobX {#mobx}

```ts
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: string[] = [];
  label = '';

  constructor() {
    makeAutoObservable(this);
  }

  get count() {
    return this.items.length;
  }

  addItem(name: string) {
    this.items.push(name);
  }
}

export const cartStore = new CartStore();

reportMobxObservable(cartStore, { identify: 'Cart', computeds: ['count'] });
```

One event per outermost action, named as MobX names it, with its arguments, and the reactions that wrote as it ended (`via`):

```json
{
  "id": 55101763446017,
  "msSinceSessionStart": 214,
  "type": "mobx/Cart",
  "action": { "type": "addItem", "args": ["tea"], "via": ["updateLabel"] },
  "changes": [
    { "path": "Cart.items[0]", "after": "tea" },
    { "path": "Cart.label", "before": "", "after": "1 items" },
    { "path": "Cart.count", "before": 0, "after": 1 }
  ]
}
```

A step of a `flow` is named by the flow, with its run and step. A reaction that throws, which MobX only prints, is an event of its own: `error/mobx reaction`. A root store (`{ cart, user }`) is reported whole. The names come from MobX's `spy`, which development builds of MobX have. [Reference](/reference/adapters#mobx).

### Valtio {#valtio}

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const basket = proxy({ items: [] as string[], open: false });

reportValtioProxy(basket, { identify: 'Basket' });
```

The writes of one turn are one event, as Valtio tells a component, so `items.push()` and a flag set beside it read as one change:

```json
{
  "id": 55101763446019,
  "msSinceSessionStart": 588,
  "type": "valtio/Basket",
  "changes": [
    { "path": "Basket.items[0]", "after": "rope" },
    { "path": "Basket.open", "before": false, "after": true }
  ]
}
```

A promise in the state is shown pending, then as the value it settled to. `select` reports a part of the state, or leaves out a `ref()` of a DOM node. [Reference](/reference/adapters#valtio).

### Jotai {#jotai}

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);
export const addToCartAtom = atom(null, (get, set, item: string) =>
  set(cartAtom, [...get(cartAtom), item]),
);

reportJotaiAtoms(getDefaultStore(), { Cart: cartAtom }, {
  actions: { AddToCart: addToCartAtom },
});
```

Each atom under its own label, and the write that changed it, from `useSetAtom`, `useAtom` or `store.set`:

```json
{
  "id": 55101763446069,
  "msSinceSessionStart": 212,
  "type": "jotai/Cart",
  "action": { "type": "AddToCart", "args": ["helmet"] },
  "changes": [{ "path": "Cart[0]", "after": "helmet" }]
}
```

An async atom is shown pending, then as its value; atoms held in an atom's value (`splitAtom`) are shown as the values they hold; `reportJotaiFamily(store, todoFamily, { identify: 'Todo' })` reports every member of a family as `Todo:3`. Reporting an atom mounts it, so its `onMount` runs then: connect it where the session is turned on. [Reference](/reference/adapters#jotai).

### Recoil {#recoil}

```tsx
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

declare function App(): React.ReactElement;

export function Root() {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      <App />
    </RecoilRoot>
  );
}
```

Every atom of the root, each under its key, at every transaction. An atom that is loading is shown as a promise, then with its value or its error. With `selectors`, each selector is shown by the value Recoil already has for it: the reporter never runs one, so it starts no request your app did not. Render it once in each root. [Reference](/reference/adapters#recoil).

### Legend-State {#legend-state}

```ts
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ cart: { items: [] as string[] } });

reportLegendObservable(shop$, { identify: 'Shop' });
```

Every change anywhere inside the observable, once per `set()` or `batch()`. In version 3 a change that came from a sync plugin's remote data has the origin `sync`, and one loaded from the device has `persist`. Hand it the sync state (`syncState: syncState(todos$)` in version 3) and the agent also reads `Todos sync`: `isLoaded`, `isGetting`, `isSetting`, the error, and `pendingChanges`, the list of writes still queued for the server, the first place to look when a local-first app is stuck. [Reference](/reference/adapters#legend-state).

### XState and XState Store {#xstate}

```ts
import { createActor, createMachine } from 'xstate';
import { createStore } from '@xstate/store';
import { reportXStateStore, xstateInspector } from 'rocket-state/adapters/xstate';

const checkoutMachine = createMachine({
  id: 'checkout',
  initial: 'browsing',
  states: { browsing: { on: { CHECKOUT: 'paying' } }, paying: {} },
});

export const checkout = createActor(checkoutMachine, {
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();

export const cart = createStore({
  context: { items: [] as string[] },
  on: {
    add: (state, event: { item: string }) => ({ items: [...state.items, event.item] }),
  },
});

reportXStateStore(cart, { identify: 'Cart' });
```

The agent reads the actor as plain data: its state, its context, its children, and `handles`, the events its active states have transitions for. A checkout machine that has invoked a payment, read with `get_state` while the payment runs:

```json
{
  "cursor": "55101763451-55101763446056",
  "path": "Checkout",
  "state": {
    "value": "paying",
    "status": "active",
    "handles": ["CANCEL", "xstate.done.actor.payment"],
    "context": { "total": 40, "receipt": null },
    "children": {
      "payment": { "status": "active", "input": { "total": 40 }, "src": "charge" }
    }
  }
}
```

Every event any actor of the system processed is an event of the label, with the event as its action and the id of the actor that sent it as its origin. An event that changed nothing is reported too, and `handles` says why: its type is listed when a guard refused it, and absent when no state handles it. With `@xstate/react`, hand the inspector to `useMachine(machine, { inspect })`; for an actor that already runs, `reportXStateActor(actor, { identify })`. A store of XState Store reports each event it was sent as the action (`xstateStore/Cart`). [Reference](/reference/adapters#xstate).

### TanStack Query {#tanstack-query}

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
}
```

Every query under a label of its own, `Queries ["todos",1]`, with the word TanStack Query's devtools show for it (`fresh`, `stale`, `fetching`, `paused`, `inactive`). Read with `get_state`:

```json
{
  "cursor": "55101763449-55101763446037",
  "path": "Queries [\"todos\",1]",
  "state": {
    "queryKey": ["todos", 1],
    "state": "stale",
    "status": "success",
    "fetchStatus": "idle",
    "isStale": true,
    "isInvalidated": false,
    "observers": 1,
    "data": { "id": 1, "title": "Fuel", "done": false },
    "dataUpdatedAt": 1796976634159,
    "error": null,
    "errorUpdatedAt": 0,
    "fetchFailureCount": 0,
    "fetchFailureReason": null
  }
}
```

Each change carries the cache's action: `fetch`, `success`, `error`, `failed` (a retry), `invalidate`, `cancelled`, `observers`, and `setQueryData` as the origin of a write of your own. The latest twenty mutations are under `Queries mutations`, with their variables and status. With `trackCalls: true`, `invalidateQueries`, `refetchQueries` and the other calls that change queries are listed under `Queries calls`, each with how many queries it matched: an invalidation that matched nothing is an event the agent can see. `serializeData` trims large data, an infinite query's pages above all. [Reference](/reference/adapters#tanstack-query).

### React's own hooks {#react}

```tsx
import React from 'react';
import { useReducer, useState } from 'rocket-state/adapters/react';

type CartAction = { type: 'added'; item: string };

function cartReducer(items: string[], action: CartAction): string[] {
  return action.type === 'added' ? [...items, action.item] : items;
}

function AddButton({ onAdd }: { onAdd: (item: string) => void }) {
  return <button onClick={() => onAdd('fuel-cell')}>Add</button>;
}

export function Cart() {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart items' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  return (
    <div>
      <AddButton onAdd={(item) => dispatch({ type: 'added', item })} />
      <input value={coupon} onChange={(event) => setCoupon(event.target.value)} />
      <span>{items.length}</span>
    </div>
  );
}
```

The hooks are React's own, with a label as one more, last argument; without it each is React's hook and reports nothing. The value is reported as React commits it. On React 19.1 and later, in development, the origin names the component whose element made the call. Two clicks in one render:

```json
{
  "id": 55101763446050,
  "msSinceSessionStart": 422,
  "type": "useReducer/Cart items",
  "origin": "AddButton",
  "action": {
    "batched": [
      { "type": "added", "item": "fuel-cell" },
      { "type": "added", "item": "fuel-cell" }
    ]
  },
  "changes": [
    { "path": "Cart items[0]", "after": "fuel-cell" },
    { "path": "Cart items[1]", "after": "fuel-cell" }
  ]
}
```

- **`useState`, `useReducer`, `useMemo`**: the value, and for `useReducer` the actions React applied in the render it committed.
- **[`useActionState`](/reference/adapters#useactionstate), [`useOptimistic`](/reference/adapters#useoptimistic)** (React 19): `{ state, isPending }` with the payloads dispatched, and `{ state, isOptimistic }`, which says whether the screen shows an update the server has not confirmed.
- **[`useReport(value, { identify })`](/reference/adapters#usereport)**: any value a component has committed, such as a context's value, `useTransition`'s `isPending` or what another library's hook returned. `<Report value={...} identify="..." />` does the same in a class component.
- **A label per mounted component.** Two mounted under one label are reported as `Row` and `Row#2`, and a label ends as its component unmounts.

[Reference](/reference/adapters#react).

## Any other store: `reportStore()` {#reportstore}

A store of your own, or of a library with no adapter here, is reported by the two functions React's `useSyncExternalStore` takes: `subscribe` and `getSnapshot`.

```ts
import { reportStore } from 'rocket-state/adapters';

type SearchChange = { type: string; by: string };

declare const searchStore: {
  subscribe(listener: (change: SearchChange) => void): () => void;
  getSnapshot(): { query: string };
};

reportStore(searchStore.subscribe, searchStore.getSnapshot, {
  identify: 'Search',
  // Optional: the cause of a change, from what the listener is handed
  describeChange: (change: SearchChange) => ({
    action: { type: change.type },
    origin: change.by,
  }),
});
```

```json
{
  "id": 55101763446028,
  "msSinceSessionStart": 2235,
  "type": "store/Search",
  "origin": "SearchBox",
  "action": { "type": "setQuery" },
  "changes": [{ "path": "Search.query", "before": "", "after": "rope" }]
}
```

- **`subscribe` may return** the function that removes the listener, or an object with `unsubscribe`, `remove` or `destroy`: RxJS, an XState 4 actor, Nanostores and React Native's events all fit.
- **Nothing of the store is called until a session first reads it**, since a listener can start work (a cold observable, a store that mounts).
- **Without `describeChange`** the server still shows what changed, path by path.
- **Recipes for libraries with no adapter here**, each verified: an XState 4 actor, TanStack Query 3, MobX-State-Tree, Nanostores, signals, RxJS, a router: [in the reference](/reference/adapters#no-adapter).

## What threw: `reportErrors()` and `reportRootErrors()` {#reporterrors}

An agent that drives your app in a simulator, or in a browser whose console it does not read, learns that something threw, and what:

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportErrors, rocketStateMcp } from 'rocket-state/adapters';
import { reportRootErrors } from 'rocket-state/adapters/react';

declare function App(): React.ReactElement;

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable();
  reportErrors();
}

const container = document.getElementById('root')!;
createRoot(container, { ...reportRootErrors() }).render(<App />);
```

Each error is an event of its own, with the error as `"<name>: <message>"` and, for React, the components it was thrown in, nearest first:

```json
{
  "id": 55101763446051,
  "msSinceSessionStart": 638,
  "type": "error/react caught",
  "action": {
    "message": "Cannot read properties of undefined (reading 'name')",
    "name": "TypeError",
    "components": ["Profile", "Boundary", "App"]
  },
  "error": "TypeError: Cannot read properties of undefined (reading 'name')"
}
```

<div class="table-scroll">

| Event | Reported by | What it is |
| :-- | :-- | :-- |
| `error/uncaught` | `reportErrors()` | What nothing caught: in a browser, a worker, Deno, React Native and Node |
| `error/unhandled rejection` | `reportErrors()` | A promise rejected with no handler |
| `error/react caught`, `error/react uncaught`, `error/react recoverable` | `reportRootErrors()` | What an error boundary caught, what nothing caught, and what React recovered from (a hydration mismatch). React 19 no longer throws these again |
| `error/mobx reaction` | `reportMobxObservable()` | A reaction that threw, which MobX only prints |
| `redux/<label>` with `error` | `reduxReporter()` | A reducer that threw, with the action |

</div>

- **`status` counts them** (`errorEvents`) and names the latest, and `wait_for_event` with `error: true` waits for the next one.
- **Never the stack, nor the error object**, which may hold a request's headers: its name and its message.
- **React's console output stays as it was.** `reportRootErrors()` calls React's default behavior after it reports, or the handler you hand it: `reportRootErrors({ onCaughtError: logToService })`. [Reference](/reference/adapters#reporterrors).

## Several libraries at once {#several-libraries}

An app that grew up with more than one library connects each store under its own label. They all report to the one session:

```ts
import { atom, getDefaultStore } from 'jotai';
import { create } from 'zustand';
import { createActor, createMachine } from 'xstate';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { xstateInspector } from 'rocket-state/adapters/xstate';
import { zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

export const useUi = create<{ cartOpen: boolean }>()(
  zustandReporter({ identify: 'Ui' })(() => ({ cartOpen: false })),
);

export const themeAtom = atom<'light' | 'dark'>('dark');
reportJotaiAtoms(getDefaultStore(), { Theme: themeAtom });

const checkoutMachine = createMachine({
  id: 'checkout',
  initial: 'browsing',
  states: { browsing: { on: { CHECKOUT: 'paying' } }, paying: {} },
});
export const checkout = createActor(checkoutMachine, {
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
```

`get_state` then returns every store by its label, whichever library holds it:

```json
{
  "cursor": "55101763453-55101763446066",
  "state": {
    "Ui": { "cartOpen": false },
    "Theme": "dark",
    "Checkout": {
      "value": "browsing",
      "status": "active",
      "handles": ["CHECKOUT"],
      "context": {}
    }
  }
}
```

- **Give every store a label of its own.** The server keeps one value per label: of two stores under one label, it shows the one that changed last, and `status` and a warning in development say so.
- **One click, every store it touched.** A click that dispatches to Redux and opens a Zustand drawer lists `redux/Shop` and then `zustand/Ui`, in the order they changed.

## Alongside pods {#alongside-pods}

An app that has pods as well, or is moving to them one screen at a time, turns the session on with the bridge it already uses for pods. The adapters report into that session:

```ts
import { pod } from 'rocket-state';
import { create } from 'zustand';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const useUi = create(() => ({ cartOpen: false }));
export const user$ = pod({ name: 'Ada' }, { identify: 'User' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
  reportZustandStore(useUi, { identify: 'Ui' });
}
```

- **One session per program.** The bridge starts it; leave `rocketStateMcp` out. Called while a session is on, `rocketStateMcp.enable()` joins that session and changes nothing.
- **The agent sees `pod/User` and `zustand/Ui` side by side**, with the same tools.
- **The stores go to the MCP server.** The Redux DevTools extension shows your pods, as before.

## `broadcast()` {#broadcast}

Some actions change no state: a checkout that hands over to a payment page, a search sent to the server. Have the app say so, and the agent finds it among the events:

```ts
import { broadcast } from 'rocket-state/adapters';

export function startCheckout(total: number) {
  broadcast('checkout started', { total }, 'CheckoutButton');
}
```

```json
{
  "id": 55101763446067,
  "msSinceSessionStart": 318,
  "type": "broadcast/checkout started",
  "origin": "CheckoutButton",
  "action": { "total": 40 }
}
```

- **The third argument names where it came from.** It is a plain name here; an app with pods uses the [`broadcast()` of `rocket-state/devtools`](/learn/practice/devtools#broadcast), which takes an `origin()` and also reaches Redux DevTools. Either one reaches the session that is on.
- **It does nothing until a session is on**, keeps nothing for later, and never throws into the code that calls it.
- **Call it anywhere**: an event handler, an effect, a Redux middleware, a MobX action.

## What is never sent {#redaction}

The value under a key that names a secret stays in the app. It is written `{ "__type": "Redacted" }` as the value is written down, so it reaches the server in no state, action or payload. A store that holds a password and a token, read with `get_state`:

```json
{
  "cursor": "55101763449-55101763446047",
  "path": "Account",
  "state": {
    "user": "ada",
    "password": { "__type": "Redacted" },
    "accessToken": { "__type": "Redacted" },
    "maxTokens": 4
  }
}
```

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

rocketStateMcp.enable({ redact: [...defaultRedactedKeys, 'iban'] });
```

- **The default list**, [`defaultRedactedKeys`](/reference/adapters#defaultredactedkeys), covers passwords, secrets, credentials, `authorization`, API and private keys, JWTs, keys that end in `token` and cookies. A key is matched by its name, in any case: `maxTokens` stays as it is.
- **Errors are sent as their name and message**, never the stack or the error object. TanStack Query's errors too.
- **It works by the name of a key.** A secret under another name, or inside a string such as a URL, is sent as it is: leave such a store out with `except`, or a mutation with `shouldReportMutation`. [The full rules](/reference/mcp#redact).

## Where it lives in an app {#where-it-lives}

<div class="table-scroll">

| The store is made | Connect it |
| :-- | :-- |
| Once, in a module (most Redux, Zustand, MobX, Valtio and XState Store stores, a `QueryClient` made at module level) | Beside it, at module level, behind the development check |
| In a component or a provider (`useState(() => new QueryClient())`, a Jotai `<Provider>`, `useActorRef()`) | From an effect in a component under it: the effect's cleanup ends the report |
| Per request, on a server (`makeStore()`, a `QueryClient` on the server's branch of Next.js) | Not there: report the browser's store. Each request's store would take the label and stay subscribed |
| In a test | Nothing to do: with no session on, nothing of the store is read |

</div>

```tsx
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export function ReportQueries() {
  const client = useQueryClient();
  useEffect(() => reportQueryClient(client, { identify: 'Queries' }), [client]);
  return null;
}
```

- **Never in a `useState` initializer.** React's StrictMode makes the store twice and keeps one: report from an effect, as above.
- **A store made again** (hot reload, StrictMode) takes its label, and the server shows the one that changed last. A warning in development says so, once per label.
- **Ending a report ends its label.** The server lists an event with `"ended": true`, `get_state` no longer shows it, and `status` marks it. A new report under the label brings it back.

## Out of your production build {#production}

Put the switch and the stores you connect behind a check your bundler settles at build time:

```ts
import { create } from 'zustand';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

export const useUi = create(() => ({ cartOpen: false }));

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportZustandStore(useUi, { identify: 'Ui' });
}
```

A production build of that file carries nothing of the package: not the switch, not the adapter, not the sender. An app that calls `broadcast()` everywhere keeps that one function, which does nothing there. The project's own build check bundles an app this way and fails if anything is left.

Where a store is connected inside its own setup, put the check there:

```ts
import { configureStore } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartReducer } from './cart';

export const store = configureStore({
  reducer: { cart: cartReducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware(),
});
```

- **Recoil:** `{process.env.NODE_ENV !== 'production' && <ReportRecoilState />}` inside the `<RecoilRoot>`.
- **React hooks:** pass the label behind the check, `useState('', process.env.NODE_ENV !== 'production' ? { identify: 'Coupon' } : undefined)`. Without it each hook is React's own.
- **Vite and React Native** write the check as they do for the bridge: [the table on Debug with Redux DevTools](/learn/practice/devtools#production).

## What the agent sees {#what-the-agent-sees}

The same server and the same tools as for pods, and the same loop, two calls per action:

1. `status`, and keep its `cursor`: it marks now.
2. Act in the app: a click in the browser, a tap in the simulator.
3. `wait_for_event` with that cursor and `detail: "changes"` (and `settleMs` when the action starts a request). It returns the events, each change with its value before and after.
4. `get_event` with an `id`, only for more of one event: its whole action, and with `include: "value"` the whole value after it.

`status` says whether an app is connected and lists every label with its source:

```json
{
  "running": true,
  "url": "http://127.0.0.1:7843",
  "appsReportTo": "http://127.0.0.1:7843/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T08:11:43.590Z",
  "lastReportReceived": "2026-12-11T08:11:43.607Z",
  "cursor": "55101763452-55101763446060",
  "eventsHeld": 2,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    { "label": "Shop", "source": "redux", "events": 1, "msSinceLastChange": 291 },
    { "label": "Ui", "source": "zustand", "events": 1, "msSinceLastChange": 291 }
  ],
  "labelledPods": ["Shop", "Ui"]
}
```

One click that added to a Redux cart and opened a Zustand drawer, and `wait_for_event` with that cursor:

```json
{
  "events": [
    {
      "id": 55101763446061,
      "msSinceSessionStart": 314,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "fuel-cell" },
      "changes": [
        { "path": "Shop.cart.items[0]", "after": "fuel-cell" },
        { "path": "Shop.cart.total", "before": 0, "after": 40 }
      ]
    },
    {
      "id": 55101763446062,
      "msSinceSessionStart": 315,
      "type": "zustand/Ui",
      "action": { "type": "drawer/opened" },
      "changes": [{ "path": "Ui.cartOpen", "before": false, "after": true }]
    }
  ],
  "cursor": "55101763452-55101763446062",
  "timedOut": false
}
```

<div class="table-scroll">

| Event type | Comes from | `action` |
| :-- | :-- | :-- |
| `redux/<label>` | `reduxReporter()`, `reportReduxStore()` | The Redux action, from the middleware |
| `zustand/<label>` | `zustandReporter()`, `reportZustandStore()` | The name given to `set()`, through the middleware |
| `mobx/<label>` | `reportMobxObservable()` | `{ type, args?, via? }`, the outermost MobX action |
| `valtio/<label>` | `reportValtioProxy()` | none |
| `jotai/<label>` | `reportJotaiAtoms()`, `reportJotaiFamily()` | `{ type, args? }`, the atom written |
| `recoil/<label>` | `<ReportRecoilState />` | none |
| `legend/<label>` | `reportLegendObservable()` | none; `origin` is `sync` or `persist` where Legend-State 3 says so |
| `xstate/<label>` | `xstateInspector()`, `reportXStateActor()` | The event; `origin` is the actor that sent it |
| `xstateStore/<label>` | `reportXStateStore()` | The event the store was sent |
| `tanstackQuery/<label>` | `reportQueryClient()` | The cache's action: `fetch`, `success`, `invalidate`, ... |
| `useState/<label>`, `useMemo/<label>`, `useReport/<label>` | The hooks of `rocket-state/adapters/react` | none |
| `useReducer/<label>` | `useReducer` of `rocket-state/adapters/react` | The action; `{ batched: [...] }` for several in one render |
| `useActionState/<label>` | `useActionState` | The payload dispatched |
| `useOptimistic/<label>` | `useOptimistic` | What the setter was given, with a reducer |
| `store/<label>` | `reportStore()` | What `describeChange` returns |
| `error/<kind>` | `reportErrors()`, `reportRootErrors()`, the MobX adapter | `{ message, name, ... }`, and `error` |

</div>

- **A store is shown as it is connected.** Its first event is what it holds then, and it changes the whole label. A pod, by comparison, appears at its first write.
- **`status` lists your stores** under `labels`, with their source, and says when a label ended or is reported by two stores.
- **`only` and `except`** take the labels you gave your stores, as they take a pod's, and the `source` filter takes the library: `source: "tanstackQuery"`.
- **The server works out what changed.** An adapter sends what the store holds; the paths, and the values before and after, are the server's. A report that changed nothing is counted, not stored.

## Good to know {#good-to-know}

- **What a store holds is written down the moment it is reported**, so each event shows the store as it was at that change, also in a library that changes its objects in place.
- **Values JSON has no form for** arrive tagged, as a pod's do: a `Map` as `{ "__type": "Map", "value": [...] }`, a `Date`, a function, a promise. See [Good to know](/learn/practice/mcp#good-to-know) on the MCP page.
- **An action where the library names one.** Redux, Zustand through its middleware, MobX, Jotai, XState, XState Store, TanStack Query and React's reducer hooks say what caused a change. Valtio, Recoil, Legend-State and `useState` name no cause, and the server shows what changed.
- **A store that cannot be read at some moment** is not reported at that moment, and nothing is thrown into your library or your app.
- **One server shows one app.** To watch a browser and a server behind it, run [two servers on two ports](/learn/practice/mcp#server).

<p class="next">Next <a href="/learn/practice/devtools">Debug with Redux DevTools</a></p>
