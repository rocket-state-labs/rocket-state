---
title: Your Redux store, read by your coding agent
description: Report a Redux or Redux Toolkit store to the Rocket State MCP server, so a coding agent reads its state, every action with what it changed, the dispatch that threw and the reducer that changed state in place.
---

# Your Redux store, read by your coding agent

<p class="lede">Keep Redux. Add one middleware, and the coding agent driving your app reads your store the way you read Redux DevTools: the state under a label, every action in the order the reducers ran it, what each one changed, the dispatch that threw, and the reducer that changed the state in place. Plain Redux from 1.0.0 and Redux Toolkit from 1.0.3, every release.</p>

<HubHero library="redux" lines="redux,redux-toolkit" imports="reduxReporter, reportReduxStore" fact="Imports nothing of Redux" fact-text="It reads the store you hand it, never changes a state or an action, and never throws into it." />

## An agent at work on a Redux app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="redux" />
</div>

Two sessions on one Redux Toolkit store. In the first, the cart badge stays at 0: the agent clicks, reads that `cart/itemAdded` did put the item in `Shop.cart.items`, and so knows the fault is in the badge, which read `store.getState()` while rendering and never subscribed. In the second, it adds a coupon to the slice and checks it in the running app: `cart/couponApplied` set the coupon, and the `total` selector went from 40 to 36. Neither answer is on the screen. Both are in the store.

## What the agent reads {#what-it-reads}

Every action is an event. This one comes from a store whose reducer changed the state in place, the bug Redux's own documentation calls the most common, as `npx rocket-state mcp` returned it ([an agent finding it](/libraries/redux/what-the-agent-reads#changed-in-place)):

<HubResult tool="wait_for_event" call='since: "33059640648-33059640647001", detail: "changes"' open="events.0" result='{"events":[{"id":33059640647002,"msSinceSessionStart":36,"type":"redux/Shop","action":{"type":"cart/added","payload":"fuel-cell"},"changedInPlace":true,"changes":[{"path":"Shop.cart.items[0]","after":"fuel-cell"},{"path":"Shop.cart.count","before":0,"after":1}]}],"cursor":"33059640648-33059640647002","timedOut":false}'>
<template #type>The library and the label you gave the store: <code>redux/Shop</code>.</template>
<template #action>The action exactly as it reached the reducers, payload and all.</template>
<template #changedInPlace>The state is the same object as before the action, and its content changed: a reducer mutated it, and the store's subscribers were never told.</template>
<template #changes>Every path that changed, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a Redux store:

<Cards>
<Card title="Actions, changes and errors" href="/libraries/redux/what-the-agent-reads">Every action in the order the reducers ran it, what it changed, the dispatch that threw, and a state changed in place.</Card>
<Card title="Thunks, listeners and RTK Query" href="/libraries/redux/async">The actions a thunk or a listener dispatches, a request's arguments, and RTK Query's cache as state.</Card>
<Card title="Stores, labels and reloads" href="/libraries/redux/stores">Several stores, a store made again by hot reload or StrictMode, and which one a label shows.</Card>
<Card title="Choose what is reported" href="/libraries/redux/options">The Redux DevTools options you know, to quiet RTK Query, trim a large state or add derived values.</Card>
</Cards>

## Three steps {#three-steps}

**1. The store gets the reporter**, as its last middleware, under a label:

```ts
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[] },
  reducers: {
    added(state, action: PayloadAction<string>) {
      state.items.push(action.payload);
    },
  },
});

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

**2. The app turns the session on**, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

**3. The agent gets the server.** It ships in the package; your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your store](/libraries/redux/setup#agent).

<p class="next">Next <a href="/libraries/redux/setup">Connect your store</a></p>
