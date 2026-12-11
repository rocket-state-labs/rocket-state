---
title: Your Valtio state, read by your coding agent
description: Report a Valtio proxy to the Rocket State MCP server, so a coding agent reads what it holds, every turn of mutations as one event, and the paths each one changed, before and after.
---

# Your Valtio state, read by your coding agent

<p class="lede">Keep Valtio. Add one line beside your proxy, and the coding agent driving your app reads it the way you would with a debugger open: what the proxy holds under a name, every turn of mutations as one event, and each path a turn changed, before and after. Getters as their values, <code>proxyMap()</code> and <code>proxySet()</code> as maps and sets, promises as they settle. Valtio 1 and 2, tested release by release.</p>

<HubHero library="valtio" lines="valtio" imports="reportValtioProxy" fact="Loads no React" fact-text="It takes subscribe and snapshot from valtio/vanilla, reads your proxy, and never writes to it or throws into it." />

## An agent at work on a Valtio app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="valtio" />
</div>

Two sessions with one shop, both replayed from what the server returned for a real Valtio proxy. In the first, the cart badge stays at 0. The click reached the state (`Cart.items[0]` is new, and the getter `Cart.total` changed with it), so the fault is in the badge, which read the proxy itself instead of `useSnapshot()`. In the second, the agent adds a coupon and checks it in the running app, from the state rather than a screenshot.

## What the agent reads {#what-it-reads}

You mutate the proxy; the agent gets one event per turn of mutations, with every path that turn changed. A click that pushed an item and added to the total, as `npx rocket-state mcp` returned it:

<HubResult tool="wait_for_event" call='since: "465060847-465060846001", detail: "changes"' open="events.0" result='{"events":[{"id":465060846002,"msSinceSessionStart":14,"type":"valtio/Cart","changes":[{"path":"Cart.items[0]","after":"fuel-cell"},{"path":"Cart.total","before":0,"after":40}]}],"cursor":"465060847-465060846002","timedOut":false}'>
<template #id>The server's number for the event. Each turn of mutations is one.</template>
<template #type>The library and the name you gave the proxy: <code>valtio/Cart</code>.</template>
<template #changes>Every path the turn changed, before and after, worked out by the server from what the proxy held. <code>items.push()</code> and <code>total += 40</code> are one event, as they are one render for your components.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a Valtio app:

<Cards>
<Card title="Mutations, turns and changes" href="/libraries/valtio/what-the-agent-reads">One event per turn, every path it changed, deep inside nested objects and arrays, and why there is no action.</Card>
<Card title="Getters, refs, Maps and Sets" href="/libraries/valtio/values">Getters as their values, <code>proxyMap()</code> and <code>proxySet()</code> as maps and sets, and what a <code>ref()</code> keeps to itself.</Card>
<Card title="Promises in the state" href="/libraries/valtio/promises">A promise while it is pending, then the value it settled to, or the reason it was rejected.</Card>
<Card title="Choose what is reported" href="/libraries/valtio/options"><code>select</code>: leave out an undo history or a DOM node, or add what a class getter computes.</Card>
</Cards>

## A bug only a proxy can make {#shared-proxy}

Valtio lets you put one proxy in two places, and a write through either changes both. That is often what you meant. When it is not, the screen shows a product renamed in the catalogue while the edit form is still open, and nothing on it says why. The event does: one write, two paths.

<ValtioAgentReplay />

`shop.editing = shop.products.find(...)` hands the form the product's own proxy, not a copy. The agent reads it from the paths, not from your code: `Shop.editing.name` and `Shop.products[1].name` changed in the same event, by the same value. Taking a copy, `{ ...product }`, leaves one path.

## Three steps {#three-steps}

**1. Report the proxy**, under a name, beside the line that makes it:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[], total: 0 });

reportValtioProxy(cart, { identify: 'Cart' });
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

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your proxy](/libraries/valtio/setup#agent).

<p class="next">Next <a href="/libraries/valtio/setup">Connect your proxy</a></p>
