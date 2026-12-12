---
title: What the agent reads of a Valtio proxy
description: The proxy under its label, one event per turn of mutations, every path a turn changed deep inside objects and arrays, and why a Valtio change carries no action, as the MCP server returns them.
---

# Mutations, turns and changes

<p class="lede">You write to a Valtio proxy the way you write to any object. Your agent reads what those writes did: what the proxy holds, one event for each turn of mutations, and every path each turn changed, before and after. Every example on this page is what the server returned for a real proxy.</p>

## The state, under its label {#state}

The name you give the proxy, `identify`, is its label in the session. `get_state` returns the proxy's snapshot under it, beside every other store and pod of the app, and `status` lists the label with its source, `valtio`:

<HubResult tool="get_state" open="state" result='{"cursor":"465060847-465060846002","state":{"Cart":{"items":["fuel-cell"],"total":40}}}'>
<template #Cart>What <code>snapshot(cart)</code> returns, as plain data, under its label.</template>
</HubResult>

- **A path reads as code writes it**: `Cart.items[0]`. `get_state` takes one back, `{ path: "Cart.items" }`, and `paths` for several at once.
- **The proxy is shown as soon as it is reported.** Its first event is what it holds then, and changes the whole label. A session that starts later is told at once what every reported proxy holds by then.
- **A large state still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more): long lists and strings are cut and say by how much, a state too deep is shown less deep, and one too large comes back as an outline of its labels. `find_in_state` finds a key or a value anywhere in it.
- **Values JSON cannot hold arrive tagged**: a `Map`, a `Set`, a `Date`, a promise, an `Error`. What each of Valtio's own kinds of value becomes: [Getters, refs, Maps and Sets](/libraries/valtio/values).

## One turn, one event {#turns}

Valtio tells its subscribers of a change once, after the turn of mutations is over, and so does the adapter. Every write made in one turn (a click's handler, a promise's callback) is one event, with every path that turn changed:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="valtio/Cart" changes='Cart.items[0] → "fuel-cell", Cart.total 0 → 40' />
</HubRows>

`cart.items.push('fuel-cell')` sets an item and the length, and `cart.total += 40` a number: one event, as it is one render for every component that reads them with `useSnapshot()`. Writes made in turns of their own are events of their own, in the order they were made:

<HubRows tool="list_events" call='detail: "changes"' caption="The total raised in one turn, and brought back in the next.">
<HubRow type="valtio/Cart" changes="Cart.total 40 → 80" />
<HubRow type="valtio/Cart" changes="Cart.total 80 → 40" />
</HubRows>

- **The adapter waits for the end of the turn itself**, so one turn is one event however often Valtio calls it.
- **It reads Valtio's `snapshot()`**, the same immutable copy your components get, and never changes it: your `useSnapshot()` is handed the same snapshot it would have been.

## A turn that changed nothing {#nothing-changed}

Valtio tells nobody of a write that sets a value a property already holds, so it is no event. A turn whose writes cancel out (the total set to 99, then back to 40, before the turn ends) is reported, and the server does not store it: it changed nothing. `status` counts such reports under the label, so that the agent knows the proxy was written to:

```json
{
  "label": "Cart",
  "source": "valtio",
  "events": 4,
  "msSinceLastChange": 64,
  "unchangedRepeats": "Reported 1 more times with the same content since its last change, the last 0 s ago (not stored as events): a value made anew on every render, an unstable memo or dependency, reads like this"
}
```

No event after a click, with the app connected, means Valtio announced no change: the handler never ran, wrote values the state already held, or wrote where Valtio cannot see. [A write Valtio never saw, found step by step](/libraries/valtio/worked-session).

## Deep inside objects and arrays {#deep}

A proxy's nested objects and arrays are proxies too, and a write anywhere inside is a change of the label. The paths say where:

<HubRows tool="list_events" call='detail: "changes"' caption="A quantity changed, an item added at the front, a property deleted, an item spliced out: four turns.">
<HubRow type="valtio/Shop" changes="Shop.cart.items[0].qty 1 → 2" />
<HubRow type="valtio/Shop" changes='Shop.cart.items[0] → { id: 2, name: "Heat shield", qty: 1 }' note="inserted" />
<HubRow type="valtio/Shop" changes='Shop.note "gift" →' note="deleted" />
<HubRow type="valtio/Shop" changes='Shop.cart.items[1] { id: 1, name: "Fuel cell", qty: 2 } →' note="removed" />
</HubRows>

- **A list whose items can be told apart** (by an `id` or a `key`, or primitives by value) is compared item by item once one has moved: `unshift()` is one change, marked `"inserted": true`, not a change at every position.
- **`delete` leaves the path with no `after`**: the property is gone, which is not the same as `undefined`.
- **Without `detail: "changes"`**, a list names the paths that changed (`changed`) and leaves the values out, which is shorter. Beyond twenty paths, `moreChanges` counts the rest.

## One write, two paths {#shared}

A proxy put in a second place is the same proxy in both: Valtio does not copy it. A write through either path is a change of both, and the event names both, with the same value. When that was not meant, it is a bug the screen shows and cannot explain; here it is one event:

<HubRows tool="wait_for_event" call='settleMs: 300, detail: "changes"' caption="shop.editing = shop.products.find(...), then a name typed into the edit form.">
<HubRow type="valtio/Shop" changes='Shop.editing null → { id: 2, name: "Heat shield" }' />
<HubRow type="valtio/Shop" changes='Shop.products[1].name "Heat shield" → "Heat shield Mk II", Shop.editing.name "Heat shield" → "Heat shield Mk II"' />
</HubRows>

The agent finding it, and checking the fix: [the replay on the first page](/libraries/valtio/#shared-proxy).

## No action, no origin {#no-action}

Valtio has no actions: a change is a write to a property, and Valtio does not say which code made it. So an event of the adapter carries no `action` and no `origin`: it says which paths changed, and their values before and after. The agent finds the code by the paths, as you would, by searching for what writes them.

When you want the agent to know the intent as well, say it with [`broadcast()`](/agent/broadcast). It changes no state, and arrives in the list beside the change it announces:

```ts
import { proxy } from 'valtio';
import { broadcast } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: ['fuel-cell'], status: 'open' });

reportValtioProxy(cart, { identify: 'Cart' });

export function startCheckout() {
  broadcast('checkout started', { items: cart.items.length }, 'CheckoutButton');
  cart.status = 'paying';
}
```

<HubRows tool="wait_for_event" call='settleMs: 300, detail: "changes"'>
<HubRow type="broadcast/checkout started" origin="CheckoutButton" action="{ items: 1 }" />
<HubRow type="valtio/Cart" changes='Cart.status "open" → "paying"' />
</HubRows>

`broadcast()` sends nothing until a session is on, and an app that turns the session on behind a production check ships the function alone, which then does nothing.

<p class="next">Next <a href="/libraries/valtio/values">Getters, refs, Maps and Sets</a></p>
