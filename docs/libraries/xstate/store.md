---
title: Stores and atoms of XState Store, read by your agent
description: Report a store or an atom of @xstate/store to the MCP server - its context, every event it is sent, atoms computed or not, and the persist and undoRedo extensions - with what each looks like to the agent.
---

# Stores and atoms of XState Store

<p class="lede">A store of `@xstate/store` is an actor of one state: a context and the events that change it. Your agent reads it the way it reads a machine: the context under a label, every event the store was sent, what each one changed, and the atoms you derive from it.</p>

## `reportXStateStore()` {#reportxstatestore}

Hand it the store and a label. It returns the function that ends the report:

```ts
import { createStore } from '@xstate/store';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

export const cart = createStore({
  context: { items: [] as string[], coupon: null as string | null },
  on: {
    add: (context, event: { item: string }) => ({ ...context, items: [...context.items, event.item] }),
    applyCoupon: (context, event: { code: string }) => ({ ...context, coupon: event.code }),
    refresh: (context) => context,
  },
});

export const stopReporting = reportXStateStore(cart, { identify: 'Cart' });
```

What the agent reads of it, under its label: the store's `status` and `context`, with `output` and `error` when it has them.

<HubResult tool="get_state" call='path: "Cart"' open="state" result='{"cursor":"30304970399-30304970398001","path":"Cart","state":{"status":"active","context":{"items":[],"coupon":null}}}'>
<template #context>The context, as the store holds it.</template>
</HubResult>

Its events are `xstateStore/<label>`: a store is not a machine, and the agent can tell the two apart by the source.

## Every event it is sent {#events}

Each event the store is sent is one event of the session, with the event as its action, whether you sent it with `store.send()` or `store.trigger`:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstateStore/Cart" action='{ item: "tea", type: "add" }' changes='Cart.context.items[0] → "tea"' />
<HubRow type="xstateStore/Cart" action='{ type: "refresh" }' />
<HubRow type="xstateStore/Cart" action='{ type: "remove", item: "tea" }' />
</HubRows>

- **An event that changed nothing is reported**: `refresh` returned the context it was given. So is an event of a type no transition handles: `remove`, which the store ignores without a word. Both are often the answer to "why did nothing happen?".
- **The fields are in the order the event has them.** `store.trigger.add({ item })` makes `{ item, type }`; `store.send({ type, item })` keeps its own order.
- **`enqueue.trigger` is one event.** A transition that triggers others is reported once, as the event that started them, with everything they changed:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstateStore/Cart" action='{ type: "addTwo" }' changes='Cart.context.items[1] → "tea", Cart.context.items[2] → "milk"' />
</HubRows>

- **What a store emits is not an event of the session**, nor an effect it runs (`enqueue.emit`, `enqueue.effect`, `store.on`): they are for listeners, and change nothing. To show the agent one, call [`broadcast()`](/agent/broadcast) where you listen.
- **A send that a transition or a schema refused by throwing** reaches your app, and is not reported: the store is not told of it, and the state is as it was. [`reportErrors()`](/agent/errors#reporterrors) reports what nothing catches.
- **Before XState Store 2.2.0**, a store has no inspection API: each change is reported after it is made, with no action. [Tested releases](/libraries/xstate/releases#by-version).

## Atoms {#atoms}

An atom is a value of its own, and is reported the same way: hand it to `reportXStateStore()`. It shows what `get()` returns, and each change is reported with no action, since an atom has no events:

```ts
import { createAtom, createStore } from '@xstate/store';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

const cart = createStore({
  context: { items: [] as string[] },
  on: { add: (context, event: { item: string }) => ({ items: [...context.items, event.item] }) },
});

export const theme = createAtom<'dark' | 'light'>('dark');

reportXStateStore(cart, { identify: 'Cart' });
reportXStateStore(cart.select((context) => context.items.length), { identify: 'Cart size' });
reportXStateStore(theme, { identify: 'Theme' });
```

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstateStore/Cart size" changes="Cart size 3 → 4" />
<HubRow type="xstateStore/Cart" action='{ item: "milk", type: "add" }' changes='Cart.context.items[3] → "milk"' />
<HubRow type="xstateStore/Theme" changes='Theme "dark" → "light"' />
</HubRows>

| Atom | What is shown |
| :-- | :-- |
| `createAtom(value)` | Its value |
| `createAtom(() => ...)`, a computed atom | Its value, computed once a session reads it |
| `store.select((context) => ...)` | What the selector picks of the store |
| `createAsyncAtom(load)` | `{ status: "pending" }`, then `{ status: "done", data }` or `{ status: "error", error }` |

- **A computed atom is not computed for the report while no session is on.** The adapter subscribes to an atom only once a session first reads it, because a subscription makes a computed atom compute.
- **A computed atom that makes a new object each time** is reported each time it computes, as a new value: give `select` the part that matters.
- **A report that changed nothing is counted, not kept.** A report of an atom, or of a store before XState Store 2.2.0, has no action, so one whose value did not change is no event: `status` counts it in `unchangedReportsNotStored`. A store from 2.2.0 reports every event it is sent, as its action, even one that changed nothing.

## Extensions {#extensions}

`store.with(extension)` makes a new store: report that one, the store your app uses.

**`undoRedo`** keeps the history in the snapshot beside the context (`past` and `future`, or `events` and `undoStack`), and the history grows with every change. It is left out of what is shown; `undo` and `redo` are events like any other, and what they changed is reported. The history is still given to [`select`](/libraries/xstate/options#store-select), for when the agent needs it.

### `persist` {#persist}

A store the `persist` extension made shows whether it is hydrated yet, and its hydration is an event of its own, from `persist`:

```ts
import { createStore } from '@xstate/store';
import { persist } from '@xstate/store/persist';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

export const savedCart = createStore({
  context: { items: [] as string[] },
  on: { add: (context, event: { item: string }) => ({ items: [...context.items, event.item] }) },
}).with(persist({ name: 'cart' }));

reportXStateStore(savedCart, { identify: 'Saved cart' });
```

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstateStore/Saved cart" action='{ type: "__persist.rehydrate" }' changes='Saved cart.context.items[0] → "fuel-cell", Saved cart.hydrated false → true' origin="persist" />
</HubRows>

- **`hydrated`** is `false` until the stored state is read back, then `true`: a screen that shows an empty cart before it is hydrated reads as such.
- **The hydration's action is its type alone.** The event carries the stored text as it was saved, which is not shown; what it put back is in the changes.
- **The extension's own fields are not shown**: what it keeps under symbols, and its lists of events.

## In React {#react}

`@xstate/store`'s React hooks (`@xstate/store-react` from XState Store 4, `@xstate/store/react` before) read the very stores and atoms you report: report each where it is made, once, as above. A store made inside a component, one per instance, is reported in an effect, whose cleanup ends the report:

```tsx
import React, { useEffect, useState } from 'react';
import { createStore } from '@xstate/store';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

function createDraft() {
  return createStore({
    context: { text: '' },
    on: { typed: (_context, event: { text: string }) => ({ text: event.text }) },
  });
}

export function ReviewForm() {
  const [draft] = useState(createDraft);
  useEffect(() => reportXStateStore(draft, { identify: 'Review draft' }), [draft]);
  return <textarea onChange={(event) => draft.trigger.typed({ text: event.target.value })} />;
}
```

Several instances at once under one label show the one that changed last: give each its own label, as [Actors, labels and React](/libraries/xstate/actors#several) says.

<p class="next">Next <a href="/libraries/xstate/actors">Actors, labels and React</a></p>
