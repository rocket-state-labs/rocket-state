---
title: Choose what a MobX store reports
description: The options of reportMobxObservable() - identify, computeds and omit - each with why you would use it and what the agent reads before and after.
---

# Choose what is reported

<p class="lede">By default the agent reads your store's data, all of it, and every change. Two options change that: `computeds` adds the values your getters derive, and `omit` leaves out what is not state. Each one below, with what the agent reads without it and with it.</p>

```ts
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: Array<{ id: string; price: number }> = [];
  percentOff = 0;

  constructor() {
    makeAutoObservable(this);
  }

  get amountDue() {
    const subtotal = this.items.reduce((sum, item) => sum + item.price, 0);
    return Math.round(subtotal * (1 - this.percentOff / 100));
  }
}

export const cartStore = new CartStore();

reportMobxObservable(cartStore, {
  identify: 'Cart', // the only one you must give
  computeds: ['amountDue'],
});
```

## `identify` {#identify}

The label: the store's name in the session, in every event's type (`mobx/Cart`), in every path (`Cart.items[0]`), and what the session's `only` and `except` match. It is the one option you must give. Pick the name you would say out loud, and give each store its own: [Root stores, labels and endings](/libraries/mobx/stores).

## `computeds` {#computeds}

The values your getters derive, reported beside the data they derive from: `Cart.amountDue`. A derived value is often what the screen shows, and what the agent should compare it with. `true` reports every computed value of the store; a list reports those named.

<HubCompare before="Without it" after="computeds: ['amountDue']">
<template #before>
<HubRow type="mobx/Cart" action='addItem  args: ["fuel-cell", 40]' changes='Cart.items[0] → { id: "fuel-cell", price: 40 }' />
</template>
<template #after>
<HubRow type="mobx/Cart" action='addItem  args: ["fuel-cell", 40]' changes='Cart.items[0] → { id: "fuel-cell", price: 40 }, Cart.amountDue 0 → 40' />
</template>
</HubCompare>

With `computeds: true`, a store with three getters, one of which throws while the cart is empty:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":66481927151006,"msSinceSessionStart":56,"type":"mobx/Cart","action":{"type":"addItem","args":["fuel-cell",40]},"changes":[{"path":"Cart.items[0]","after":{"id":"fuel-cell","price":40}},{"path":"Cart.subtotal","before":0,"after":40},{"path":"Cart.amountDue","before":0,"after":40},{"path":"Cart.firstItem","before":{"__type":"Error","value":"Error: The cart is empty"},"after":"fuel-cell"}]}],"cursor":"66481927152-66481927151006","timedOut":false}'>
<template #changes>Every computed value of the store, beside the data. <code>firstItem</code> threw while the cart was empty: it is shown as the error it threw, and the rest of the store as usual.</template>
</HubResult>

- **Found however they are declared**: `makeAutoObservable`, `makeObservable`, `observable({ get total() { ... } })`, and decorators, whose getter stays on the class's prototype. A listed name that is not a computed value of the store is not read.
- **The store's own.** The computed values of the objects a store holds are not reported, nor are those of a root store's stores: report such a store under its own label to read them.
- **What one returns is copied as plain data**, the observables in an array it returns included, so a `visibleTodos` that filters a list is read item by item. Functions in a plain object it returns are left out.
- **One that reads an observable outside the store** is reported when that one changes, with the action that changed it: a `total` that reads a tax rate kept elsewhere changes with `raiseTax`.
- **For an observable object or a class made observable.** It is ignored for an array, a `Map`, a `Set` or a box.

**Why it is off by default.** A computed value nothing observes is not kept by MobX: it is computed when read, and thrown away. A reported one is observed while a session is on, so MobX keeps it and computes it again after every change of what it reads, even where nothing of your app reads it, and calls its `onBecomeObserved` handlers. With no session on, it is never read. Name the ones the agent needs rather than `true` on a store with costly getters: [What it costs](/libraries/mobx/privacy-and-cost#cost).

## `omit` {#omit}

Members of the store left out, by their exact names: an API client, a cache, a reference to another part of the app, the services a store is handed. An omitted member is never read: nothing of it reaches the session, a change of it alone is not reported, and MobX is not told that it is observed.

<HubCompare before="Without it" after="omit: ['api']" caption="A root store with an API client, a cart and a user, as it is connected: its first event holds the whole label.">
<template #before>
<HubRow type="mobx/Root" changes='Root → { api: { baseUrl: "https://api.orbit.example", headers: { Authorization: Redacted } }, cart: { … }, user: { … } }' />
</template>
<template #after>
<HubRow type="mobx/Root" changes="Root → { cart: { … }, user: { … } }" />
</template>
</HubCompare>

```ts
import { observable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class ApiClient {
  baseUrl = 'https://api.orbit.example';
}

export const catalog = observable({
  products: [] as string[],
  api: new ApiClient(),
  load() {
    // ...
  },
});

// `api` is not state, and `load` is a method `toJS` copies from MobX 6.2
reportMobxObservable(catalog, { identify: 'Catalog', omit: ['api', 'load'] });
```

- **The store's own members only**, not a field of an object it holds. The same object reached through another member is not left out.
- **For an observable object, a class made observable, and a root store** that is not observable. It is ignored for an array, a `Map`, a `Set` or a box.
- **With it, the store is copied member by member**, as a root store is: methods and other functions are left out, the store's `@observable accessor` fields are copied (from MobX 6.11, where they first exist), and a member added later with `set()` is reported.
- **A store that starts work as it is observed** (an observable that loads as it is first read, `fromResource` of `mobx-utils`) starts nothing through an omitted member: [what reading costs](/libraries/mobx/privacy-and-cost#observed).

## What the options do not do {#not-options}

There is no option to leave out an action or to rename one: an action is what MobX's spy names, and every change is reported with it. To keep a whole store out of a session, name its label in the session's `except`; to keep a secret out, the session redacts it by its key, in the state and in the arguments of every action: [What never leaves](/libraries/mobx/privacy-and-cost#redaction).

<p class="next">Next <a href="/libraries/mobx/privacy-and-cost">What never leaves, and what it costs</a></p>
