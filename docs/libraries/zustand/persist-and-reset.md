---
title: Which change persist made, and which was a reset
description: How the agent tells the hydration of Zustand's persist middleware from your writes, with synchronous and asynchronous storage, rehydrate(), a hydration that restored nothing or failed, and a reset to the state the store was made with.
---

# Hydration and resets

<p class="lede">Two kinds of change no write of yours made, and the agent is told which: the hydration of <code>persist</code>, marked <code>origin: "persist"</code>, and a store put back to the very state it was made with, marked <code>origin: "reset"</code>. A screen that shows yesterday's cart, an item that vanished as the app opened, a sign-out that kept something: each is an event that says where it came from.</p>

## The hydration {#hydration}

`persist` saves the store to storage after every write, and as the store is made, reads storage back and writes what it held into the store: the hydration. With the reporter inside `persist`, that change is an event of its own, with no action and the origin `persist`:

<HubRows tool="wait_for_event" call='since: "0-0", detail: "changes"' caption="A store with localStorage, which held a cart saved on an earlier visit.">
<HubRow type="zustand/Cart" changes='Cart → { items: [], add: { __type: "Function", value: "add" } }' note="as it is made" />
<HubRow type="zustand/Cart" flag="origin: persist" changes='Cart.items[0] → "antenna"' />
</HubRows>

- **Two events, every time.** The first is the state your function made, as the store was made; the second is what storage put over it. The agent reads both: what the app starts with, and what it restored.
- **With synchronous storage too**, `localStorage` included. Zustand hydrates from it as it makes the store, before anything outside the store could listen; the reporter, inside `persist`, is listening already.
- **A hydration that brought nothing back is an event too**, with no `changes`: a first visit, or storage that holds nothing this store can take ([below](#nothing-restored)).
- **Every hydration**, not only the first: [`rehydrate()`](#rehydrate), and a store made with `skipHydration` when you start it.

### Writes while storage answers {#async}

`AsyncStorage` on a phone, IndexedDB, a server: storage that answers later. The store is made, the app runs, and the hydration lands when storage answers. A write your app makes in that time keeps its name, and the hydration that follows is told apart from it:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 150'>
<HubRow type="zustand/Cart" action='{ type: "cart/add" }' changes='Cart.items[0] → "fuel-cell"' />
<HubRow type="zustand/Cart" flag="origin: persist" changes='Cart.items[0] "fuel-cell" → "antenna"' />
<HubRow type="zustand/Cart" action='{ type: "cart/add" }' changes='Cart.items[1] → "heat-shield"' />
</HubRows>

The fuel cell, added while storage answered, is gone: `persist` merges what storage held over the state the store holds then (`{ ...current, ...stored }`, unless you give it a `merge`), and `items` came from storage. The heat shield, added after, stays. That is the bug of the [first page](/libraries/zustand/#watch). The way out is to let nothing write before the hydration has ended, a fix the agent checks by the order of the events: `persist` first, the write after.

```tsx
import React, { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, devtools, persist, type StateStorage } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

// AsyncStorage on a phone: it answers later
declare const AsyncStorage: StateStorage;

interface Cart {
  items: string[];
  add: (item: string) => void;
}

export const useCart = create<Cart>()(
  devtools(
    persist(
      zustandReporter({ identify: 'Cart' })((set) => ({
        items: [],
        add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      })),
      { name: 'cart', storage: createJSONStorage(() => AsyncStorage) },
    ),
  ),
);

function useCartHydrated(): boolean {
  const [isHydrated, setIsHydrated] = useState(() => useCart.persist.hasHydrated());
  useEffect(() => {
    setIsHydrated(useCart.persist.hasHydrated());
    return useCart.persist.onFinishHydration(() => setIsHydrated(true));
  }, []);
  return isHydrated;
}

export function AddFuelCell() {
  const isHydrated = useCartHydrated();
  const add = useCart((cart) => cart.add);
  return (
    <button type="button" disabled={!isHydrated} onClick={() => add('fuel-cell')}>
      Add a fuel cell
    </button>
  );
}
```

### `rehydrate()` {#rehydrate}

Another tab saved the cart, and the app reads storage again. What `rehydrate()` changed is marked as the first hydration was:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Cart" flag="origin: persist" changes='Cart.items[1] → "heat-shield"' />
</HubRows>

The same holds for a store made with `skipHydration: true`, which waits for your `rehydrate()` call: the first change it makes is marked `persist`.

### A hydration that restored nothing {#nothing-restored}

A hydration is always told, even when it changes nothing. An event with the origin `persist` and no `changes` says that storage was read, and held nothing this store took:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Cart" flag="origin: persist" />
</HubRows>

- **On a first visit** it is what you expect: storage was empty.
- **After a release, it is the question.** A store whose `version` went up, with no `migrate`, drops what storage held: Zustand prints "State loaded from storage couldn't be migrated since no migrate function was provided" to the console, and the agent reads a hydration that changed nothing. A store whose `name` changed looks the same: it reads a key nothing saved.

### A hydration that failed {#failed}

Storage that throws, or a `migrate` that throws, ends no hydration: `persist` never says it finished, `hasHydrated()` stays `false`, and nothing is printed. The agent reads no `persist` event at all, and the app's own writes keep their names and are never taken for the hydration. To have the failure in the session, broadcast it from `onRehydrateStorage`:

```ts
import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { broadcast } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const useCart = create<{ items: string[] }>()(
  devtools(
    persist(
      zustandReporter({ identify: 'Cart' })(() => ({ items: [] as string[] })),
      {
        name: 'cart',
        onRehydrateStorage: () => (_state, error) => {
          if (error !== undefined) {
            broadcast('cart hydration failed', { error: String(error) });
          }
        },
      },
    ),
  ),
);
```

The agent then finds `broadcast/cart hydration failed` among the store's events: [Events of your own](/agent/broadcast).

### Outside `persist`, or with `reportZustandStore()` {#hydration-limits}

- **The reporter outside `persist`** hears the hydration as a change like another: no action, no origin. [Among your middlewares](/libraries/zustand/middlewares#persist).
- **`reportZustandStore()`** sees no write, only changes, and times a hydration from the outside: the first change between `persist`'s `onHydrate` and `onFinishHydration` is called `persist`. With synchronous storage, the store was hydrated before you could hand it over: its first report already holds what storage held. With asynchronous storage, a write of your app made while storage answers is taken for the hydration, and the hydration that follows has no origin; a hydration that failed is never said to end, so the first change after it is called `persist`. The middleware has neither fault.

## A reset {#reset}

`store.setState(store.getInitialState(), true)` puts the store back to the very object it was made with: the reset Zustand's guides show. The change it makes is marked `origin: "reset"`, beside the write's name:

<HubResult tool="wait_for_event" call='action: "signedOut", detail: "changes"' open="events.0" result='{"events":[{"id":47650078441010,"msSinceSessionStart":135,"type":"zustand/Shop","origin":"reset","action":{"type":"session/signedOut"},"changes":[{"path":"Shop.user","before":"ada","after":null},{"path":"Shop.items[0]","before":"fuel-cell"},{"path":"Shop.coupon","before":"ORBIT10"}]}],"cursor":"47650078443-47650078441010","timedOut":false}'>
<template #origin>The store went back to the state it was made with.</template>
<template #action>The name of the write that did it, where it had one.</template>
<template #changes>Everything that went: a field the first state never had, <code>coupon</code>, is removed, because the state was replaced, not merged into.</template>
</HubResult>

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Shop {
  user: string | null;
  items: string[];
  coupon?: string;
  signOut: () => void;
}

export const useShop = create<Shop>()(
  devtools(
    zustandReporter({ identify: 'Shop' })((set, _get, store) => ({
      user: null,
      items: [],
      // Replaced, not merged: every field goes back, and those added since go
      signOut: () => set(store.getInitialState(), true, 'session/signedOut'),
    })),
  ),
);
```

- **Only the very object counts.** A reset that merges (`set(initialState)`) or builds a new object is a write like another, reported with its name and no origin. A merge also leaves every field the first state did not have: [the bug that makes](/libraries/zustand/worked-session).
- **A state that is not an object is never called a reset**: a counter back at `0` is a change like another.
- **With `persist`**, `getInitialState()` is the state your function made, before any hydration: a reset empties what storage restored, and `persist` saves that.
- **`getInitialState()` is there from Zustand 4.5.0.** On an earlier release, no change is marked `reset`.

<p class="next">Next <a href="/libraries/zustand/stores">Stores, labels and reloads</a></p>
