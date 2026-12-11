---
title: Flows and reactions, read by your agent
description: What a coding agent reads of a MobX flow, step by step with the call it belongs to, and of the reactions a change came through, named in via.
---

# Flows and reactions

<p class="lede">MobX's async work runs in steps, and its reactions write on their own. The agent reads both: each step of a flow with the call it belongs to and that call's arguments, and on every change the reactions of your app that wrote it.</p>

## Flows {#flows}

A `flow` is a generator, and MobX runs each part of it between two `yield`s as an action of its own. Each part that writes is an event, named by the flow, with the arguments of the call and `flow: { run, step }`:

```ts
import { flow, makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

declare function checkCoupon(code: string): Promise<{ percentOff: number }>;

class CartStore {
  coupon: string | null = null;
  percentOff = 0;

  constructor() {
    makeAutoObservable(this, { applyCoupon: flow });
  }

  *applyCoupon(code: string) {
    this.coupon = `${code} (checking)`; // step 0
    const result: { percentOff: number } = yield checkCoupon(code);
    this.coupon = code; // step 1, when the answer arrives
    this.percentOff = result.percentOff;
  }
}

export const cartStore = new CartStore();

reportMobxObservable(cartStore, { identify: 'Cart' });
```

<HubResult tool="wait_for_event" call='detail: "changes", settleMs: 1000' open="events.1" result='{"events":[{"id":64551141961003,"msSinceSessionStart":157,"type":"mobx/Cart","action":{"type":"applyCoupon","args":["ORBIT10"],"flow":{"run":1,"step":0}},"changes":[{"path":"Cart.coupon","before":null,"after":"ORBIT10 (checking)"}]},{"id":64551141961004,"msSinceSessionStart":157,"type":"mobx/Cart","action":{"type":"applyCoupon","args":["ORBIT10"],"flow":{"run":1,"step":1}},"changes":[{"path":"Cart.coupon","before":"ORBIT10 (checking)","after":"ORBIT10"},{"path":"Cart.percentOff","before":0,"after":10}]}],"cursor":"64551141962-64551141961004","timedOut":false}'>
<template #action>The flow's name, the arguments of the call (not what the last <code>yield</code> resolved to), and which call and step this is.</template>
<template #changes>What this step wrote, when the answer came. What step 0 wrote is in the event before it.</template>
</HubResult>

- **`run`** is MobX's number for one call of a flow: the same for every step of that call, and new for every call. Two calls that overlap read as two.
- **`step`** is `0` for the body up to the first `yield`, `1` from there to the next, and so on, or `"cancel"` for what the call writes as it is cancelled.
- **The arguments are those of the call**, kept from the moment it was made. They are kept for the latest hundred calls of flows, since MobX never says that a call has ended; a call that started before the store was watched has none.
- **A step that writes nothing is no event**, like any action that changed nothing.

### Every step, as MobX runs it {#flow-steps}

One store, one flow, three calls: one cancelled, one whose request failed, and one made from an action of the app:

<HubRows tool="wait_for_event" call='settleMs: 200'>
<HubRow type="mobx/Cart" action="load  args: [7], flow: { run: 1, step: 0 }" changes="Cart.status" />
<HubRow type="mobx/Cart" action="load  args: [7], flow: { run: 1, step: &quot;cancel&quot; }" changes="Cart.status" note="cancelled" />
<HubRow type="mobx/Cart" action="load  args: [8], flow: { run: 2, step: 0 }" changes="Cart.status" />
<HubRow type="mobx/Cart" action="load  args: [8], flow: { run: 2, step: 1 }" changes="Cart.status" note="request failed" />
<HubRow type="mobx/Cart" action="open  args: [9]" changes="Cart.status" note="inside open()" />
</HubRows>

- **`cancel()`** runs the call's `finally` blocks, and what they write is the step `"cancel"`, with the arguments of the call.
- **A request that fails** resumes the flow at its `yield` with the error, and what the `catch` writes is that step, with the arguments of the call. The adapter catches nothing: what the flow throws reaches your code as before.
- **A flow called from inside an action** runs its first step inside that action, so that step is named by the action (`open`), as every write inside an action is. Its later steps run on their own, and are named by the flow.
- **In what order.** Steps arrive as MobX runs them, so the answer that came back last is listed last, whichever call made it: [a race between two calls, found step by step](/libraries/mobx/worked-session).

## `via`: the reactions a change came through {#via}

A `reaction`, an `autorun` or a `when` of your app may write state in reply to an action: a label kept up to date, a total, a saved flag. MobX runs them as the action ends, and the adapter names each one that wrote in `via`, beside the action that set it off:

```ts
import { action, observable, reaction } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

export const cart = observable({ items: [] as string[], label: 'empty' });

reaction(
  () => cart.items.length,
  (count) => {
    cart.label = `${count} items`;
  },
  { name: 'updateLabel' },
);

export const addItem = action('addItem', (id: string) => {
  cart.items.push(id);
});

reportMobxObservable(cart, { identify: 'Cart' });
```

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="mobx/Cart" action='addItem  args: ["fuel-cell"], via: ["updateLabel"]' changes='Cart.items[0] → "fuel-cell", Cart.label "empty" → "1 items"' />
</HubRows>

- **The reaction's name** is its `name` option, else the function given to `autorun` (`autorun(function saveCart() { ... })`), else MobX's own, `Reaction@12` or `Autorun@12`. Give it a name, and the agent can search your code for it.
- **Only a reaction that wrote is named.** One that only read (an `observer` component, an `autorun` that logs) is not in `via`.
- **Each action has its own.** A reaction that writes only when the cart passes two items is named on that one action, and on no other.
- **An `autorun` that calls an action to write** is named, not the action it called: the write came through the reaction.
- **A reaction that wrote another store** is named too: `via` lists every reaction that had written by the time of the event, whichever store it wrote.
- **A reaction with a `delay`** runs on its own, later: its effect is the action of its own event, named by the reaction (`updateLabelLater`), and nothing else.

### One event or two {#chains}

MobX runs the adapter's watcher among your reactions, in an order of its own. What a reaction wrote before the watcher ran is in the action's event; what one wrote after it is an event of its own, right after, with the same action and every reaction that had written so far. A chain, where `updateBanner` replies to what `updateLabel` wrote:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="mobx/Cart" action='addItem  args: ["antenna"], via: ["updateLabel"]' changes='Cart.items[1] → "antenna", Cart.label "1 items" → "2 items"' />
<HubRow type="mobx/Cart" action='addItem  args: ["antenna"], via: ["updateLabel", "updateBanner"]' changes='Cart.banner "" → "Cart: 2 items"' />
</HubRows>

Read together, the two say what the screen says: one click, the label, then the banner. `via` lists each reaction once, in the order they first wrote.

## When a reaction throws {#errors}

MobX catches it and prints it, and the reaction's writes never happen. The adapter reports it as an event of its own, `error/mobx reaction`, with the reaction's name: [What a reaction threw](/libraries/mobx/what-the-agent-reads#reaction-errors). A total that never changed, with the error beside the action that should have changed it, is how [an agent found its bug](/libraries/mobx/what-the-agent-reads#reaction-errors).

<p class="next">Next <a href="/libraries/mobx/stores">Root stores, labels and endings</a></p>
