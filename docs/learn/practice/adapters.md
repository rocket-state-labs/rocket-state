---
title: Keep your state library, get the MCP server
description: Report a Redux, Zustand, MobX, Valtio, Jotai, Recoil or Legend-State store, or React's own hooks, to the MCP server, so a coding agent reads that state and every change of it.
---

# Keep your state library, get the MCP server

<p class="lede">Your state lives in Redux, Zustand, MobX or React's own hooks, and it can stay there. Give each store a label and the coding agent driving your app reads what it holds and every change of it, through the same server and the same tools as Rocket State's own pods. Your app loads none of Rocket State's engine.</p>

<div class="rs-visual vp-raw rs-bay">
<AdapterScene />
</div>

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

**4. Ask.** Run the app, and ask: "Add a fuel cell to the cart and tell me what that changed." The agent clicks, asks the server what happened since its last look, and reads:

```json
{
  "events": [
    {
      "id": 3374379449002,
      "msSinceSessionStart": 17,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "fuel-cell" },
      "changed": ["Shop.cart.items[0]", "Shop.cart.total"]
    }
  ],
  "cursor": "3374379450-3374379449002"
}
```

- **The click reached the store.** `redux/Shop` is your Redux store, under the label you gave it.
- **Which action did it.** `cart/added`, with its payload, exactly as it reached the reducers.
- **What it changed.** Two paths, worked out by the server. If the screen still shows an empty cart, the store is right and the fault is in the component that reads it.

Other clients (Cursor, Codex, any MCP client) connect as they do for pods: [Let a coding agent see your state](/learn/practice/mcp#the-server).

## Turn the session on {#rocketstatemcp}

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

rocketStateMcp.enable({ name: 'Orbit Supply', port: 7717, except: ['Theme'] });
```

`rocketStateMcp` starts the session your stores report to. It takes the options of [`enable({ mcp })`](/learn/practice/mcp#mcp-option), and `name`, what the server shows for the app (`"Rocket State"` by default).

| Option | Default | What it does |
| :-- | :-- | :-- |
| `name` | `'Rocket State'` | The name `status` shows for the app |
| `port` | `7717` | The port `npx rocket-state mcp` listens on |
| `host` | `'127.0.0.1'` | The machine that server runs on, as the app reaches it |
| `lru` | `100` | How many events the server keeps |
| `only`, `except` | none | Send only what carries one of these labels, or everything but that |

- **Connect your stores before or after**, in any order. A store connected before the session starts is reported as it starts.
- **`isEnabled()`** is `true` while a session is on, and **`disable()`** ends the session it started.
- **It loads the sender and nothing more.** No pod, no satellite, no tracking: your app's state stays where it is.

## Connect a store {#connect}

One call per store, under a label of its own. The label is what the agent asks for, and the event type is the library's name and that label: `zustand/Ui`, `mobx/Session`.

::: code-group

```ts [Redux]
import { configureStore } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartReducer } from './cart';

export const store = configureStore({
  reducer: { cart: cartReducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

```ts [Zustand]
import { create } from 'zustand';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

export const useUi = create(() => ({ cartOpen: false }));

reportZustandStore(useUi, { identify: 'Ui' });
```

```ts [MobX]
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class SessionStore {
  user = 'ada';

  constructor() {
    makeAutoObservable(this);
  }

  signOut() {
    this.user = '';
  }
}

export const session = new SessionStore();

reportMobxObservable(session, { identify: 'Session' });
```

```ts [Valtio]
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[] });

reportValtioProxy(cart, { identify: 'Cart' });
```

```ts [Jotai]
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const themeAtom = atom<'light' | 'dark'>('dark');
export const filterAtom = atom('');

reportJotaiAtoms(getDefaultStore(), { Theme: themeAtom, Filter: filterAtom });
```

```tsx [Recoil]
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
import { App } from './App';

export function Root() {
  return (
    <RecoilRoot>
      <ReportRecoilState />
      <App />
    </RecoilRoot>
  );
}
```

```ts [Legend-State]
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ cart: { items: [] as string[] } });

reportLegendObservable(shop$, { identify: 'Shop' });
```

```tsx [React hooks]
import React from 'react';
import { useState } from 'rocket-state/adapters/react';

export function CouponField() {
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  return <input value={coupon} onChange={(event) => setCoupon(event.target.value)} />;
}
```

:::

| Library | Each change carries | Know this |
| :-- | :-- | :-- |
| [Redux, Redux Toolkit](/reference/adapters#reduxreporter) | The action | Put `reduxReporter()` last in the middleware chain, after the thunk middleware: it then reports what reaches the reducers |
| [Zustand](/reference/adapters#zustand) | What changed | A function the store holds (an action) is written as its name |
| [MobX](/reference/adapters#mobx) | The outermost action's name and arguments: `{ type: 'signOut' }` | The names come from MobX's `spy`, which a development build of MobX has |
| [Valtio](/reference/adapters#valtio) | What changed | The writes of one turn are one event, as Valtio tells a component |
| [Jotai](/reference/adapters#jotai) | What changed, atom by atom | Reporting an atom mounts it: its `onMount` runs at once. Connect it where the session is on, in development |
| [Recoil](/reference/adapters#recoil) | What changed, atom by atom | Render `<ReportRecoilState />` inside the `<RecoilRoot>`, once per root. Each atom is reported under its key |
| [Legend-State](/reference/adapters#legend-state) | What changed; in version 3 the origin `sync` or `persist` | It listens as any listener does, so a lazy observable is activated as it is connected |
| [React](/reference/adapters#react) | What changed; for `useReducer`, the action | The label is one more, last argument. Give it on every render of a component or on none |

Each `report...()` call returns the function that ends it, `reduxReporter()` has `stopReporting()`, and the React hooks and `<ReportRecoilState />` end as they unmount. Each one does nothing until a session is on, and never throws into your store.

Whichever version of a library your app is on, its adapter has been run against it: every release of each library, from the oldest the adapter supports, is installed on its own and run against the adapter's tests, and a new release is run the day it is published. See [Every release of every library, tested](/why/adapter-compatibility).

## Several libraries at once {#several-libraries}

An app that grew up with more than one library connects each store under its own label. They all report to the one session:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { getDefaultStore } from 'jotai';
import { themeAtom } from './theme';
import { useUi } from './ui';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportZustandStore(useUi, { identify: 'Ui' });
  reportJotaiAtoms(getDefaultStore(), { Theme: themeAtom });
}
```

`get_state` then returns every store by its label, whichever library holds it:

```json
{
  "cursor": "3374379450-3374379449003",
  "state": {
    "Shop": { "cart": { "items": [], "total": 0 } },
    "Ui": { "cartOpen": false },
    "Theme": "dark"
  }
}
```

- **Give every store a label of its own.** The label is where the server keeps the store's value: two stores under one label write over each other.
- **One click, every store it touched.** A click that dispatches to Redux and opens a Zustand drawer lists `redux/Shop` and then `zustand/Ui`, in the order they changed.

## Alongside pods {#alongside-pods}

An app that has pods as well, or is moving to them one screen at a time, turns the session on with the bridge it already uses for pods. The adapters report into that session:

```ts
import { pod } from 'rocket-state';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { useUi } from './ui';

export const user$ = pod({ name: 'Ada' }, { identify: 'User' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
  reportZustandStore(useUi, { identify: 'Ui' });
}
```

- **One session per program.** The bridge starts it; leave `rocketStateMcp` out. Called while a session is on, `rocketStateMcp.enable()` joins that session and changes nothing.
- **Enable the bridge first, then connect your stores.** Each store is then shown as it is connected. The agent sees `pod/User` and `zustand/Ui` side by side, with the same tools.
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
  "id": 3374379449005,
  "msSinceSessionStart": 17,
  "type": "broadcast/checkout started",
  "origin": "CheckoutButton",
  "action": { "total": 40 }
}
```

- **The third argument names where it came from.** It is a plain name here; an app with pods uses the [`broadcast()` of `rocket-state/devtools`](/learn/practice/devtools#broadcast), which takes an `origin()` and also reaches Redux DevTools. Either one reaches the session that is on.
- **It does nothing until a session is on**, keeps nothing for later, and never throws into the code that calls it.
- **Call it anywhere**: an event handler, an effect, a Redux middleware, a MobX action.

## Out of your production build {#production}

Put the switch and the stores you connect behind a check your bundler settles at build time:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { useUi } from './ui';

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

The same tools that read pods. `list_events` after one click that changed two stores of two libraries:

```json
{
  "events": [
    {
      "id": 3374379449003,
      "msSinceSessionStart": 17,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "fuel-cell" },
      "changed": ["Shop.cart.items[0]", "Shop.cart.total"]
    },
    {
      "id": 3374379449004,
      "msSinceSessionStart": 17,
      "type": "zustand/Ui",
      "changed": ["Ui.cartOpen"]
    }
  ],
  "cursor": "3374379450-3374379449004"
}
```

And `get_event` with the first `id`, every path with its value before and after:

```json
{
  "id": 3374379449003,
  "msSinceSessionStart": 17,
  "type": "redux/Shop",
  "action": { "type": "cart/added", "payload": "fuel-cell" },
  "changes": [
    { "path": "Shop.cart.items[0]", "after": "fuel-cell" },
    { "path": "Shop.cart.total", "before": 0, "after": 40 }
  ],
  "value": { "cart": { "items": ["fuel-cell"], "total": 40 } }
}
```

| Event type | Comes from | `action` |
| :-- | :-- | :-- |
| `redux/<label>` | `reduxReporter()`, `reportReduxStore()` | The Redux action, from the middleware |
| `zustand/<label>` | `reportZustandStore()` | none |
| `mobx/<label>` | `reportMobxObservable()` | `{ type, args? }`, the outermost MobX action |
| `valtio/<label>` | `reportValtioProxy()` | none |
| `jotai/<label>` | `reportJotaiAtoms()` | none |
| `recoil/<label>` | `<ReportRecoilState />` | none |
| `legend/<label>` | `reportLegendObservable()` | none; `origin` is `sync` or `persist` where Legend-State 3 says so |
| `useState/<label>`, `useMemo/<label>` | The hooks of `rocket-state/adapters/react` | none |
| `useReducer/<label>` | `useReducer` of `rocket-state/adapters/react` | The action; `{ batched: [...] }` for several in one render |

- **A store is shown as it is connected.** Its first event is what it holds then, and `changed` names the whole label (`"changed": ["Shop"]`). A pod, by comparison, appears at its first write.
- **`status` lists your stores** among `labelledPods`, by their labels.
- **`only` and `except`** take the labels you gave your stores, as they take a pod's.
- **The server works out what changed.** An adapter sends what the store holds; the paths, and the values before and after, are the server's.

## Good to know

- **What a store holds is written down the moment it is reported**, so each event shows the store as it was at that change, also in a library that changes its objects in place.
- **Values JSON has no form for** arrive tagged, as a pod's do: a `Map` as `{ "__type": "Map", "value": [...] }`, a `Date`, a function, an `Error`. See [Good to know](/learn/practice/mcp#good-to-know) on the MCP page.
- **A store that cannot be read at some moment** is not reported at that moment, and nothing is thrown into your library or your app.
- **Ending a connection** stops its reports. What the server holds of that store stays as it was.
- **One server shows one app.** To watch a browser and a server behind it, run [two servers on two ports](/learn/practice/mcp#server).

<p class="next">Next <a href="/learn/practice/devtools">Debug with Redux DevTools</a></p>
