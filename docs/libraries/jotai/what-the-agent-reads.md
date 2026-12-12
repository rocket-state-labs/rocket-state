---
title: What the agent reads of Jotai atoms
description: One label per atom, what each holds, every change as an event, derived atoms, a write that changed nothing, a read that throws and the order of events, as the MCP server returns them.
---

# Atoms, labels and changes

<p class="lede">Your agent reads your atoms the way you would watch them in a debugger: what each one holds now, and every change, in the order the store made them. Every example on this page is what the server returned for real atoms.</p>

## One label per atom {#state}

Each atom you report is a label of its own: the key you gave it, `Cart` for `{ Cart: cartAtom }`. `get_state` returns what each holds under its label, beside every other store and pod of the app:

<HubResult tool="get_state" open="state" result='{"cursor":"12513951807-12513951806002","state":{"Cart":[],"Total":0}}'>
<template #Cart>What the store holds for <code>cartAtom</code>, as <code>store.get(cartAtom)</code> returns it.</template>
<template #Total>A derived atom: its value is state too, read from the store.</template>
</HubResult>

- **A path starts with the label**: `Cart[0]`, `Session.user`. `get_state` takes one back, `{ path: "Session.user" }`, and `paths` for several at once.
- **`status` lists every label** with its source, `jotai`, how many events it has, and how long since it changed.
- **Every atom is shown as soon as it is connected.** Its first event is what it holds then, and changes the whole label. A session that starts later is told at once what every atom holds.
- **A large value still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more): long lists and strings are cut and say by how much, and `find_in_state` finds a key or a value anywhere. [Results that fit](/agent/loop#sizes).

## Why you list the atoms {#why-list}

An atom is a small object of your code: it holds no value and has no name. The value lives in the store, which keeps it out of sight, and Jotai's public store (`get`, `set` and `sub`) has no way to list what it holds. Jotai's ways to list atoms are for development builds or are its own internals, and have changed shape from one release to another. So the adapter reads only the atoms you hand it, through the store's public methods, and every release from 2.0.0 works the same.

What you get for the one line: **a name the agent can say**. `Cart` and `Total` mean something in a prompt and in a path; `atom12` would not. And you choose what the agent sees. An atom you do not list costs nothing and is never read.

## Every change, an event {#changes}

The adapter subscribes to each atom in the store. When the store says an atom changed, and it holds something else than at its last report, that is an event, `jotai/<label>`, with the write that made it. One click on *Add to cart*, which writes `AddToCart`:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 50'>
<HubRow type="jotai/Cart" action='{ type: "AddToCart", args: ["fuel-cell"] }' changes='Cart[0] → "fuel-cell"' />
<HubRow type="jotai/Total" action='{ type: "AddToCart", args: ["fuel-cell"] }' changes="Total 0 → 40" />
</HubRows>

- **One write, every atom it changed**, each an event of its own, each with the same action. How a write is named, and what of its arguments is kept: [The write that made a change](/libraries/jotai/actions).
- **The server works out what changed**, path by path. Without `detail: "changes"` a list names the paths (`changed`) and leaves the values out, which is shorter. Beyond twenty paths, `moreChanges` counts the rest.
- **A list whose items can be told apart** (by an `id` or a `key`, or primitives by value) is compared item by item once one has moved: an item added at the front is one change, `"inserted": true`. [Lists](/agent/events#lists).
- **The agent filters by what it expects**: `label: "Cart"`, `action: "AddToCart"`, `path: "Cart"`, and `except` for each.

## Derived atoms {#derived}

A derived atom is reported like any other: what its read returns is its value, and when what it reads changes, its new value is an event, with the write that changed what it reads. Above, `Total` changed because `AddToCart` wrote `Cart`.

- **A read that returns a new object every time** is not a change: the adapter compares what the store holds, and the server compares the content. `atom((get) => ({ price: get(priceAtom) }))` is reported once as it is connected, and once each time `priceAtom` changes.
- **Reporting a derived atom mounts it, and what it reads.** Its dependencies stay mounted until the report ends, as under a component that uses it. [Mounting](/libraries/jotai/mounting#on-mount).
- **A value the screen computes in a component** is not an atom. Make it a derived atom, and report that: it is often what the agent should compare the screen with.

## A write that changed nothing {#nothing-changed}

Jotai tells a store's listeners only of an atom whose value changed, so a write that leaves every atom as it was is no event. Here the cart is set to the very array it holds, and the agent waits:

<HubResult tool="wait_for_event" call='since: "12513951807-12513951806004", timeoutMs: 800' result='{"events":[],"cursor":"12513951807-12513951806004","timedOut":true}'>
<template #events>Nothing: no atom you report holds anything new.</template>
<template #timedOut>The wait ended on its timeout, not on an event.</template>
</HubResult>

With the app connected (`status` says whether), no event after an action means the action changed no atom you report: it never reached the store, wrote an atom you do not report, or wrote the same value.

## A read that throws {#read-throws}

A derived atom whose read throws holds the error, and is reported as what it threw. Adding the mystery crate, which has no price, breaks `Total`:

<HubResult tool="wait_for_event" call='since: "12513951807-12513951806004", detail: "changes", settleMs: 50' open="events.1" result='{"events":[{"id":12513951806005,"msSinceSessionStart":928,"type":"jotai/Cart","action":{"type":"AddToCart","args":["mystery-crate"]},"changes":[{"path":"Cart[1]","after":"mystery-crate"}]},{"id":12513951806006,"msSinceSessionStart":928,"type":"jotai/Total","action":{"type":"AddToCart","args":["mystery-crate"]},"changes":[{"path":"Total","before":40,"after":{"__type":"Error","value":"TypeError: Cannot read properties of undefined (reading &apos;amount&apos;)"}}]}],"cursor":"12513951807-12513951806006","timedOut":false}'>
<template #action>The write that made the read fail: it added the crate.</template>
<template #changes><code>Total</code> was 40, and is now the error its read threw: its name and message, never its stack.</template>
</HubResult>

- **`get_state` shows it too**, `{ "__type": "Error", "value": "TypeError: ..." }` under `Total`, until a write makes the read work again.
- **Your app gets the very same error** where it reads the atom: the adapter only reads it.
- **It is a value, not an `error` event**: the event has no `error` field, so `error: true` does not find it. Look for the tag in the state, or filter by the label.
- **An atom whose value is an `Error`** (`atom(new Error('offline'))`) is shown the same way: it holds an error, it did not throw one.

## A write-only atom {#write-only}

`atom(null, write)` holds nothing, so it has no state to report: the types refuse it among the atoms, and it goes in `actions`, where it names its writes. Given anyway, without the types, it is reported as `null`, and keeps working.

## In the order the store made them {#order}

Events come in the order the store told its listeners, each with the state after it. When your own listener writes in reply to a write, its change is part of the write that woke it, and may be told first. A `store.sub` that keeps `Doubled` at twice `Count`, and a write of `Load` that sets `Count` to 1:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 80'>
<HubRow type="jotai/Doubled" action='{ type: "Load" }' changes="Doubled 0 → 2" />
<HubRow type="jotai/Count" action='{ type: "Load" }' changes="Count 0 → 1" />
</HubRows>

Both carry the write that started it. Reading which atom moved first: `msSinceSessionStart` gives each event's time, and the ids give their order.

## Values JSON cannot hold {#tags}

A value is written down at once, as JSON, so an atom that holds a `Map`, a `Set`, a `Date`, `undefined`, a function, an `Error` or a promise arrives tagged: `{ "__type": "Map", "value": [[1, "one"]] }`. [The tags](/agent/events#tags).

## No origin, no stack {#no-origin}

Jotai records which atom was written, never where from: the events carry no `origin`. The action names the atom your code wrote, and the agent finds the code by it, as you would.

<p class="next">Next <a href="/libraries/jotai/actions">The write that made a change</a></p>
