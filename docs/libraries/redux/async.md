---
title: Thunks, listeners and RTK Query, read by your agent
description: What a coding agent reads of createAsyncThunk, the listener middleware, RTK Query's cache and actions, auto-batching, replaceReducer and injected slices.
---

# Thunks, listeners and RTK Query

<p class="lede">The work Redux does over time reaches the store as actions, and every action reaches the agent: a request's start and its answer with the argument it was made for, what a listener dispatched in reply, RTK Query's cache as it fills. This page is what each looks like, and the few things that never become an action.</p>

## Thunks {#thunks}

A thunk is a function, and a function is not an action: the reporter, last in the chain, sees only the actions the thunk dispatches. `createAsyncThunk` dispatches two of them per call, `pending` as it starts and `fulfilled` or `rejected` as it ends, each with `meta.arg` (what you called it with) and `meta.requestId` (which call it was):

<HubRows tool="wait_for_event" call='settleMs: 300'>
<HubRow type="redux/Shop" action='search/run/pending  meta: { arg: "fuel", requestId: "Lbd7WNgZv1Ytq8fLQRIFo" }' changes="Shop.search.query, Shop.search.status" />
<HubRow type="redux/Shop" action='search/run/fulfilled  payload: ["fuel cell", "fuel line"], meta: { arg: "fuel", … }' changes="Shop.search.status, Shop.search.results[0], Shop.search.results[1]" />
</HubRows>

- **Each request is told apart by `meta.requestId`**, so two requests of one thunk that overlap read as two. [A race between them, found step by step](/libraries/redux/worked-session).
- **A rejection is an action, not an error event.** `createAsyncThunk` catches what the payload creator threw and dispatches `rejected` with the error Toolkit made of it, `action.error`, name, message and stack. The dispatch did not throw, so the event has no `error` field of its own: the agent finds failed requests with `action: "rejected"`.
- **A `condition` that returns `false` dispatches nothing**, so there is no event. No event after a click, with the app connected, means the thunk never dispatched.
- **Each reaches the reducers in the order the requests ended**, not the order they began. An answer that arrives late is read as late.

The same holds for any middleware that turns something into actions (redux-saga's `put`, redux-observable's epics, a promise middleware): what it dispatches goes through the chain to the reporter, and is reported in the order the reducers ran it.

## The listener middleware {#listeners}

An effect that dispatches does so after the action that woke it reached the reducers, so its action is listed after that one, each with what it changed:

```ts
import { configureStore, createListenerMiddleware, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { broadcast } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[], saved: false },
  reducers: {
    added(state, action: PayloadAction<string>) {
      state.items.push(action.payload);
      state.saved = false;
    },
    saved(state) {
      state.saved = true;
    },
  },
});

// An effect that throws is caught by the middleware, and only printed: tell the agent too
const listener = createListenerMiddleware({
  onError: (error, { raisedBy }) => broadcast('listener failed', { error: String(error), raisedBy }),
});
listener.startListening({
  actionCreator: cart.actions.added,
  effect: (_action, listenerApi) => {
    listenerApi.dispatch(cart.actions.saved());
  },
});

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().prepend(listener.middleware).concat(reduxReporter({ identify: 'Shop' })),
});
```

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 80'>
<HubRow type="redux/Shop" action="cart/added" changes='Shop.cart.items[0] → "fuel-cell"' />
<HubRow type="redux/Shop" action="cart/saved" changes="Shop.cart.saved false → true" />
</HubRows>

An effect's error never reaches the app: the middleware catches it and passes it to `onError`, which prints it by default. A [`broadcast()`](/reference/adapters#broadcast) there makes it an event the agent reads, `broadcast/listener failed`, with the error and whether the effect or its predicate threw.

## RTK Query {#rtk-query}

RTK Query keeps its cache in the store, under the API's `reducerPath`, so the cache is state like any other: the agent reads each query's status, data and error under your label. Its requests are actions, with the endpoint in `meta.arg`:

<HubRows tool="wait_for_event" call='settleMs: 700'>
<HubRow type="redux/Shop" action='api/executeQuery/pending  meta.arg: { endpointName: "products", queryCacheKey: "products(undefined)", startReason: "initial", … }' changes='Shop.api.queries["products(undefined)"]' />
<HubRow type="redux/Shop" action='api/executeQuery/fulfilled  payload: [{ id: 1, name: "Fuel cell" }], meta: { … }' changes='Shop.api.queries["products(undefined)"].status, Shop.api.queries["products(undefined)"].data, Shop.api.queries["products(undefined)"].fulfilledTimeStamp, Shop.api.provided.keys["products(undefined)"]' />
<HubRow type="redux/Shop" action="api/internalSubscriptions/subscriptionsUpdated" changes='Shop.api.subscriptions["products(undefined)"]' note="500 ms later" />
</HubRows>

- **Put the reporter after the API's middleware**: `getDefaultMiddleware().concat(api.middleware, reporter)`. RTK Query's middleware hands some of its own actions straight to the next middleware, past those before it: placed before it, the reporter never sees `api/internalSubscriptions/subscriptionsUpdated` (Toolkit 1.9 and later) and, from Toolkit 2.14, `api/config/middlewareRegistered`, and reports their changes with the next action instead.
- **`subscriptionsUpdated` arrives on a timer of its own**: in Toolkit 2, about half a second after the components that subscribed (in 1.9, a moment after). The subscriber counts in the state lag that much, and a `wait_for_event` with no filter may return on it: `except: { action: "subscriptionsUpdated" }` leaves it out.
- **A second component that reads cached data dispatches no request**, so no `pending` or `fulfilled` is reported for it: only its subscription, in the next `subscriptionsUpdated`. A cached `prefetch` that is skipped is a `rejected` with a `ConditionError`.
- **`meta.baseQueryMeta` holds the `Request` and the `Response`**, which have no fields of their own: each is written `{}`. The status and the body the server answered are in a rejected action's `payload`.
- **Retries are not actions**, and neither is a tag invalidated: the agent sees the refetch an invalidation causes, as a new `pending`.
- **To quiet it**, leave its actions and its cache out: `actionsDenylist: 'api/'` and a `stateSanitizer` that drops the cache. [Choose what is reported](/libraries/redux/options#quiet-rtk-query).
- **`<ApiProvider>`** makes a store of its own, which takes no middleware of yours: report it with [`reportReduxStore()`](/libraries/redux/setup#reportreduxstore) and `useStore()`.

## Auto-batching {#auto-batch}

Toolkit 2's `configureStore` adds `autoBatchEnhancer`, which delays the store's listeners for the actions tagged `meta.RTK_autoBatch` (most of RTK Query's, and those made with `prepareAutoBatched`). The reporter is a middleware, not a listener: every one of those actions is still reported on its own, with the state it left. Only [`reportReduxStore()`](/libraries/redux/reference#reportreduxstore), which listens, hears several of them as one change.

## Code splitting {#code-splitting}

**`replaceReducer()`** runs the new reducers past the middleware, with an action of Redux's own that no middleware sees. What they changed is reported, without an action, when the next action arrives, and before it:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="redux/Shop" changes='Shop.theme → "dark"' note="the new reducer" />
<HubRow type="redux/Shop" action="ui/closed" />
</HubRows>

To have it reported at once, dispatch an action of your own right after `replaceReducer()`.

**A slice injected with `combineSlices().inject()`** (or `slice.injectInto()`, Toolkit 2) changes no state: Toolkit runs no reducer and tells no listener. The slice is first in the state the next action's reducers leave, and is reported there, as that action's change. An action of your own dispatched right after `inject()` is the one that reports it.

<p class="next">Next <a href="/libraries/redux/stores">Stores, labels and reloads</a></p>
