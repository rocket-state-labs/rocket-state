---
title: What the agent reads of a Legend-State observable
description: The value under its label, every change with the paths it changed, one event per set or per batch, computeds, lazy observables, functions, promises and nested observables, as the MCP server returns them.
---

# Changes, values and labels

<p class="lede">Your agent reads an observable the way you would read it in a debugger, without a screen: what it holds, which change came next, and exactly which paths that change touched. Every example on this page is what the server returned for a real observable.</p>

## The value, under its label {#state}

The label you give the adapter, `identify`, is the observable's name in the session. `get_state` returns what the observable holds under it, beside every other observable, store and pod of the app, and `status` lists the label with its source, `legend`:

<HubResult tool="get_state" open="state" result='{"cursor":"14156791812-14156791811010","state":{"Shop":{"cart":{"items":["{object with 2 keys}","{object with 2 keys}"]},"user":"Edsger"},"ItemCount":3,"Cart":{"items":[{"id":9,"qty":1},{"id":7,"qty":2}]}}}'>
<template #Shop>What <code>shop$.peek()</code> returns, under its label. Deeper than the result's depth, an object is shown by its size; <code>depth</code> or a <code>path</code> opens it.</template>
<template #ItemCount>A <code>computed()</code>, reported by its value.</template>
<template #Cart>A child, <code>shop$.cart</code>, reported under a label of its own.</template>
</HubResult>

- **A path reads as code writes it**: `Shop.cart.items[0].qty`. `get_state` takes one back, `{ path: "Shop.cart" }`, and `paths` for several at once.
- **The observable is shown as soon as it is connected.** Its first event is what it holds then, and changes the whole label. A session that starts later is told at once what every connected observable holds.
- **It is read with `peek()`**, which tracks nothing: reporting never makes a component, a `computed()` or an `observe()` depend on the whole observable.
- **A large value still fits.** Every result that returns state or events has a budget: long lists and strings are cut and say by how much, a value too deep is shown less deep, and one too large comes back as an outline of its labels. `find_in_state` finds a key or a value anywhere in it.

## Every change, with what it changed {#changes}

A change anywhere inside the observable is an event of its label, `legend/<label>`, with the paths it changed, worked out by the server from the value before and after:

<HubResult tool="wait_for_event" call='since: "…", detail: "changes"' open="events.0" result='{"events":[{"id":14156791811002,"msSinceSessionStart":40,"type":"legend/Shop","changes":[{"path":"Shop.cart.items[0].qty","before":1,"after":2}]}],"cursor":"14156791812-14156791811002","timedOut":false}'>
<template #id>The server's number for the event. Events are numbered in the order they arrived.</template>
<template #type>The source and the label: <code>shop$.cart.items[0].qty.set(2)</code> is a change of <code>Shop</code>.</template>
<template #changes>Each path that holds another value, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

- **Without `detail: "changes"`**, a list names the paths that changed (`changed`) and leaves the values out, which is shorter. Beyond twenty paths, `moreChanges` counts the rest.
- **A list whose items can be told apart** (by an `id` or a `key`, or primitives by value) is compared item by item once one has moved. `shop$.cart.items.unshift({ id: 9, qty: 1 })` is one change, not a change at every position:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="legend/Shop" flag="inserted" changes="Shop.cart.items[0] → { id: 9, qty: 1 }" />
</HubRows>

- **A key that was deleted** (`shop$.cart.total.delete()`) has a value before and none after:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="legend/Shop" changes="Shop.cart.total 24 →" note="gone" />
</HubRows>

- **The array methods of an observable list** (`push`, `splice`, `unshift`, a `set` at an index) each report what they did, as any write does.
- **The agent filters by what it expects.** `wait_for_event` and `list_events` take `label: "Shop"` (the label, exactly), `path: "Shop.cart"`, `source: "legend"`, and `except` for each: [Filters](/agent/loop#filters).

## Once per set, once per batch {#batch}

Legend-State tells a listener once for each `set()`, and once for a whole `batch()`. The adapter reports each time it is told, with what the observable holds then:

<HubCompare before="Two writes" after="Two writes in batch()">
<template #before>
<HubRow type="legend/Shop" changes='Shop.user "Grace" → "Edsger"' />
<HubRow type="legend/Shop" changes="Shop.cart.total 20 → 24" />
</template>
<template #after>
<HubRow type="legend/Shop" changes='Shop.cart.total 12 → 20, Shop.user "Ada" → "Grace"' />
</template>
</HubCompare>

The writes between `beginBatch()` and `endBatch()` are one event too. A batch is how you tell the agent that several writes are one step: the event lists every path they changed, as the batch left them.

## A write that changes nothing {#nothing-changed}

A `set()` that leaves the value as it was (`shop$.user.set('Edsger')` while the user is Edsger) is no change to Legend-State, which tells no listener, so there is no event:

<HubResult tool="list_events" call='since: "…"' result='{"events":[],"cursor":"14156791812-14156791811007"}' />

No event after a click, with the app connected, means the click wrote nothing new: the handler never ran, or wrote the value already there. `status` says whether the app is connected, so the agent tells the two apart.

## No action, and whose change it was {#no-action}

Legend-State changes a value by writing it, and names no action, so an event carries none: the agent finds the code by the paths it changed, as you would. What it does say is where loaded data came from. A change the app made has no `origin`; data a persistence plugin loaded from the device has `persist`, and data from the server has `sync`:

<HubRows tool="list_events" call='label: "Todos", detail: "changes"'>
<HubRow type="legend/Todos" changes="Todos → { items: [] }" note="connected" />
<HubRow type="legend/Todos" origin="persist" changes='Todos.items[0] → "Check the fuel"' />
<HubRow type="legend/Todos" origin="sync" changes='Todos.items[1] → "Fold the panels"' />
<HubRow type="legend/Todos" changes='Todos.items[2] → "Pack the antenna"' />
<HubRow type="legend/Todos" origin="sync" changes='Todos.items[3] → "Check the seals"' />
</HubRows>

Version 3 says so by itself; versions 1.10.0 to 2.x when you hand over `loadingState`. [Where a change came from](/libraries/legend-state/origins).

## Values JSON cannot hold {#tags}

A `Map`, a `Set`, a `Date` and a function are written down with a tag, so the agent reads what they hold:

<HubResult tool="get_state" call='path: "Order"' open="state" result='{"cursor":"14156791812-14156791811008","path":"Order","state":{"placedAt":{"__type":"Date","value":"1970-01-01T00:00:00.000Z"},"prices":{"__type":"Map","value":[["tea",2]]},"tags":{"__type":"Set","value":["new"]},"summarise":{"__type":"Function","value":"summarise"}}}'>
<template #prices>A <code>Map</code> as its entries. <code>prices$.set('coffee', 3)</code> and <code>delete()</code> are changes, reported as any other.</template>
<template #tags>A <code>Set</code> as its values, and its <code>add()</code> and <code>delete()</code> as changes.</template>
<template #summarise>A function, by its name.</template>
</HubResult>

An `Error`, a promise, `undefined` and a value that contains itself have tags of their own: [Values JSON cannot hold](/agent/events#tags).

## Computeds, and a child under its own label {#computed}

A `computed()` is an observable: report it, and the agent reads its value, reported again each time what it reads changes. A child (`shop$.cart`) can be reported under a label of its own too, beside its parent. One write, three labels:

<HubRows tool="wait_for_event" call='detail: "changes"' caption="shop$.cart.items[0].qty.set(3), with Shop, its child Cart and the computed ItemCount reported.">
<HubRow type="legend/Cart" changes="Cart.items[0].qty 1 → 3" />
<HubRow type="legend/Shop" changes="Shop.cart.items[0].qty 1 → 3" />
<HubRow type="legend/ItemCount" changes="ItemCount 3 → 5" />
</HubRows>

```ts
import { computed, observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ cart: { items: [{ id: 7, qty: 1 }] }, user: 'Ada' });

export const itemCount$ = computed(() =>
  shop$.cart.items.get().reduce((count, item) => count + item.qty, 0),
);

reportLegendObservable(shop$, { identify: 'Shop' });
reportLegendObservable(shop$.cart, { identify: 'Cart' });
reportLegendObservable(itemCount$, { identify: 'ItemCount' });
```

- **The order is Legend-State's**: it tells the listener of a child before the listener of its parent, so the child's event comes first.
- **A computed is reported when its value changes**, not every time it runs. One that returns a new object every time is reported every time.
- **A computed is a derived value the agent can compare with the screen**: the total the cart shows, whether checkout is allowed.

## Lazy observables {#lazy}

Listening activates a lazy observable, as any listener does, and the adapter listens from the moment it is connected, whether or not a session is on:

| The observable | As it is connected |
| :-- | :-- |
| A `computed()` | Runs, and keeps running while it is reported |
| Version 3: one made of a function, `observable(() => ...)` | Runs the function |
| Version 3: `linked({ get })` | Calls `get`: reported as `{ "__type": "Undefined" }`, then by what `get` returned |
| Version 3: `synced({ get })` | Starts loading, and goes on syncing while it is reported, its realtime subscription included, after the app's last observer of it is gone |

The function `reportLegendObservable()` returned ends the listener, and with it what the listener kept active. Leave an observable out of the report while it should stay asleep, or report it in development only: [Out of your production build](/libraries/legend-state/setup#production).

## Functions and promises inside an observable {#functions}

**A function inside a version 3 observable** is a computed child. Until something reads it, it is a function, and reported as one; once read, it is reported by its value:

<HubRows tool="wait_for_event" call='detail: "changes"' caption="total: () => priced$.price.get() * priced$.quantity.get(), read once by the app, then quantity set to 4.">
<HubRow type="legend/Priced" changes='Priced.total { __type: "Function" } → 6' />
<HubRow type="legend/Priced" changes="Priced.quantity 3 → 4, Priced.total 6 → 8" />
</HubRows>

**A promise** is reported as what it settles to, with some differences between versions:

| Where the promise is | Version 3 | Version 2 | Version 1 |
| :-- | :-- | :-- | :-- |
| The observable itself, `observable(fetchUser())` | By its value, once it settles | By its value, once it settles | By its value, once it settles |
| Inside it, `{ user: fetchUser() }` | By its value, once something reads it | By its value, as soon as it settles | As the promise Legend-State keeps there, `{ "__type": "Promise" }` |

## An observable placed inside another {#nested-observables}

In version 3, an observable placed inside another is linked to it, and reported by its value: `observable({ prices: prices$ })` shows `prices` as `prices$` holds it, and changes with it.

In versions 1 and 2 it stays there as the observable itself, linked to nothing: `get()` returns it, and a change of it is no change of the outer one. While it is there, the report shows no value of it:

| Placed inside, in versions 1 and 2 | The outer observable is reported as |
| :-- | :-- |
| An observable of an object or a list | `{ "__type": "Unserializable" }`, until it holds plain data again |
| An observable of a primitive | Legend-State's own object, its `_node` (and from 1.4.0 its bound methods), not the value |
| A `computed()`, before 1.9.0 | `{ "__type": "Unserializable" }`. From 1.9.0, by its value |

Report the inner observable under a label of its own. A child's `set(prices$)` and `assign()` store the value, not the observable, and are reported by their value in every version.

## An error Legend-State throws {#errors}

A write Legend-State refuses (a `set()` into a frozen object throws a `TypeError`) reaches your app as it would without the adapter, and changes nothing, so nothing is reported. To tell the agent what threw and nothing caught: [`reportErrors()`](/agent/errors#reporterrors). A save that fails is another matter: Legend-State keeps it in the sync state, which the agent reads. [The sync state](/libraries/legend-state/sync-state#error).

<p class="next">Next <a href="/libraries/legend-state/origins">Where a change came from</a></p>
