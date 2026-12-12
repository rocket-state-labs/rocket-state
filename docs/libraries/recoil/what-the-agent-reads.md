---
title: What the agent reads of Recoil's atoms
description: Each atom under its key, every change a transaction made, a reset, an atom that is loading or failed, what an atom effect set and a snapshot restored, as the MCP server returns them.
---

# Atoms, changes and effects

<p class="lede">Your agent reads a <code>&lt;RecoilRoot&gt;</code> as Recoil keeps it: each atom by its key, and every change a transaction made to it, whatever made the transaction, a setter, a reset, an atom effect or a snapshot. Every example on this page is what the server returned for a real root.</p>

## The state, under its keys {#state}

Each atom is a label of its own, its key. `get_state` returns every one of them, beside the stores of any other library and Rocket State's pods, and `status` lists each label with its source, `recoil`:

<HubResult tool="get_state" open="state" result='{"cursor":"37025823127-37025823126005","state":{"cart":{"items":["fuel-cell"]},"coupon":null,"cartTotal":40}}'>
<template #cart>An atom, by its key, as Recoil holds it.</template>
<template #coupon>An atom holding <code>null</code> is shown with it.</template>
<template #cartTotal>A selector a component reads, with <code>selectors</code>: <a href="/libraries/recoil/selectors">Selectors</a>.</template>
</HubResult>

- **A path reads as code writes it**: `cart.items[0]`. `get_state` takes one back, `{ path: "cart.items" }`, and `paths` for several at once.
- **An atom is shown once it has been read.** Recoil knows of an atom from the first time something reads or sets it, and so does the reporter: an atom no component has read yet is not in the state.
- **A session that starts later** is told at once what every atom holds, even one set while no session was on.
- **Values JSON cannot hold arrive tagged**: a `Set` is `{ "__type": "Set", "value": ["new"] }`, and so are a `Map`, a `Date`, a function, a promise and an `Error`. [The tags](/reference/mcp#mcp).
- **A large state still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more), and `find_in_state` finds a key or a value in every label at once.

## Every transaction, one event per atom {#transactions}

Recoil changes state in transactions, and the reporter is told of each. Every atom a transaction changed is an event, `recoil/<key>`, with what changed in it. A coupon applied, with `selectors` on:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 50'>
<HubRow type="recoil/coupon" changes='coupon null → "ORBIT10"' />
<HubRow type="recoil/cartTotal" changes="cartTotal 40 → 36" />
</HubRows>

- **Once per change.** An atom is reported when the value it holds is another than the one reported last.
- **A transaction that sets two atoms is two events**, in the order it set them (`useRecoilTransaction_UNSTABLE`, from Recoil 0.4.0).
- **A reset is a change like any other**: the atom is reported with its default, as `useResetRecoilState` or `reset()` put it back.
- **The server works out what changed**, path by path, from the value before and after: a list whose items can be told apart (by an `id` or a `key`) is compared item by item.

## An atom first read later {#first-read}

Recoil says nothing when an atom is first read: a member of a family made as the app runs, an atom a component that mounted later reads. Such an atom is reported **at the next transaction**, whatever that transaction changes. A beta flag read by a panel that opened after the reporter mounted, then a click on the cart:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="recoil/count" changes="count 0 → 1" />
<HubRow type="recoil/betaFlag" changes="betaFlag → false" note="new" />
</HubRows>

An atom first **set** is reported at that change: setting it is a transaction.

## Loading and failed atoms {#loading}

An atom whose default is a promise is loading until the promise settles. It is reported as the promise, which the session writes as a tag, and again with its value, or its error, when it settles: Recoil makes a transaction of that.

<HubResult tool="get_state" open="state" result='{"cursor":"36522208108-36522208107002","state":{"orders":{"__type":"Promise"},"stock":{"__type":"Error","value":"Error: Catalogue offline"}}}'>
<template #orders>Loading: a promise, with nothing to show of what it will hold.</template>
<template #stock>An atom whose default is a failed loadable: its error's name and message, never its stack.</template>
</HubResult>

When the orders arrive:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="recoil/orders" changes='orders { __type: "Promise" } → ["A1", "B2"]' />
</HubRows>

A session that starts while an atom is still loading is told it is a promise. How the versions differ (an error loadable as a default came in Recoil 0.7.0): [Tested releases](/libraries/recoil/releases#by-version).

## An atom whose default is a selector {#default-selector}

An atom made with another atom or a selector as its default holds Recoil's `DefaultValue` until it is set: its value is then the selector's, which the reporter will not run to know. So it is reported **once it is set**. When it is reset, it goes back to following its selector, and the server keeps the value it was last set to. Before Recoil 0.3.0, every member of an `atomFamily` is such an atom: Recoil made each member's default a selector.

## Atom effects {#atom-effects}

An atom effect writes the atom with `setSelf`, and what it writes is reported as any change is. Two effects, one that restores a saved theme as the atom is first read, and one that pushes a live exchange rate:

```ts
import { atom, type AtomEffect } from 'recoil';

declare function subscribeToRates(onRate: (rate: number) => void): () => void;

const restoreTheme: AtomEffect<string> = ({ setSelf, onSet }) => {
  setSelf(localStorage.getItem('theme') ?? 'light');
  onSet((theme) => localStorage.setItem('theme', theme));
};

const liveRate: AtomEffect<number> = ({ setSelf }) => subscribeToRates((rate) => setSelf(rate));

export const themeState = atom({ key: 'theme', default: 'light', effects: [restoreTheme] });
export const rateState = atom({ key: 'exchangeRate', default: 1, effects: [liveRate] });
```

<HubRows tool="list_events" call='detail: "changes"' caption="The theme connected as the effect restored it, &quot;dark&quot;. The rate came later, in a transaction of its own.">
<HubRow type="recoil/theme" changes='theme → "dark"' note="new" />
<HubRow type="recoil/exchangeRate" changes="exchangeRate 1 → 1.08" />
</HubRows>

- **What an effect sets as the atom is first read** is the value the atom connects with: one event, with no default before it.
- **What an effect sets later** (a subscription, storage read in a promise, as `AsyncStorage` is) is a transaction, reported as it lands. When a restore never comes, the atom stays at its default and no event follows: the agent can tell "never restored" from "restored, then overwritten".
- **`onSet` runs as before.** The reporter only reads what the transaction left.
- **The event does not say an effect made it**: Recoil names no cause for a change. The agent knows by what it did: nothing in the app was clicked.

The replay on the first page is an agent finding an effect that saves under one key and loads another: [A setting the reload lost](/libraries/recoil/#effect-reload).

## A snapshot restored {#snapshots}

`useGotoRecoilSnapshot()` puts the root back to a snapshot: every atom it changes is a transaction's change, reported as any other. An undo that took the fuel cell back out:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="recoil/cart" changes='cart.items[0] "fuel-cell" → removed' />
</HubRows>

## No action, no origin {#no-action}

Recoil names no action for a change and keeps no record of which component set an atom, so the events carry neither `action` nor `origin`: an agent reads what changed, and finds the code by the key, as you would by searching for `useSetRecoilState(cartState)`. What an agent does read is the order: every atom of one transaction arrives together, after the click that made it.

Recoil keeps a selector that threw as its error, and the reporter shows it so (a value tagged `Error`). An error thrown anywhere else, in a handler or an effect, is not a change of state: [`reportErrors()`](/reference/adapters#reporterrors) reports what nothing catches.

<p class="next">Next <a href="/libraries/recoil/selectors">Selectors, read without running them</a></p>
