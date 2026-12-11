---
title: Your Jotai atoms, read by your coding agent
description: Report Jotai atoms to the Rocket State MCP server, so a coding agent reads what each atom holds, every change with the write that made it, async atoms as they settle, and the members of a family.
---

# Your Jotai atoms, read by your coding agent

<p class="lede">Keep Jotai. Name the atoms you care about once, and the coding agent driving your app reads them as you would in a debugger: what each atom holds, every change with the write that made it and what it was given, async atoms as they settle, the atoms inside a list, and every member of a family. Jotai 2 and 3, every release.</p>

<HubHero library="jotai" lines="jotai" imports="reportJotaiAtoms, reportJotaiFamily" fact="Imports nothing of Jotai" fact-text="It reads the store you hand it with get and sub, names writes from its set, and never throws into it." />

## An agent finds a Jotai bug {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="jotai" />
</div>

The badge says 0, and the screen cannot say why. The store can: the click reached it, `addToCart` put the fuel cell in `Cart.items`, and `Total`, derived from it, followed. The state is right, so the fault is in the component, which read the atom once with `store.get` and never subscribed. Then the agent builds a coupon field and checks it in the running app: `applyCoupon` sets `Cart.coupon`, and `Total` goes from 40 to 36.

## What the agent reads {#what-it-reads}

Every change of an atom is an event, with the write that made it. One click on *Add to cart* changes two atoms, `Cart` and the derived `Total`, and this is the first of the two events, as `npx rocket-state mcp` returned it:

<HubResult tool="wait_for_event" call='since: "12513951807-12513951806002", detail: "changes", settleMs: 50' open="events.0" result='{"events":[{"id":12513951806003,"msSinceSessionStart":68,"type":"jotai/Cart","action":{"type":"AddToCart","args":["fuel-cell"]},"changes":[{"path":"Cart[0]","after":"fuel-cell"}]},{"id":12513951806004,"msSinceSessionStart":69,"type":"jotai/Total","action":{"type":"AddToCart","args":["fuel-cell"]},"changes":[{"path":"Total","before":0,"after":40}]}],"cursor":"12513951807-12513951806004","timedOut":false}'>
<template #type>The library and the label you gave the atom: <code>jotai/Cart</code>. Every atom you report has a label of its own.</template>
<template #action>The write that made the change: the atom given to <code>store.set</code>, by the name you gave it, and what it was given. <code>useSetAtom</code> and <code>useAtom</code> write the same way.</template>
<template #changes>Every path that changed, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of your atoms:

<Cards>
<Card title="Atoms, labels and changes" href="/libraries/jotai/what-the-agent-reads">One label per atom, derived atoms as state, every change, and a read that throws.</Card>
<Card title="The write that made a change" href="/libraries/jotai/actions">The atom your code wrote and its arguments, named by you, on every atom it changed.</Card>
<Card title="Async atoms" href="/libraries/jotai/async">A promise while it is pending, then what it resolved to or the reason it was rejected.</Card>
<Card title="Families" href="/libraries/jotai/families">Every member of an atomFamily, under the name of the family and its param.</Card>
</Cards>

## A bug only a family can make {#family-bug}

A family keyed by an object makes a new atom every time it is called with a new object. The screen shows a stepper stuck at 0; the agent sees the family make a second member for the same product, and the fix takes one line:

<JotaiAgentReplay />

How the agent reads a family, and every name a member can get: [Families](/libraries/jotai/families).

## Three steps {#three-steps}

**1. Name the atoms to report**, in development, with the store your app uses:

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);
export const totalAtom = atom((get) => get(cartAtom).length * 40);
export const addToCartAtom = atom(null, (get, set, id: string) => {
  set(cartAtom, [...get(cartAtom), id]);
});

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  reportJotaiAtoms(
    getDefaultStore(),
    { Cart: cartAtom, Total: totalAtom },
    { actions: { AddToCart: addToCartAtom } },
  );
}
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

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your atoms](/libraries/jotai/setup#agent).

<p class="next">Next <a href="/libraries/jotai/setup">Connect your atoms</a></p>
