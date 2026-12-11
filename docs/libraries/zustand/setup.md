---
title: Connect your Zustand store
description: Add zustandReporter() to a Zustand store, hook or vanilla, turn the session on with rocketStateMcp, connect your coding agent, and try it on a live store with persist in the page.
---

# Connect your store

<p class="lede">One middleware around the function that makes your state, and one line in your app's entry, all in development only. Below, the real Zustand runs in this page with the real reporter, <code>devtools</code> and <code>persist</code>: press its buttons and read what your agent would.</p>

<ZustandLiveStage />

The store on the stage, as the stage runs it. Its storage answers a moment after it is asked, as React Native's `AsyncStorage` does, and it starts with a cart saved on an earlier visit:

```ts
import { createStore } from 'zustand/vanilla';
import { createJSONStorage, devtools, persist, type StateStorage } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

// Storage that answers later, as AsyncStorage does
declare const slowStorage: StateStorage;

interface Shop {
  items: string[];
  coupon: string | null;
  user: string | null;
  accessToken: string | null;
  add: (item: string) => void;
  applyCoupon: (code: string) => void;
  signIn: (user: string, accessToken: string) => void;
  signOut: () => void;
}

export const shop = createStore<Shop>()(
  devtools(
    persist(
      zustandReporter({ identify: 'Shop' })((set, _get, store) => ({
        items: [],
        coupon: null,
        user: null,
        accessToken: null,
        add: (item) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
        // No name given: the change is reported with no action
        applyCoupon: (code) => set({ coupon: code }),
        signIn: (user, accessToken) => set({ user, accessToken }, false, 'session/signedIn'),
        // Back to the very state the store was made with: the origin `reset`
        signOut: () => set(store.getInitialState(), true, 'session/signedOut'),
      })),
      {
        name: 'shop',
        storage: createJSONStorage(() => slowStorage),
        partialize: (shop) => ({ items: shop.items, coupon: shop.coupon }),
      },
    ),
  ),
);
```

What to look for on the stage:

- **The first request carries the whole state**, before storage has answered: the store is shown as soon as it is made, with an empty cart.
- **A moment later, `origin: persist`.** Storage answered, and the hydration put the saved antenna in the cart. Press *Start again*: the store is made again, and hydrates from what it saved last.
- **Every write is an event, with the name its `set` was given**: `cart/add`, `session/signedIn`. *Apply ORBIT10* gives none, and its event has no action: nothing is guessed.
- **Sign in sends a token**, and the session never gets it: `accessToken` is written `{ "__type": "Redacted" }` before it leaves the app. Pick the event and open *What the app sent*.
- **Sign out puts back the state the store was made with**: its event has the action `session/signedOut` and the origin `reset`.
- **Reopen and add** makes the store again, as a reload does, and adds a fuel cell before storage answers. The hydration then writes the saved cart over it: the bug of the [first page](/libraries/zustand/#watch), live.

## The reporter {#zustandreporter}

`zustandReporter()` is a Zustand middleware. Give it a label, and put it **around the function that makes your state, inside every other middleware**: there it sees each write with its name, and it is listening before `persist` hydrates the store. [Why each place matters](/libraries/zustand/middlewares).

### A hook store {#create}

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
        add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      })),
      { name: 'cart' },
    ),
  ),
);
```

The third argument of `set`, `'cart/add'`, is the write's name, as `devtools` takes it: the agent reads it as the action `{ type: "cart/add" }`. Zustand's types take that argument where `devtools` is in the chain. Without the browser extension, `devtools` hands every write straight on; with it, the extension shows the same names.

### A vanilla store {#createstore}

`createStore` of `zustand/vanilla`, for a store outside React or one you hand to a context, takes the reporter the same way:

```ts
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Counter {
  count: number;
  increase: () => void;
}

export const counter = createStore<Counter>()(
  devtools(
    zustandReporter({ identify: 'Counter' })((set) => ({
      count: 0,
      increase: () => set((state) => ({ count: state.count + 1 }), false, 'count/increased'),
    })),
  ),
);
```

The reporter types itself from where you put it: every middleware outside it and inside it keeps its own types, and the store's type is the one it would have without it. No cast.

## Turn the session on {#session}

The session is what your stores report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the store**, in any order. A store made before the session starts is told to it as it starts.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [Turn a session on](/agent/session#mcp-option).
- **Until it is on, the reporter sends nothing** and reads nothing of your store.

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The store reports into that session, beside the pods:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: { port: 7717 } });
}
```

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [Writes, names and state](/libraries/zustand/what-the-agent-reads).

## A store you cannot change where it is made {#reportzustandstore}

A store a library made for you, or one you would rather not touch, can be handed over as it is. `reportZustandStore()` takes a hook store or a vanilla store, and returns the function that ends the report:

```ts
import { create } from 'zustand';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

export const useUi = create(() => ({ cartOpen: false }));

if (process.env.NODE_ENV !== 'production') {
  reportZustandStore(useUi, { identify: 'Ui' });
}
```

It reports every change of the state, **without an action**: a store tells its listeners that it changed, never who changed it. It still says which change a hydration of `persist` made, and which went back to the state the store was made with. Prefer the middleware wherever your code makes the store, and give a store one of the two, not both, or every change is reported twice. What else differs: [the reference](/libraries/zustand/reference#reportzustandstore).

## Where the store is made {#where}

| The store is made | What to do |
| :-- | :-- |
| Once, in a module | The reporter inside the other middlewares, as above |
| In a component or a context, `useState(() => createStore(...))` | The same. Under React's StrictMode the store is made twice and the label shows the one that changes: [Stores, labels and reloads](/libraries/zustand/stores#made-again) |
| For each request, on a server (Next.js) | The same, and turn the session on in the browser only: below |
| In a test | Nothing: with no session on, nothing of the store is read |

**Next.js.** The guide Zustand gives for the App Router makes a store per request in a context. On the server, that runs for every request; in the browser, once. Turn the session on in the browser: the server's stores then report nothing, and each goes with its request.

```tsx
'use client';
import React, { createContext, useContext, useState } from 'react';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

function createCartStore() {
  return createStore<Cart>()(
    devtools(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      })),
    ),
  );
}

const CartContext = createContext<StoreApi<Cart> | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(createCartStore);
  return <CartContext.Provider value={store}>{children}</CartContext.Provider>;
}

export function useCartItemCount() {
  const store = useContext(CartContext);
  if (store === null) {
    throw new Error('useCartItemCount is used outside <CartProvider>');
  }
  return useStore(store, (cart) => cart.items.length);
}
```

## Out of your production build {#production}

Put the reporter behind the same check as the session. A production build then carries nothing of Rocket State: not the reporter, not the session, not the sender. The project's own build check bundles an app this way and fails if anything is left.

```ts
import { create, type StateCreator } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

const cartState: StateCreator<Cart, [['zustand/devtools', never]]> = (set) => ({
  items: [],
  add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
});

export const useCart = create<Cart>()(
  devtools(
    process.env.NODE_ENV !== 'production'
      ? zustandReporter({ identify: 'Cart' })(cartState)
      : cartState,
  ),
);
```

Vite and React Native write the check as they do for the DevTools bridge: [the table](/agent/production#production). What the reporter costs while it is there: [What never leaves, and what it costs](/libraries/zustand/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/zustand/what-the-agent-reads">Writes, names and state</a></p>
