---
title: Connect your Redux store
description: Add reduxReporter() to a Redux Toolkit or a plain Redux store, turn the session on with rocketStateMcp, connect your coding agent, and try it on a live store in the page.
---

# Connect your store

<p class="lede">Two lines in your store's setup and one in your app's entry, all in development only. Below, the real Redux Toolkit runs in this page with the real reporter: press its buttons and read what your agent would.</p>

<ReduxLiveStage />

The store on the stage, as the stage runs it (the buttons dispatch its actions, and `createAsyncThunk` applies the coupon):

```ts
import { configureStore, createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

interface Product {
  id: string;
  price?: { amount: number };
}

export const applyCoupon = createAsyncThunk('coupon/apply', async (code: string) => {
  await new Promise((resolve) => setTimeout(resolve, 900));
  return { code, percentOff: 10 };
});

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[], total: 0, coupon: null as string | null, percentOff: 0 },
  reducers: {
    added(state, action: PayloadAction<Product>) {
      state.items.push(action.payload.id);
      // The mystery crate has no price: this line throws for it
      state.total += (action.payload.price as { amount: number }).amount;
    },
    viewed() {},
  },
  extraReducers: (builder) => {
    builder
      .addCase(applyCoupon.pending, (state, action) => {
        state.coupon = `${action.meta.arg} (checking)`;
      })
      .addCase(applyCoupon.fulfilled, (state, action) => {
        state.coupon = action.payload.code;
        state.percentOff = action.payload.percentOff;
      });
  },
});

const session = createSlice({
  name: 'session',
  initialState: { user: null as string | null, accessToken: null as string | null },
  reducers: {
    signedIn(state, action: PayloadAction<{ user: string; accessToken: string }>) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
    },
  },
});

type ShopState = {
  cart: ReturnType<typeof cart.reducer>;
  session: ReturnType<typeof session.reducer>;
};

export const store = configureStore({
  reducer: { cart: cart.reducer, session: session.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      reduxReporter({
        identify: 'Shop',
        selectors: {
          itemCount: (state: ShopState) => state.cart.items.length,
          amountDue: (state: ShopState) =>
            Math.round(state.cart.total * (1 - state.cart.percentOff / 100)),
        },
      }),
    ),
});
```

What to look for on the stage:

- **The first request carries the whole state.** The store is shown as soon as it is connected: its first event changes the whole label.
- **Every action is an event**, with what it changed. `Look at the cart` changes nothing, and is still listed: that it changed nothing is often the answer.
- **The coupon is two events**, `coupon/apply/pending` and, a moment later, `coupon/apply/fulfilled`, each with `meta.arg`, the code you applied.
- **Sign in sends a token**, and the session never gets it: the token is written `{ "__type": "Redacted" }` before it leaves the app. Pick the event and open *What the app sent*.
- **The mystery crate throws** inside its reducer. The app gets the very error, and the agent gets an event with `error` and the action that failed.
- **`Shop selectors`** is the second label `selectors` makes: the item count and the amount due, reported when one of them changes.

## The reporter {#reduxreporter}

`reduxReporter()` is a Redux middleware. Give it a label, and put it **last**, after the thunk middleware and every other one, so that what reaches it is what reaches the reducers.

### Redux Toolkit {#configurestore}

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const settings = createSlice({
  name: 'settings',
  initialState: { theme: 'dark' },
  reducers: {},
});

export const store = configureStore({
  reducer: { settings: settings.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

With RTK Query, the reporter goes after the API's middleware too: `getDefaultMiddleware().concat(api.middleware, reduxReporter({ identify: 'Shop' }))`. [Why](/libraries/redux/async#rtk-query). Toolkit 1.0.3 to 1.3 take the list itself, `middleware: [...getDefaultMiddleware(), reporter]`; the function came in 1.4.0.

### Plain Redux {#createstore}

```ts
import {
  applyMiddleware,
  combineReducers,
  legacy_createStore as createStore,
  type UnknownAction,
} from 'redux';
import { reduxReporter } from 'rocket-state/adapters/redux';

function cart(state: { items: string[] } = { items: [] }, action: UnknownAction) {
  return action.type === 'cart/added'
    ? { items: [...state.items, action.payload as string] }
    : state;
}

// After the thunk middleware and any other: applyMiddleware(thunk, logger, reporter)
export const store = createStore(
  combineReducers({ cart }),
  applyMiddleware(reduxReporter({ identify: 'Shop' })),
);
```

`legacy_createStore` is Redux 5's name for `createStore`, the same function without the note that tells you to move to Toolkit. Every Redux since 1.0.0 takes the reporter; before Redux 3.1, which added the enhancer as `createStore`'s second argument, write `applyMiddleware(reporter)(createStore)(reducer)`. Redux 3's own TypeScript types refuse a middleware that does not return the very action it is given: cast it, `reporter as Middleware`.

## Turn the session on {#session}

The session is what your stores report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the store**, in any order. A store connected before the session starts is told to it as it starts.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [the reference](/reference/adapters#rocketstatemcp).
- **Until it is on, the reporter sends nothing** and calls none of your functions.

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

Cursor, Codex and any other MCP client take the same command: [Let a coding agent see your state](/learn/practice/mcp#the-server). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [What the agent reads](/libraries/redux/what-the-agent-reads).

## A store you cannot add a middleware to {#reportreduxstore}

A store a library made for you has its middleware already. Hand the store itself to `reportReduxStore()`; it returns the function that ends the report:

```tsx
import { useEffect } from 'react';
import { useStore } from 'react-redux';
import { reportReduxStore } from 'rocket-state/adapters/redux';

// Inside the library's <Provider>, which made the store
export function ReportStore() {
  const store = useStore();
  useEffect(() => reportReduxStore(store, { identify: 'Api' }), [store]);
  return null;
}
```

It reports every change of the state, **without the action**: a Redux store tells its listeners that something was dispatched, never what. Prefer the middleware wherever your code creates the store. Give a store one of the two, not both, or every change is reported twice. What else differs: [the reference](/libraries/redux/reference#reportreduxstore).

## Where the store is made {#where}

| The store is made | What to do |
| :-- | :-- |
| Once, in a module | The reporter in its middleware, as above |
| In a component, `useState(() => makeStore())` | The same. Under React's StrictMode the store is made twice and the label shows the one that changes: [Stores, labels and reloads](/libraries/redux/stores#strict-mode) |
| For each request, on a server (Next.js, Remix) | The same, and turn the session on in the browser only: below |
| In a test | Nothing: with no session on, nothing of the store is read |

**Next.js.** With the App Router, `makeStore()` runs for every request on the server and once in the browser. Turn the session on in the browser: the server's stores then report nothing, and each goes with its request.

```tsx
'use client';
import React, { useRef } from 'react';
import { Provider } from 'react-redux';
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({ name: 'cart', initialState: { items: [] as string[] }, reducers: {} });

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

function makeStore() {
  return configureStore({
    reducer: { cart: cart.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
  });
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const storeRef = useRef<ReturnType<typeof makeStore> | null>(null);
  if (storeRef.current === null) {
    storeRef.current = makeStore();
  }
  return <Provider store={storeRef.current}>{children}</Provider>;
}
```

## Out of your production build {#production}

Put the reporter behind the same check as the session. A production build then carries nothing of Rocket State: not the reporter, not the session, not the sender. The project's own build check bundles an app this way and fails if anything is left.

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({ name: 'cart', initialState: { items: [] as string[] }, reducers: {} });

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware(),
});
```

Vite and React Native write the check as they do for the DevTools bridge: [the table](/learn/practice/devtools#production). What the reporter costs while it is there: [What never leaves, and what it costs](/libraries/redux/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/redux/what-the-agent-reads">Actions, changes and errors</a></p>
