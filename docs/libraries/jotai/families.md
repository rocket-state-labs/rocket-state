---
title: Jotai families, read by your agent
description: Report every member of an atomFamily with reportJotaiFamily() - members named by the family and their param, members made later and removed, identifyParam, numbered names - and an agent finding a family keyed by an object.
---

# Families

<p class="lede">An <code>atomFamily</code> makes its atoms as your app asks for them, so no list of atoms you write by hand can hold them. <code>reportJotaiFamily()</code> reports every member, the ones that exist and the ones made later, each under the name of the family and its param: <code>Todo:3</code>.</p>

## `reportJotaiFamily()` {#reportjotaifamily}

Give it the store, the family, and the family's name, `identify`:

```ts
import { atom, getDefaultStore } from 'jotai';
import { atomFamily } from 'jotai-family';
import { reportJotaiFamily } from 'rocket-state/adapters/jotai';

export const todoFamily = atomFamily((id: number) => atom({ title: `todo ${id}`, done: false }));

reportJotaiFamily(getDefaultStore(), todoFamily, { identify: 'Todo' });
```

<HubResult tool="get_state" open="state" result='{"cursor":"23683682288-23683682287002","state":{"Todo:1":{"title":"todo 1","done":false},"Todo:2":{"title":"todo 2","done":false}}}'>
<template #Todo-1>The member of param <code>1</code>: a label of its own, the name of the family and the param.</template>
<template #Todo-2>Each member is reported as an atom of <code>reportJotaiAtoms()</code> is: its value, its changes, and the write that made each.</template>
</HubResult>

- **Each member is reported exactly as an atom is**: mounted while it is reported, read through when it holds atoms, and its writes named: `store.set(todoFamily(2), ...)` is `{ type: "Todo:2" }`.
- **A write-only atom that writes members** is named by the `actions` of a `reportJotaiAtoms()` call of the same store: `reportJotaiAtoms(store, {}, { actions: { ToggleTodo: toggleTodoAtom } })`.
- **It returns the function that ends it all**: every member's label ends, and the family is listened to no more.

### Which `atomFamily()` {#which-family}

The family must be able to list its members: it needs `getParams()` and `unstable_listen()`.

| `atomFamily()` from | Works |
| :-- | :-- |
| The `jotai-family` package, which Jotai 3 points to | Yes |
| `jotai/utils`, Jotai 2.9.2 and later (deprecated from 2.16.0, gone in Jotai 3) | Yes |
| `jotai/utils`, Jotai 2.0.0 to 2.9.1 | No: it cannot list its members, and the call throws an error that says so |

```text
reportJotaiFamily: this family cannot list its atoms. It needs getParams() and unstable_listen(): use atomFamily() of jotai/utils from Jotai 2.9.2, or of jotai-family
```

It throws in development and in production alike, and leaves the store as it was. `unstable_listen()` is marked by Jotai as able to change without notice, so every use of it is guarded: whatever shape a later release gives its events, the app's call of the family never throws because of the adapter.

## Members made later, and removed {#removed}

The members that exist at the call are reported, and mounted, at once. A member the family makes later is reported once the code that made it has finished, in a microtask, so that it is never mounted while a component renders: what it holds then is its first report. A member the family removes is ended at once.

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 80'>
<HubRow type="jotai/Todo:2" action='{ type: "Todo:2" }' changes="Todo:2.done false → true" />
<HubRow type="jotai/Todo:3" changes='Todo:3 → { title: "Pack the parachute", done: false }' note="made later" />
<HubRow type="jotai/Todo:1" flag="ended" note="todoFamily.remove(1)" />
</HubRows>

- **A member made later has no action on its first report**, even when a write made it (`store.set(todoFamily(3), ...)` above): it is reported after that write returned, with what it holds then. Its next writes are named.
- **`remove(param)` and `setShouldRemove()`** end a member: it reports nothing more, it is unmounted, and its label ends (`status` says when, and `get_state` no longer shows it). A member removed before it was ever reported is never reported.
- **Members are read and mounted in the store you give**, whichever store the app uses them in. A family used in two stores is reported by two calls.

## Names {#names}

| The param | The member's name |
| :-- | :-- |
| A string or a number | As it is: `Todo:3`, `Cell:a1` |
| Anything else | `identifyParam(param)` if you give it, else its JSON, with the properties of every object in the order of their names: `Cell:{"x":1,"y":2}` |
| What JSON cannot hold (a `bigint`, an object that holds itself), or a param `identifyParam` throws for | Its kind: `Cell:[object Object]` |
| A name another report holds | The name, numbered: `Cell:{"x":1,"y":2}#2` (below) |

### `identifyParam` {#identifyparam}

A name that is JSON is exact, and long to read in a path. Give the family a shorter one:

<HubCompare before="Without it" after="identifyParam: (cell) => `${cell.x}-${cell.y}`">
<template #before>
<HubRow type='jotai/Cell:{"x":1,"y":2}' changes='Cell:{"x":1,"y":2} → 0' />
<HubRow type='jotai/Cell:{"x":3,"y":4}' changes='Cell:{"x":3,"y":4} → 0' />
</template>
<template #after>
<HubRow type="jotai/Cell:1-2" changes="Cell:1-2 → 0" />
<HubRow type="jotai/Cell:3-4" changes="Cell:3-4 → 0" />
</template>
</HubCompare>

```ts
import { atom, getDefaultStore } from 'jotai';
import { atomFamily } from 'jotai-family';
import { reportJotaiFamily } from 'rocket-state/adapters/jotai';

type Cell = { x: number; y: number };

export const cellFamily = atomFamily(
  (_cell: Cell) => atom(0),
  (first, second) => first.x === second.x && first.y === second.y,
);

reportJotaiFamily(getDefaultStore(), cellFamily, {
  identify: 'Cell',
  identifyParam: (cell) => `${cell.x}-${cell.y}`,
});
```

It is called only for a param that is not a string or a number, which already name their member as they are.

### Members that share a name {#numbered}

Two members whose params name them alike are both reported, the second as `#2` (then `#3`, the lowest number no report holds), as the instances of a component are. It happens in two cases:

- **The same family, reported for two stores**: the member of the second call is numbered.
- **Two params with the same JSON, in a family with no `areEqual`**: `{ x: 1 }` and another `{ x: 1 }` are two members to Jotai, which compares params with `===`. That is often a bug, and the numbered name is how the agent sees it: below.

A write of a numbered member is named by its param, without the number; its change is under its numbered label. The bare name is free again once its member is removed.

## A family keyed by an object {#object-params}

A stepper that should count up, and stays at 0. The family is keyed by `{ id: 'fuel-cell' }`, written in the component, so every render asks for a new object, and the family makes a new atom for it. The agent pressed + once and read two events:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 100'>
<HubRow type="jotai/Quantity:fuel-cell" action='{ type: "Quantity:fuel-cell" }' changes="Quantity:fuel-cell 0 → 1" />
<HubRow type="jotai/Quantity:fuel-cell#2" changes="Quantity:fuel-cell#2 → 0" note="a new member" />
</HubRows>

The member it wrote went to 1, and a second member for the same product appeared at once, holding 0: the component, rendered again by the write, asked the family with a new object, and read the new atom. The family was reported with `identifyParam: (product) => product.id`, so both are named by the product, and the second is numbered. The whole session, replayed: [A bug only a family can make](/libraries/jotai/#family-bug).

```tsx
import React from 'react';
import { atom, useAtom } from 'jotai';
import { atomFamily } from 'jotai-family';

// Products are compared by id: one atom per product, however many objects name it
export const quantityFamily = atomFamily(
  (_product: { id: string }) => atom(0),
  (first, second) => first.id === second.id,
);

export function Stepper() {
  const [quantity, setQuantity] = useAtom(quantityFamily({ id: 'fuel-cell' }));
  return <button onClick={() => setQuantity((count) => count + 1)}>{quantity}</button>;
}
```

The same holds for a param that is an array, or a function: give the family an `areEqual`, or key it by a string.

## What it costs {#cost}

Each member costs what an atom of `reportJotaiAtoms()` costs: one subscription, so it is mounted while it is reported (its `onMount` runs; a query atom starts fetching), and one read per change while a session is on. A family your app never cleans up grows as the app uses it, and so does what the report keeps mounted: remove members you no longer need, with `remove()` or `setShouldRemove()`, and the report lets them go too.

A member made later whose `onMount` throws is reported as it was, its label ends at once, and the error goes to no one, since no code of yours is calling. One that exists at the call makes the call throw, and every member is ended: [Mounting](/libraries/jotai/mounting#mount-throws).

<p class="next">Next <a href="/libraries/jotai/mounting">Mounting, stores and labels</a></p>
