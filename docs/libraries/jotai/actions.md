---
title: The write that made a Jotai change
description: How the adapter names the write behind each change of an atom - the store's set, the actions option, labels and debugLabel - what it keeps of the arguments, writes inside writes, and the changes that carry no action.
---

# The write that made a change

<p class="lede">Jotai has no actions, but every change starts with a write: an atom handed to <code>store.set</code> with its arguments. The adapter names that write on every atom it changed, so the agent reads <code>AddToCart</code> and <code>"fuel-cell"</code> beside the change, not only that the cart grew.</p>

## The write, from `store.set` {#store-set}

While atoms of a store are reported, the store's `set` is replaced by a wrapper that notes the write under way: the atom and what it was given. Each reported atom that changes while that call runs is reported with the write as its action, `{ type, args }`:

<HubResult tool="wait_for_event" call='since: "12513951807-12513951806002", detail: "changes", settleMs: 50' open="events.0" result='{"events":[{"id":12513951806003,"msSinceSessionStart":68,"type":"jotai/Cart","action":{"type":"AddToCart","args":["fuel-cell"]},"changes":[{"path":"Cart[0]","after":"fuel-cell"}]},{"id":12513951806004,"msSinceSessionStart":69,"type":"jotai/Total","action":{"type":"AddToCart","args":["fuel-cell"]},"changes":[{"path":"Total","before":0,"after":40}]}],"cursor":"12513951807-12513951806004","timedOut":false}'>
<template #action><code>type</code> names the atom given to <code>store.set</code>; <code>args</code> are the arguments given after it. <code>Total</code>, derived from the cart, has an event of its own with the same action.</template>
</HubResult>

- **React's hooks write the same way.** `useSetAtom` and `useAtom` call the store's `set`, and look it up at every call, so a component that rendered before the atoms were reported names its writes too.
- **One wrapper per store**, however many calls report its atoms; it is put back when the last of them ends. With no session on, it only passes the write on.
- **It changes nothing of the write.** The write runs as before, returns what it returned, and throws what it threw.
- **A store whose `set` cannot be replaced** (a frozen store) is reported with no actions. A wrapper another library puts on top later stays in place; the adapter's, under it, then only passes writes on.

## `actions` {#actions}

Name the atoms whose writes are actions, in the third argument. A write-only atom holds no state, so it has no label of its own, and this is where it gets its name. Without it, the write of `addToCartAtom` changes the cart and is named by nothing:

<HubCompare before="Without it" after="actions: { AddToCart: addToCartAtom }">
<template #before>
<HubRow type="jotai/Cart" changes='Cart[0] → "fuel-cell"' note="no action" />
<HubRow type="jotai/Total" changes="Total 0 → 40" note="no action" />
</template>
<template #after>
<HubRow type="jotai/Cart" action='{ type: "AddToCart", args: ["fuel-cell"] }' changes='Cart[0] → "fuel-cell"' />
<HubRow type="jotai/Total" action='{ type: "AddToCart", args: ["fuel-cell"] }' changes="Total 0 → 40" />
</template>
</HubCompare>

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const cartAtom = atom<string[]>([]);
const addToCartAtom = atom(null, (get, set, id: string) => {
  set(cartAtom, [...get(cartAtom), id]);
});
const clearCartAtom = atom(null, (_get, set) => {
  set(cartAtom, []);
});

reportJotaiAtoms(
  getDefaultStore(),
  { Cart: cartAtom },
  { actions: { AddToCart: addToCartAtom, ClearCart: clearCartAtom } },
);
```

Any atom that can be written may be named there: a write-only atom, a primitive atom, a derived atom with a write function, an `atomWithReducer`. An atom that can only be read is refused by the types.

## How a write is named {#names}

| The atom given to `store.set` | Its action's `type` |
| :-- | :-- |
| Named in `actions` of any call that reports the store | That name |
| Reported under a label | The label: `{ type: "Coupon" }` |
| Given a `debugLabel` | The `debugLabel`: `{ type: "resetCount" }` |
| None of these | No action at all |

Six writes, one after the other, as the agent read them:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 80'>
<HubRow type="jotai/Coupon" action='{ type: "Coupon" }' changes='Coupon null → "ORBIT10"' note="its label" />
<HubRow type="jotai/Count" action='{ type: "Count" }' changes="Count 0 → 1" note="an updater" />
<HubRow type="jotai/Counter" action='{ type: "Counter", args: [{ type: "add", by: 2 }] }' changes="Counter 0 → 2" note="atomWithReducer" />
<HubRow type="jotai/Count" action='{ type: "Apply", args: [2.4] }' changes="Count 1 → 3" note="in actions" />
<HubRow type="jotai/Count" action='{ type: "resetCount" }' changes="Count 3 → 0" note="debugLabel" />
<HubRow type="jotai/Count" changes="Count 0 → 9" note="no name" />
</HubRows>

```ts
import { atom, createStore } from 'jotai';
import { atomWithReducer } from 'jotai/utils';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const couponAtom = atom<string | null>(null);
const countAtom = atom(0);
const counterAtom = atomWithReducer(0, (count: number, action: { type: 'add'; by: number }) =>
  action.type === 'add' ? count + action.by : count,
);
const applyAtom = atom(null, (get, set, by: number, round: (value: number) => number) => {
  set(countAtom, round(get(countAtom) + by));
});
const resetCountAtom = atom(null, (_get, set) => set(countAtom, 0));
resetCountAtom.debugLabel = 'resetCount';
const unnamedAtom = atom(null, (_get, set) => set(countAtom, 9));

const store = createStore();
reportJotaiAtoms(
  store,
  { Coupon: couponAtom, Count: countAtom, Counter: counterAtom },
  { actions: { Apply: applyAtom } },
);

store.set(couponAtom, 'ORBIT10');
store.set(countAtom, (count) => count + 1);
store.set(counterAtom, { type: 'add', by: 2 });
store.set(applyAtom, 2.4, Math.round);
store.set(resetCountAtom);
store.set(unnamedAtom);
```

- **The writes Jotai makes itself are of atoms with no name**, so they carry no action: `unwrap()` refreshing as its promise settles is one. An `atom12` would name nothing.
- **A `debugLabel` that Jotai's Babel or SWC plugin adds** names writes too, wherever the plugin runs.
- **Two calls of one store** name a write by the `actions` and labels of both: a write-only atom named in one call names its writes on the atoms of the other, families included.

## What is kept of the arguments {#args}

`args` are what was given to `store.set` after the atom, in their order, with two left out because they say nothing:

- **A function** (an updater, `(count) => count + 1`, or a callback the write function takes) would be written as an empty tag: it is left out.
- **The one argument of a reported atom that is now its value** repeats what the change shows: `store.set(couponAtom, 'ORBIT10')` is `{ type: "Coupon" }`, and the change says `null → "ORBIT10"`. An argument that is not the value it holds after (a write function that adds it, an `atomWithReducer`'s action) is kept.
- **Nothing left**, no `args`: `{ type: "Count" }`.

The arguments are written down as the state is, with the same redaction by key name. A secret passed on its own, not under a key, is sent as it is: [pass it in an object](/libraries/jotai/privacy-and-cost#arguments).

## Writes inside writes {#nested}

A write made while another runs is part of the outer one: the changes it makes carry the outer write's action. That holds for a write function that calls `store.set` itself, and for a listener of yours (`store.sub`) that writes as it hears of a change: in the list below, `Doubled`, which a listener keeps at twice `Count`, changes with the action `Load`. [In the order the store made them](/libraries/jotai/what-the-agent-reads#order).

## Changes no write is named for {#no-action}

The action is attached only to a change reported while the `store.set` call runs. What changes later, or through another door, is reported with no action:

| What changed it | What the agent reads |
| :-- | :-- |
| A write function, after it awaits | The change, no action |
| An atom's `onMount` | The change, no action. [Mounting](/libraries/jotai/mounting#on-mount) |
| A promise that settles | The value it resolved to, no action. [Async atoms](/libraries/jotai/async) |
| An extension that writes from inside the store (an effect, an observable, a query) | The change, no action |

A write function that sets `Count` to 1, awaits, then sets it to 2. The first change carries `Load`; the second does not, and the listener's write that it woke is now a write of its own, named by its label:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 80'>
<HubRow type="jotai/Doubled" action='{ type: "Load" }' changes="Doubled 0 → 2" />
<HubRow type="jotai/Count" action='{ type: "Load" }' changes="Count 0 → 1" />
<HubRow type="jotai/Doubled" action='{ type: "Doubled" }' changes="Doubled 2 → 4" note="after the await" />
<HubRow type="jotai/Count" changes="Count 1 → 2" note="after the await" />
</HubRows>

A change with no action is never put down to the last write: the agent reads it as a change no write of yours made at that moment, which is often the answer. The order and `msSinceSessionStart` say when it came.

## A write that throws {#throws}

The error reaches the code that called `store.set`, as before. What the write changed before it threw is reported with its action. A checkout that empties the cart, then fails:

<HubResult tool="wait_for_event" call='detail: "changes", settleMs: 50' open="events.0" result='{"events":[{"id":2670637549002,"msSinceSessionStart":60,"type":"jotai/Cart","action":{"type":"Checkout"},"changes":[{"path":"Cart[0]","before":"fuel-cell"}]}],"cursor":"2670637550-2670637549002","timedOut":false}'>
<template #action>The write that threw <code>Error: The payment service is down</code> after it had emptied the cart.</template>
<template #changes>The fuel cell is gone: a <code>before</code> with no <code>after</code>.</template>
</HubResult>

- **The error itself is not an event.** Jotai hands it to the caller, and the adapter reports changes only. A write that threw before changing anything leaves no event. To tell the agent, report it from where you catch it, with [`broadcast()`](/agent/broadcast#broadcast), or turn on [`reportErrors()`](/agent/errors#reporterrors) for what nothing catches.
- **The next write is named by itself alone**, and the change of the write that threw is not reported again.

## From React {#react}

Components write through the same `store.set`, so `useSetAtom` and `useAtom` need nothing more:

```tsx
import React from 'react';
import { atom, useAtom, useSetAtom } from 'jotai';

export const countAtom = atom(0);
export const resetAtom = atom(null, (_get, set) => set(countAtom, 0));

export function Counter() {
  const [count, setCount] = useAtom(countAtom);
  const reset = useSetAtom(resetAtom);
  return (
    <>
      <button onClick={() => setCount((value) => value + 1)}>{count}</button>
      <button onClick={() => reset()}>Reset</button>
    </>
  );
}
```

Reported as `{ Count: countAtom }` with `actions: { Reset: resetAtom }`, a click on the count is `{ type: "Count" }` and a click on *Reset* is `{ type: "Reset" }`.

<p class="next">Next <a href="/libraries/jotai/async">Async atoms</a></p>
