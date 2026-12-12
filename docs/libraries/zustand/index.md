---
title: Your Zustand store, read by your coding agent
description: Report a Zustand store to the Rocket State MCP server, so a coding agent reads its state, every write with the name you gave it, and which changes came from a persist hydration or a reset.
---

# Your Zustand store, read by your coding agent

<p class="lede">Keep Zustand. Add one middleware, and the coding agent driving your app reads your store as you would with Redux DevTools open: the state under a label, every write with the name you gave it, what each one changed, and which change came from <code>persist</code> restoring storage or from a reset. Hook stores and vanilla stores, on every release that can be installed.</p>

<HubHero library="zustand" lines="zustand" imports="zustandReporter, reportZustandStore" fact="Imports nothing of Zustand" fact-text="It reads the store you hand it, never changes a write, and never throws into it." />

## An agent at work on a Zustand app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="zustand" />
</div>

Two sessions on one Zustand store. In the first, the cart badge stays at 0: the agent clicks, reads that `addItem` did put the item in `Cart.items`, and so knows the fault is in the badge, which read `useCart.getState()` and never subscribed. In the second, it adds `applyCoupon` to the store and checks it in the running app: `applyCoupon` set `Cart.coupon` to `"ORBIT10"`, and the page's total reads $36.00. Neither answer is on the screen. Both are in the store.

## A click that storage wrote over {#persist-race}

<ZustandAgentReplay />

The fuel cell is on screen, then it is not, and nothing on screen says why. The store can: the click reached it, `cart/add` put the fuel cell in the cart, and a moment later a change marked `origin: "persist"` wrote the saved cart over it. Storage answered after the click, and the hydration replaced what the click had added. On a phone with `AsyncStorage`, that is a race every app with `persist` can meet. Here it is two events.

## What the agent reads {#what-it-reads}

Every write is an event. This is the hydration the agent found in the replay, as `npx rocket-state mcp` returned it to `get_event`:

<HubResult tool="get_event" call="id: 9727181292003" result='{"id":9727181292003,"msSinceSessionStart":32,"type":"zustand/Cart","origin":"persist","changes":[{"path":"Cart.items[0]","before":"fuel-cell","after":"antenna"}],"valueNotShown":"The whole value after this event: include: \"value\" adds it"}'>
<template #id>The server's number for the event. The click's write is the one before it, 9727181292002.</template>
<template #type>The library and the label you gave the store: <code>zustand/Cart</code>.</template>
<template #origin>Where the change came from, where the store can say: <code>persist</code> for a hydration, <code>reset</code> for a store put back to the state it was made with.</template>
<template #changes>Every path that changed, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

The write before it carried `action: { type: "cart/add" }`: the name the store's function gave `set`, as Redux DevTools reads it. The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a Zustand store:

<Cards>
<Card title="Writes, names and state" href="/libraries/zustand/what-the-agent-reads">The state under its label, every write with the name you gave it, and a write that changed nothing.</Card>
<Card title="Among your middlewares" href="/libraries/zustand/middlewares">Where the reporter goes beside devtools, persist, immer, combine and redux, and what each place gives.</Card>
<Card title="Hydration and resets" href="/libraries/zustand/persist-and-reset">Which change persist made, a click it wrote over, a hydration that restored nothing, and a reset.</Card>
<Card title="Stores, labels and reloads" href="/libraries/zustand/stores">Several stores, a store made per component, a store made again by hot reload or StrictMode.</Card>
</Cards>

## Three steps {#three-steps}

**1. The store gets the reporter**, inside your other middlewares, under a label:

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
    })),
  ),
);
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

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your store](/libraries/zustand/setup#agent).

<p class="next">Next <a href="/libraries/zustand/setup">Connect your store</a></p>
