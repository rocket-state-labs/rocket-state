---
title: Look things up by key
description: Keep records by id in a Map and selected ids in a Set, with a pod per entry, so that changing one record renders only what shows it.
---

# Look things up by key

<p class="lede">Users loaded by id, the rows a user selected, the tags on a post. Keep them in a <code>Map</code> or a <code>Set</code> and write them with the calls you already know: <code>users$.set(id, user)</code>, <code>selected$.add(id)</code>. Every entry is a pod of its own, so changing one user renders what shows that user, and nothing else.</p>

```ts
import { pod } from 'rocket-state';
import { enableMapsAndSets } from 'rocket-state/collections';

enableMapsAndSets(); // once, when the app starts

export interface User {
  name: string;
  online: boolean;
}

export const users$ = pod(
  new Map<string, User>([
    ['u1', { name: 'Ada', online: true }],
    ['u2', { name: 'Grace', online: false }],
  ]),
);
export const selected$ = pod(new Set<string>());

users$.get('u2').online.set(true); // one field of one entry
users$.set('u3', { name: 'Hedy', online: false }); // a new entry
users$.delete('u1');
users$.size; // 2

selected$.add('u2');
selected$.has('u2'); // true
```

A **pod** is a reactive value. A pod that holds a `Map` hands you the pod of each entry with `users$.get(id)`, and has the reads and writes of a `Map` itself. A pod that holds a `Set` has the reads and writes of a `Set`.

## `enableMapsAndSets()` {#enablemapsandsets}

```ts
import { enableMapsAndSets } from 'rocket-state/collections';

enableMapsAndSets();
```

Call it once, before any code reads a pod of a `Map` or a `Set`: at the top of the file that starts your app is the place. Calling it again changes nothing.

It is a switch you import so that an app that never keeps a `Map` in a pod ships none of this code: no bundler can tell whether a pod will ever hold one, so the code comes with the import. See [Bundle size](/why/bundle-size#entry-points).

| Your app | Import the switch from |
| :-- | :-- |
| No React, or React without a `Map` or a `Set` in [`<Satellite.Each>`](#satellite-each) | `rocket-state/collections` |
| React, listing a `Map` or a `Set` with `<Satellite.Each>` | `rocket-state/collections/react` |

The React one does everything the other does, and adds the rows of `<Satellite.Each>`. Until the switch is called, a `Map` and a `Set` are [stored whole](/learn/state/hold-a-value#atomic-values), as a `Date` is: read with `.get()`, replaced with `.set()`. `users$.get('u1')` and `users$.set('u2', user)` then throw an error that names `enableMapsAndSets()`, so a forgotten switch is found at the first call.

## One entry: `.get(key)` {#get-key}

```ts
import { users$ } from './state';

users$.get('u2'); // the pod of the entry 'u2'
users$.get('u2').name.get(); // 'Grace'
users$.get('u2') === users$.get('u2'); // true: the same pod every time
users$.get(); // the whole Map, as on any pod
```

`.get()` with no argument is the whole `Map`, as on every pod. `.get(key)` is the pod of one entry, with a child pod for each of its fields to any depth: `users$.get('u2').name` is a `Pod<string>`.

In a component, read the entry you show. Only that component renders when it changes:

```tsx
import React from 'react';
import { Satellite, usePodValue } from 'rocket-state/react';
import { users$ } from './state';

export function OnlineDot({ id }: { id: string }) {
  const online = usePodValue(users$.get(id).online);
  return <span className={online ? 'dot online' : 'dot'} />;
}

export function UserName({ id }: { id: string }) {
  // Renders the text alone, not the component around it
  return <Satellite>{users$.get(id).name}</Satellite>;
}
```

A write to `u2` renders only what shows `u2`: its `OnlineDot` when `online` changes, its name when `name` does. Another user's change, a new user, or a deleted one renders neither.

- **A key that is not there** gives a pod all the same, which reads `undefined`. Writing through it adds the key: `users$.get('u9').set({ name: 'Linus', online: false })`.
- **Keys are told apart as a `Map` tells them.** `1` and `'1'` are two keys, and an object is a key by its reference.
- **An entry is reached by `get(key)` only.** `users$.u1` is no pod, so a key called `size`, `get` or `has` is an entry like any other.

## Write: `.set(key, value)`, `.delete()`, `.clear()` {#set-key}

```ts
import { users$ } from './state';

users$.set('u4', { name: 'Linus', online: false }); // adds or replaces one entry
users$.get('u4').online.set(true); // or writes one field of it
users$.delete('u4'); // true: it was there
users$.clear();

// The whole value, as on any pod
users$.set(new Map([['u1', { name: 'Ada', online: true }]]));
users$.set((previous) => new Map([...previous].filter(([, user]) => user.online)));
```

- **Every write makes a new `Map`**, which shares every entry it did not change. The `Map` you gave the pod is never changed, and a `Map` you read with `.get()` never changes under you, so `React.memo` and a history of values compare them directly. Many writes in a row, with nothing reading in between, copy the `Map` once.
- **One write wakes the readers of what it changed.** A field of one entry wakes the readers of that field; a new value equal to the old one (`Object.is`) wakes nobody.
- **`.set(key, value)` stores a function as the entry.** `handlers$.set('save', onSave)` keeps `onSave`. With one argument, `.set(fn)` is an updater of the whole value, as on every pod.
- **Every write takes an [`origin()`](/learn/practice/origin#origin) last**: `users$.delete('u4', origin('RemoveButton'))`.

## `.has()` {#has}

```ts
import { satellite } from 'rocket-state';
import { selected$ } from './state';

satellite(() => {
  console.log('u2 selected:', selected$.has('u2'));
}); // logs "u2 selected: true"

selected$.add('u3'); // logs nothing
selected$.delete('u2'); // logs "u2 selected: false"
```

`has(key)` is a tracked read, on a `Map` and on a `Set`. Its reader runs again only when that key arrives or leaves, not when another key does, and not when the entry's value changes.

`keys()`, `values()`, `entries()`, `forEach()` and `for...of` are tracked too. They read the whole value, so their reader runs again at any change, as a reader of `.get()` does. They give plain values, not pods.

## `.size` {#size}

```tsx
import React from 'react';
import { Satellite } from 'rocket-state/react';
import { selected$ } from './state';

export function SelectedCount() {
  return <Satellite>{() => `${selected$.size} selected`}</Satellite>;
}
```

`size` is a number, as on a `Map` and a `Set`, and a tracked read: its reader runs again only when the count changes. A write to an entry that keeps the count renders nothing here.

## A set of ids: `.add()` {#add}

A `Set` has no pod per member: what a reader asks a `Set` is whether something is in it. `add(item)` puts it in, `delete(item)` takes it out and `clear()` empties it. Adding a member that is there, or deleting one that is not, wakes nobody.

```tsx
import React from 'react';
import { Satellite } from 'rocket-state/react';
import { selected$, users$ } from './state';

function toggle(id: string) {
  if (selected$.has(id)) {
    selected$.delete(id);
    return;
  }
  selected$.add(id);
}

export function UserRow({ id }: { id: string }) {
  return (
    <li>
      <Satellite>
        {() => <input type="checkbox" checked={selected$.has(id)} onChange={() => toggle(id)} />}
      </Satellite>
      <Satellite>{users$.get(id).name}</Satellite>
    </li>
  );
}
```

A click renders the checkbox of that row and the `SelectedCount` above. The other rows, and the list around them, stay as they are.

## A row per entry: `<Satellite.Each>` {#satellite-each}

```tsx
import React from 'react';
import { Satellite } from 'rocket-state/react';
import { users$ } from './state';

export function UserList() {
  return (
    <ul>
      <Satellite.Each pod={users$}>
        {(user$, id) => (
          <li title={id}>
            <Satellite>{user$.name}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

With the switch imported from `rocket-state/collections/react`, [`<Satellite.Each>`](/learn/react/lists#satellite-each) gives a `Map` one row per entry, in the `Map`'s order. A row is handed the entry's pod, the very `users$.get(id)`, and its key.

- **Only a changed row renders.** A field written renders the `<Satellite>` that shows it; a new key renders its new row; a deleted key takes its row away. The component around the list never renders.
- **A row belongs to its key.** It keeps its DOM node and its React state for as long as its key is in the `Map`, whatever else comes and goes. A new `Map` in another order moves the rows, and renders none of them.
- **No `keyExtractor`.** The key is the entry's own.
- **A `Set` gives one row per member**, `(item$, item)`, with a read-only pod of the member.
- **A computed `Map`** (`pod(() => ...)` that filters or sorts one) is listed the same way.

## A `Map`, an object or a list {#which}

| What you keep | Use |
| :-- | :-- |
| Records by id, where ids come from data or users, or are numbers or objects, and entries come and go | A `Map` |
| Which things are selected, open, or tagged | A `Set` |
| A fixed set of fields with names you choose in code | A plain object: no switch, and every field is a child pod already |
| Things in an order the user sees, sorts and pages | A [list](/learn/state/lists): `.push()`, `.remove()`, and item pods that follow their items |

A plain object keyed by id (`Record<string, User>`, read as `users$[id]`) also gives a pod per entry, without the switch, and is JSON as it is. Its keys share names with the pod's methods: an id `get` or `reset` reaches the method, not the entry. A `Map` has no such names, counts its entries with `size`, and keeps the order they were added in.

## Good to know

- **Switch it on before the first read.** Call `enableMapsAndSets()` at the top of your entry file. Read before it, a `Map` is one value, and `get(key)` throws the error that names the switch.
- **`get()` and `get(key)` are two things.** No argument is the whole `Map`; any argument is an entry, `get(undefined)` included, which is the entry of the key `undefined`.
- **An entry pod is typed as the entry** (`Pod<User>`), as a list's item is. A key that is not there reads `undefined`: ask `has(id)` before you read one that may be missing.
- **Never change a `Map` you were handed.** `users$.get().set('u5', user)` would change the stored `Map` and tell no reader. Write through the pod: `users$.set('u5', user)`.
- **A `Map` that may be `null`** (`pod<Map<string, User> | null>(null)`) offers `get(key)` and `set(key, value)` only, and writing an entry makes the `Map`. Start from an empty `Map` to have `size`, `has` and the rest. A `Set` that may be `null` is one value in the types.
- **A class that extends `Map` or `Set`, a `WeakMap` and a `WeakSet` stay one value.** Their contents cannot be copied, so they cannot be written copy-on-write. Replace one with `.set()`.
- **Every kind of pod has the reads.** A [read-only view](/learn/state/objects#readonly), a [reducer pod](/learn/actions/reducers#reducerpod), an [async pod](/learn/async/fetch-data#asyncpod) and a [computed pod](/learn/state/derive#computed) have `get(key)`, `has`, `size` and the iterators, and no write member. A [ref pod](/learn/react/ref-pod#refpod) has the writes, and `has`, `size` and the iterators as untracked reads; it has no `get`, so no pod per entry.
- **Reset, storage and tools work per entry.** `users$.get('u2').reset()` puts the entry back as the first `Map` had it, or takes the key out. [`persist()`](/learn/state/persist#persist) stores a `Map` and a `Set` as it always has, and an entry pod a component holds stays that key's pod when the stored value loads. Your [coding agent](/learn/practice/mcp) and [Redux DevTools](/learn/practice/devtools#what-triggered-it) name an entry as code reads it: `Users.get("u2").name`, `Users.size`, `Users.has("u2")`.

<p class="next">Next <a href="/learn/state/derive">Derive state from other state</a></p>
