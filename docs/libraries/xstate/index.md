---
title: Your XState machines, read by your coding agent
description: Report an XState actor and its children, or an XState Store store, to the Rocket State MCP server, so a coding agent reads the state, every event with who sent it, what each event changed, and why an event changed nothing.
---

# Your XState machines, read by your coding agent

<p class="lede">Keep your machines. Hand the actor one inspector, and the coding agent driving your app reads it the way you read a statechart: the state it is in, its context, every event it processed with the actor that sent it, what each event changed, and, for an event that changed nothing, whether a guard refused it or no state handles it. XState 5 and XState Store, on every release that can be installed.</p>

<HubHero library="xstate" lines="xstate,xstate-store" imports="xstateInspector, reportXStateActor, reportXStateStore" fact="Imports nothing of XState" fact-text="It reads what XState's inspection API tells it, never asks a guard, and never throws into send()." />

## An agent at work on an XState app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="xstate" />
</div>

Two sessions on one cart machine. In the first, the cart badge stays at 0: the agent clicks, reads that `ADD_ITEM` did put the item in `Cart.context.items`, and so knows the fault is in the badge, which read `cartActor.getSnapshot()` while rendering and never subscribed. In the second, it adds a coupon to the machine and checks it in the running app: `APPLY_COUPON` set the coupon, and `Cart.context.total` went from 40 to 36. Neither answer is on the screen. Both are in the actor.

## A guard that said no {#guard}

<XStateAgentReplay />

Here the button did nothing, and the screen cannot say why. The session can: `CHECKOUT` reached the actor, was processed, and changed nothing. That leaves two causes, and `handles` tells them apart: the event types the active state has transitions for, read before any guard is asked. `cart` lists `CHECKOUT`, so the transition was there and its guard said no. From there it is one line of the machine to read.

## What the agent reads {#what-it-reads}

Every event an actor of the system processed is an event of the session. This one came from the invoked charge, as `npx rocket-state mcp` returned it:

<HubResult tool="wait_for_event" call='since: "…", action: "xstate.done", detail: "changes"' open="events.0" result='{"events":[{"id":20027424743005,"msSinceSessionStart":1256,"type":"xstate/Checkout","origin":"charge","action":{"type":"xstate.done.actor.charge","output":{"receipt":"rc_40"},"actorId":"charge"},"changes":[{"path":"Checkout.value","before":"payment","after":"paid"},{"path":"Checkout.status","before":"active","after":"done"},{"path":"Checkout.tags","before":["busy"]},{"path":"Checkout.handles[0]","before":"CANCEL"},{"path":"Checkout.handles[1]","before":"xstate.done.actor.charge"},{"path":"Checkout.handles[2]","before":"xstate.error.actor.charge"},{"path":"Checkout.context.receipt","before":null,"after":"rc_40"},{"path":"Checkout.children","before":{"charge":{"status":"active","input":{"card":"4242","paymentToken":{"__type":"Redacted"},"amount":40},"src":"charge"}}}]}],"cursor":"20027424744-20027424743006","timedOut":false}'>
<template #type>The library and the label you gave the actor: <code>xstate/Checkout</code>.</template>
<template #origin>The actor that sent the event, by its id: here the promise the machine invoked as <code>charge</code>. An event your app sent has none.</template>
<template #action>The event exactly as XState handed it over, its internal type and output included.</template>
<template #changes>Every path that changed, before and after: the state, the status, the tags, the events now handled, the context, and the child that ended.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a machine:

<Cards>
<Card title="The actor, as plain data" href="/libraries/xstate/snapshots">Its state, context, status and tags, the events it handles now, and every child, as plain data.</Card>
<Card title="Every event, and who sent it" href="/libraries/xstate/events">The event as XState gave it, the actor that sent it, and an event that changed nothing or was not processed.</Card>
<Card title="Invoked and spawned actors" href="/libraries/xstate/children">Promises, callbacks and child machines inside their parent, and the events between them.</Card>
<Card title="Stores and atoms of XState Store" href="/libraries/xstate/store">A store's context and every event it was sent; an atom's value, computed or not.</Card>
</Cards>

## Three steps {#three-steps}

**1. The actor gets an inspector**, as XState's own `inspect` option, under a label:

```ts
import { assign, createActor, setup } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const checkoutMachine = setup({
  types: {} as {
    context: { items: string[] };
    events: { type: 'ADD'; item: string } | { type: 'CHECKOUT' };
  },
  guards: { hasItems: ({ context }) => context.items.length > 0 },
}).createMachine({
  id: 'checkout',
  context: { items: [] },
  initial: 'cart',
  states: {
    cart: {
      on: {
        ADD: { actions: assign({ items: ({ context, event }) => [...context.items, event.item] }) },
        CHECKOUT: { guard: 'hasItems', target: 'payment' },
      },
    },
    payment: {},
  },
});

export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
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

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way; an actor you already have, `useMachine()` and `useActorRef()`, and a store of XState Store: [Connect your actors](/libraries/xstate/setup).

<p class="next">Next <a href="/libraries/xstate/setup">Connect your actors</a></p>
