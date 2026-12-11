---
title: Choose what a Redux store reports
description: The options of reduxReporter() - identify, actionsDenylist, actionsAllowlist, predicate, actionSanitizer, stateSanitizer and selectors - each with why you would use it and what the agent reads before and after.
---

# Choose what is reported

<p class="lede">By default the agent reads everything: the whole state and every action. The options are the ones you know from Redux DevTools, with the same names and the same meanings, so that one object can quiet both. Each one below, with what the agent reads without it and with it.</p>

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({ name: 'cart', initialState: { items: [] as string[] }, reducers: {} });

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      reduxReporter({
        identify: 'Shop', // the only one you must give
        actionsDenylist: ['ui/hover', 'ui/scroll'],
        selectors: { itemCount: (state: { cart: { items: string[] } }) => state.cart.items.length },
      }),
    ),
});
```

Three rules hold for every option that leaves something out:

- **The state is never stale.** An action left out still moves the reported state forward: what it changed is reported at once, *without an action*, so no change is put down to an action that did not make it. If it changed nothing that is reported, nothing is reported.
- **An error is never quieted.** A dispatch that throws is reported as failed even when the options leave its action out.
- **Your functions run only while a session is on**, and one that throws keeps the action in (or, for a sanitizer, skips that one report). The reporter never changes a state or an action.

## `identify` {#identify}

The label: the store's name in the session, in every event's type (`redux/Shop`), in every path (`Shop.cart.items[0]`), and what `only` and `except` match. It is the one option you must give. Pick the name you would say out loud, and give each store its own: [Stores, labels and reloads](/libraries/redux/stores).

## `actionsDenylist` {#actionsdenylist}

Actions left out by their type: a pattern, or a list of them, found anywhere in a string `type`, as Redux DevTools reads it (a list is joined with `|`). For the actions that fire all the time and say nothing: a hover, a scroll, a timer's tick, a library's housekeeping.

<HubCompare before="Without it" after="actionsDenylist: ['api/']">
<template #before>
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0]" />
<HubRow type="redux/Shop" action="api/executeQuery/pending" changes='Shop.api.queries["products(undefined)"]' />
<HubRow type="redux/Shop" action="api/executeQuery/fulfilled" changes='Shop.api.queries["products(undefined)"].status, …' />
</template>
<template #after>
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0]" />
<HubRow type="redux/Shop" changes='Shop.api.queries["products(undefined)"]' note="no action" />
<HubRow type="redux/Shop" changes='Shop.api.queries["products(undefined)"].status, …' note="no action" />
</template>
</HubCompare>

The cache still changes, and the agent still sees it change, without the actions' names. To leave the changes out as well, add a `stateSanitizer`: [both together](#quiet-rtk-query). A type that is not a string (a symbol) matches no pattern, and a pattern that is no pattern keeps every action in.

## `actionsAllowlist` {#actionsallowlist}

The only actions reported, matched the same way; when it is given, the denylist is not read. For a store whose noise is most of it, when you care about one slice:

<HubCompare before="Without it" after="actionsAllowlist: ['cart/']">
<template #before>
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0]" />
<HubRow type="redux/Shop" action="api/executeQuery/fulfilled" changes='Shop.api.queries["products(undefined)"].status, …' />
</template>
<template #after>
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0]" />
<HubRow type="redux/Shop" changes='Shop.api.queries["products(undefined)"].status, …' note="no action" />
</template>
</HubCompare>

## `predicate` {#predicate}

`(state, action) => boolean`, with the state the action left: `false` leaves the action out. For a rule a pattern cannot say: an action of one user, a value above a threshold, the actions of one feature while the agent works on it.

```ts
import { reduxReporter, type ReduxAction } from 'rocket-state/adapters/redux';

type ShopState = { cart: { items: string[] } };

export const reporter = reduxReporter({
  identify: 'Shop',
  // The probes a health check dispatches every second: their changes are still shown
  predicate: (_state: ShopState, action: ReduxAction) => action.type !== 'health/probed',
});
```

## `actionSanitizer` {#actionsanitizer}

`(action) => unknown`: what is reported in place of the action, as Redux DevTools takes it. For an action that carries too much, or what should not leave the app. `persist/REHYDRATE` of redux-persist and the `HYDRATE` of next-redux-wrapper carry the whole state again, and every path it restores is in the event's changes already:

<HubCompare before="Without it" after="actionSanitizer: (action) => ({ type: action.type })">
<template #before>
<HubRow type="redux/Shop" action='{ type: "persist/REHYDRATE", payload: { cart: { items: ["a", "b"] } }, key: "root" }' />
</template>
<template #after>
<HubRow type="redux/Shop" action='{ type: "persist/REHYDRATE" }' />
</template>
</HubCompare>

```ts
import { reduxReporter } from 'rocket-state/adapters/redux';

export const reporter = reduxReporter({
  identify: 'Shop',
  actionSanitizer: (action) =>
    action.type === 'persist/REHYDRATE' ? { type: action.type } : action,
});
```

It is handed actions only, never a thunk, and the action of a failed dispatch too. When it throws, the action is reported as it is.

## `stateSanitizer` {#statesanitizer}

`(state) => unknown`: what of the state is reported. For a large part the agent does not need (a cache, an undo history, a list of ten thousand rows), or one slice when you work on one. A change that leaves what it returns the same is not reported.

```ts
import { reduxReporter } from 'rocket-state/adapters/redux';

interface ShopState {
  cart: { items: string[] };
  todos: { past: unknown[]; present: string[]; future: unknown[] };
}

export const reporter = reduxReporter({
  identify: 'Shop',
  // redux-undo keeps every earlier state: report the present one
  stateSanitizer: (state: ShopState) => ({ ...state, todos: state.todos.present }),
});
```

Each report writes the state down as JSON while a session is on, so a smaller state is also a cheaper one. A report it throws for is not made; the next one sends the state then.

### Quiet RTK Query {#quiet-rtk-query}

Both together leave RTK Query out entirely: its actions, and its cache, whose changes would otherwise be reported without them.

```ts
import { reduxReporter } from 'rocket-state/adapters/redux';

// For an API whose reducerPath is `api`
export const reporter = reduxReporter({
  identify: 'Shop',
  actionsDenylist: 'api/',
  stateSanitizer: (state: { api: unknown }) => ({ ...state, api: undefined }),
});
```

<HubCompare before="Without them" after="actionsDenylist: 'api/', and the cache left out">
<template #before>
<HubRow type="redux/Shop" action="api/config/middlewareRegistered" changes="Shop.api.config.middlewareRegistered" />
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0]" />
<HubRow type="redux/Shop" action="api/executeQuery/pending" changes='Shop.api.queries["products(undefined)"]' />
<HubRow type="redux/Shop" action="api/executeQuery/fulfilled" changes='Shop.api.queries["products(undefined)"].status, …' />
<HubRow type="redux/Shop" action="api/internalSubscriptions/subscriptionsUpdated" changes='Shop.api.subscriptions["products(undefined)"]' />
</template>
<template #after>
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0]" />
</template>
</HubCompare>

## `selectors` {#selectors}

Named selectors whose results are reported beside the state, under a second label, `<identify> selectors` (`Shop selectors`, whose paths read `Shop selectors.itemCount`). A derived value is often what the screen shows, and what the agent should compare it with: the amount due, the visible todos, whether checkout is allowed.

```ts
import { configureStore, createSelector, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const todos = createSlice({
  name: 'todos',
  initialState: { list: [] as Array<{ title: string; done: boolean }> },
  reducers: {},
  selectors: {
    // A slice's selectors take the root state: hand them over as they are
    selectOpenCount: (state) => state.list.filter((todo) => !todo.done).length,
  },
});

type RootState = { todos: ReturnType<typeof todos.reducer> };

const selectTitles = createSelector(
  (state: RootState) => state.todos.list,
  (list) => list.map((todo) => todo.title),
);

export const store = configureStore({
  reducer: { todos: todos.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      reduxReporter({
        identify: 'Todos',
        selectors: { ...todos.selectors, titles: selectTitles },
      }),
    ),
});
```

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="redux/Shop" action="cart/added" changes="Shop.cart.items[0] → &quot;fuel-cell&quot;, Shop.cart.total 0 → 40" />
<HubRow type="redux/Shop selectors" action="cart/added" changes="Shop selectors.itemCount 0 → 1" />
</HubRows>

- **They run when the state is a new object**, with the state, as `selector(state)`, and only while a session is on. Their results are reported, with the action that changed the state, when one of them changed (`Object.is`).
- **Memoize them.** A memoized selector costs a comparison; one that is not runs its work at every change, and one that returns a new object or array every time is reported at every change.
- **One that throws is reported as the error it threw**, `{ "__type": "Error" }`, beside the others: Toolkit 2's selector of a slice that is not injected yet throws, and then shows its result once the slice is there.
- **Name selectors that take the state alone.** Under Reselect 4 (Toolkit 1) a selector remembers one call, and the reporter's `selector(state)` would evict a component's `selector(state, id)`. Reselect 5's checks in development run at a selector's first call, which may now be the reporter's.
- **What a component received** is another question: report a selected value where it is used with [`useReport()`](/libraries/react/use-report#usereport) of `rocket-state/adapters/react`.

## One object for both {#with-devtools}

The quieting options are named and read as Redux DevTools names and reads its own. The patterns can be the very same values:

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({ name: 'cart', initialState: { items: [] as string[] }, reducers: {} });

const noisyActions = ['ui/hover', 'ui/scroll'];

export const store = configureStore({
  reducer: { cart: cart.reducer },
  devTools: { actionsDenylist: noisyActions },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      reduxReporter({ identify: 'Shop', actionsDenylist: noisyActions }),
    ),
});
```

<p class="next">Next <a href="/libraries/redux/privacy-and-cost">What never leaves, and what it costs</a></p>
