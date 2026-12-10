---
title: Work with lists
description: Add and remove list items, read the length, and keep a pod per item that follows its item when the list changes.
---

# Work with lists

<p class="lede">An array pod gives you a pod per item, a pod for the length, and two helpers. Remove one row of a thousand and only that row, the length and the code that read the whole list are told.</p>

```ts
import { pod } from 'rocket-state';

const todos$ = pod([
  { id: 1, title: 'Plan', done: false },
  { id: 2, title: 'Build', done: false },
]);

todos$[0].title.get(); // 'Plan'
todos$[1].done.set(true); // change one item
todos$.length.get(); // 2

todos$.push({ id: 3, title: 'Ship', done: false }); // returns 3, the new length
todos$.remove((todo) => todo.done); // returns [{ id: 2, title: 'Build', done: true }]
```

Each index is a child pod, like a key of an object: `todos$[0]` is a pod for the first item and `todos$[0].title` a pod for its title. Writing one item builds a new array that shares every other item with the old one.

## `.push()` {#push}

```ts
todos$.push(item);
todos$.push(firstItem, secondItem); // any number of items
```

Appends one or more items and returns the new length. Readers of the list and of its length are told once, however many items you push. Every existing item pod stays at its index. An empty slot of the list (`new Array(4)`, a page of search results not loaded yet) stays empty.

`.push()` on a pod that holds `null` or `undefined` creates the array.

An [`origin()`](/learn/practice/origin#origin) after the last item, `todos$.push(item, origin('AddButton'))`, is not appended: it names the place the push was made from, for Redux DevTools. `.remove()` takes one after the predicate.

## `.remove()` {#remove}

```ts
const removed = todos$.remove((todo, index) => todo.done || index > 99);
```

Removes every item the predicate matches and returns the removed items. The predicate receives each item and its index. When nothing matches, the list is left alone and nobody is told. An empty slot is no item: the predicate is not asked about it, and it stays an empty slot, moved down with the items after it.

The pods of the surviving items follow them to their new positions, as the next section shows.

## `.length` {#length}

```ts
const count = todos$.length.get();
```

`todos$.length` is a read-only pod of its own (`ReadonlyPod<number>`). Its readers are told only when the number of items changes, so a counter that reads it does not re-run when an item's title changes. It follows `.push()`, `.remove()`, `.set()` with a new array, and an index write that grows the list.

Change the list through `.set()`, `.push()` or `.remove()`. The length pod has no `.set()`, and an assignment to it throws. Only [`restorePods({ only: [todos$.length] })`](/learn/state/restore-pods#only) puts it back, by cutting the list to its starting length or making it that long again; while the list is `null`, or if it was created as `null`, there is no starting length to go back to, and the list is left as it is.

## Item pods follow their items

When a list changes length (a `.remove()`, an insertion, any `.set()` with a longer or shorter array), the pod of each surviving **object** item moves with that object to its new index. It is the same pod as before, and nothing about it is told. That is what lets a UI remove one row without touching the others.

<ItemPodsDiagram />

| Change | What item pods do |
| :-- | :-- |
| `.push()`, or a longer array that keeps the existing items in front | Stay at their index |
| `.remove()`, an insertion in the middle, or any other array of a different length | Each object item's pod follows its item; pods of removed objects are detached |
| A same-length replacement: a swap, a sort, a whole new page | Stay at their index; the changed positions update in place |
| Any change to a list of primitives (or `null` items) | Stay at their index, always |
| The list replaced by `null` or `undefined` | As for `[]`: the pods of its object items are detached |

```ts
const tasks$ = pod([
  { id: 1, title: 'Plan' },
  { id: 2, title: 'Build' },
  { id: 3, title: 'Ship' },
]);
const plan$ = tasks$[0];
const ship$ = tasks$[2];

tasks$.remove((task) => task.id === 1);

ship$ === tasks$[1]; // true: the pod followed its item to index 1
ship$.title.get(); // 'Ship' (readers of ship$ were not told)
plan$.get(); // undefined: the pod of the removed item is detached
plan$.title.set('Plan B'); // changes only the detached pod, never the list
```

The pod of an object that left the list is **detached**: its readers are told once, it reads `undefined` from then on, and writing to it never touches the list.

```ts
tasks$.set((list) => [list[1], list[0]]); // same length: tasks$[0] now holds 'Ship', tasks$[1] 'Build'
```

In `pod(['a', 'b', 'c'])` the pod at index 1 holds whatever is at index 1: after removing `'a'` it holds `'c'`.

## Update one item by id {#by-id}

An item's pod is reached by its position. Find the position, then write the field: only readers of that field are told.

```ts
const index = todos$.peek().findIndex((todo) => todo.id === 2);
todos$[index].done.set(true);
```

In React there is nothing to find: [`<Satellite.Each>`](/learn/react/lists#satellite-each) hands every row its item's pod, so a row writes `todo$.done.set(true)`.

When records are looked up by id more than they are shown in an order, keep them in a `Map` instead: `todos$.get(2).done.set(true)` reaches the entry with no search. See [Look things up by key](/learn/state/maps-and-sets#get-key).

## Insert, sort and replace

Insert and sort with ordinary array code inside `.set()`: build the new array from the old one, and the item pods sort themselves out by the rules above.

```ts
// Insert at an index
tasks$.set((list) => [...list.slice(0, 1), { id: 9, title: 'Test' }, ...list.slice(1)]);

// Sort (copy first: never sort the stored array in place)
tasks$.set((list) => [...list].sort((first, second) => first.title.localeCompare(second.title)));

// Replace one item
tasks$[0].set({ id: 1, title: 'Plan again' });
```

## Reading by position or keeping a pod

Inside a satellite, a computed pod or a `usePodValue()` selector, an index read such as `tasks$[0].title.get()` means "whatever is at index 0 now". It therefore also depends on the list's length: it re-runs on every resize, `.push()` included, and always sees the item now at that position. A pod you obtained once and kept follows its item instead.

```ts
import { satellite } from 'rocket-state';

satellite(() => console.log('first:', tasks$[0].title.get())); // positional: follows index 0

const first$ = tasks$[0];
satellite(() => console.log('kept:', first$.title.get())); // follows the item that was first
```

For a positional read in React, use a selector: `usePodValue(() => tasks$[0].title.get())`. To render a whole list with one component per row, use [`<Satellite.Each>`](/learn/react/lists#satellite-each), which hands each row its item's pod.

## Good to know

- **The rare cases** (the same object twice in one list, lists that mix objects and primitives, `.reset()` on an item pod that has moved, a detached pod and `restorePods()`) are on [Caveats](/reference/caveats#list-item-pods-follow-their-items).
- **Do not mutate the array from `.get()`** (`todos$.get().push(...)`). It changes the stored array without telling anyone. Use the pod's `.push()`.
- **`push` and `remove` are method names** on array pods (and on `null` / `undefined` slots). On a plain object they are ordinary keys.

<p class="next">Next <a href="/learn/state/maps-and-sets">Look things up by key</a></p>
