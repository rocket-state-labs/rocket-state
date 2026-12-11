---
title: Atoms held in atoms, read by your agent
description: How the adapter reads through atoms held in the value of a reported atom - splitAtom, a list of atoms, an atom of an atom, an object of atoms - and reports their changes under the label of the atom that holds them.
---

# Atoms in atoms

<p class="lede">Jotai's guides hold atoms in atoms: a list of todo atoms, <code>splitAtom()</code>, an atom that points to another. The adapter reads through them, so the agent sees what each one holds now, and its changes under the label of the list, not Jotai's own objects with the values they started with.</p>

## `splitAtom()` {#split-atom}

`splitAtom(todosAtom)` is an atom whose value is a list of atoms, one per todo, which a row writes on its own. Reported as it is, under one label, beside two other atoms that hold atoms:

```ts
import { atom, getDefaultStore } from 'jotai';
import { splitAtom } from 'jotai/utils';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const todosAtom = atom([
  { title: 'Fuel the rocket', done: false },
  { title: 'Check the heat shield', done: false },
]);
export const todoAtomsAtom = splitAtom(todosAtom);

// An atom whose value is an atom, and one held two levels down
export const nameAtom = atom('Ada');
const currentUserAtom = atom(nameAtom);
const nestedAtom = atom([[atom(1)]]);

reportJotaiAtoms(getDefaultStore(), { Todos: todoAtomsAtom, User: currentUserAtom, Nested: nestedAtom });
```

<HubResult tool="get_state" open="state" result='{"cursor":"8382866115-8382866114003","state":{"Todos":[{"title":"Fuel the rocket","done":false},{"title":"Check the heat shield","done":false}],"User":"Ada","Nested":[[{"toString":{"__type":"Function","value":"toString"},"init":1,"read":{"__type":"Function","value":"defaultRead"},"write":{"__type":"Function","value":"defaultWrite"}}]]}}'>
<template #Todos>Each atom of the list, read from the store: what the todo holds now.</template>
<template #User><code>atom(nameAtom)</code>, an atom whose value is an atom: shown as what <code>nameAtom</code> holds.</template>
<template #Nested>An atom two levels down, in a list in a list: shown as Jotai's own object, whose <code>init</code> is the value it started with. Only the first level is read through.</template>
</HubResult>

A row ticks its todo, writing the item's atom; then the name changes:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 50'>
<HubRow type="jotai/Todos" changes="Todos[1].done false → true" />
<HubRow type="jotai/User" changes='User "Ada" → "Grace"' />
</HubRows>

- **The change is the list's**, `Todos[1].done`, under the label of the atom that holds it. The item's atom has no label of its own.
- **The write is named as any write is**: an item atom has no name, so a row's write has no action here, while a write-only atom named in `actions` that ticks it, `TickStep`, names it. The stage on [Connect your atoms](/libraries/jotai/setup) does that.
- **An item added or removed** is a change of the list itself, reported with the write that made it.

## What is read through {#what-is-read}

| Where the atom is | What the agent reads |
| :-- | :-- |
| The value itself: `atom(nameAtom)` | What `nameAtom` holds |
| An item of a list: `atom([firstAtom, secondAtom])`, `splitAtom()` | What each holds, by position |
| A property of a plain object: `atom({ first: firstAtom, kind: 'person' })` | What each atom holds, beside the other properties |
| Deeper: a list in a list, an atom in a held atom's value | Jotai's own object for the atom |
| A property of an instance of a class, a `Map` | Jotai's own object for the atom |

A held atom is shown as a reported atom is: an async one as its promise, then what it settled to; one whose read throws as the error; a write-only one as `null`.

An atom is told apart as Jotai makes them: an object with a `read` function and a `toString` of its own whose text is `atom` and a number (`atom12`). An object of your app that merely has a `read` method is never taken for one.

## Each held atom is watched {#watched}

Writing a held atom does not change the atom that holds it: the list is the same list of atoms. So each held atom a report finds is subscribed to in the store, and its changes are reported under the label of the atom that holds it.

- **It is mounted** while it is held: its `onMount` runs when a report first finds it, and what that writes is in the first value reported. What its `onMount` or `onUnmount` throws is handed to no one, since it runs when a report finds the atom, not when your code chose.
- **One that leaves the value** (a todo removed) is unsubscribed from at the next report, and unmounted unless your app uses it.
- **Only while a session is on.** Reports are made only then: no held atom is mounted before the first, and one that leaves the value while none is on stays mounted until the next.
- **Every change it hears of reads every held atom again**, from the store, to compare. A list of a few thousand item atoms costs that many reads per change, while a session is on.

When the function `reportJotaiAtoms()` returned is called, every held atom is unsubscribed from with the rest.

<p class="next">Next <a href="/libraries/jotai/families">Families</a></p>
