---
title: Your MobX store, read by your coding agent
description: Report a MobX store to the Rocket State MCP server, so a coding agent reads its state, every action by name with its arguments, the steps of a flow, the reaction a write came through and the reaction that threw.
---

# Your MobX store, read by your coding agent

<p class="lede">Keep MobX. Add one call beside your store, and the coding agent driving your app reads it the way you would with MobX's spy open: what the store holds, every action by its name and its arguments, each step of a flow, the reaction a change came through, and the reaction that threw while MobX only printed it. Classes, root stores, maps and sets, MobX 6 and 7.</p>

<HubHero library="mobx" lines="mobx" imports="reportMobxObservable" fact="Watches only for a session" fact-text="Until a session asks what your store holds, it reads none of it. It never writes to it, and never throws into it." />

## An agent finds a MobX bug {#watch}

<!--
  The home page's agent scene, asked for one library, belongs here once it takes one:
  <AgentScene library="mobx" />. Until then, MobX's own replay stands in its place.
-->

<MobxAgentReplay />

The total says $0, and the screen cannot say why. The session can: the click reached the store, `addItem` put the product in the cart, and the reaction that keeps the total threw. MobX catches what a reaction throws and prints it to a console the agent never sees, so the app went on as if nothing happened. Here it is one event, with the reaction's name.

## What the agent reads {#what-it-reads}

Every action that changed the store is an event. This is the one the agent got back after the fix, as `npx rocket-state mcp` returned it:

<HubResult tool="wait_for_event" call='since: "23740967388-23740967386004", detail: "changes"' open="events.0" result='{"events":[{"id":23740967386005,"msSinceSessionStart":52,"type":"mobx/Shop","action":{"type":"addItem","args":["7"],"via":["updateTotal"]},"changes":[{"path":"Shop.items[0]","after":"7"},{"path":"Shop.total","before":0,"after":40}]}],"cursor":"23740967388-23740967386005","timedOut":false}'>
<template #type>The library and the label you gave the store: <code>mobx/Shop</code>.</template>
<template #action>The outermost action, by the name MobX gives it, with its arguments. <code>via</code> names the reaction of your app that wrote as the action ended.</template>
<template #changes>Every path that changed, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a MobX store:

<Cards>
<Card title="Actions, changes and errors" href="/libraries/mobx/what-the-agent-reads">What the store holds, one event per action with its name and arguments, and the reaction that threw.</Card>
<Card title="Flows and reactions" href="/libraries/mobx/flows-and-reactions">Each step of a flow with the call it belongs to, and the reactions a change came through.</Card>
<Card title="Root stores, labels and endings" href="/libraries/mobx/stores">A root store that holds your stores, a store made in a component, and a report that ends.</Card>
<Card title="Choose what is reported" href="/libraries/mobx/options">Computed values beside the data, and the members a store holds that are not state.</Card>
</Cards>

## Three steps {#three-steps}

**1. The store gets reported**, beside where you make it, under a label:

```ts
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  addItem(id: string) {
    this.items.push(id);
  }
}

export const cartStore = new CartStore();

reportMobxObservable(cartStore, { identify: 'Cart' });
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

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your store](/libraries/mobx/setup#agent).

<p class="next">Next <a href="/libraries/mobx/setup">Connect your store</a></p>
