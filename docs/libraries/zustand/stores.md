---
title: Several Zustand stores, labels and reloads
description: How the MCP server shows several Zustand stores, a store made per component or per request, a store made again by hot reload or React's StrictMode, and a report that ends.
---

# Stores, labels and reloads

<p class="lede">A label is the name the agent asks for, and it always shows one store: the one your app is using. Several stores each get one; a store made twice by StrictMode or hot reload hands its label to the one that changes; a store that goes away says so.</p>

## Several stores {#several}

Zustand apps often keep several small stores. Give each a reporter of its own, under a label of its own. They all report to the one session, beside the stores of any other library and Rocket State's pods, and the agent reads each by its label:

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}
interface Ui {
  cartOpen: boolean;
  toggleCart: () => void;
}

export const useCart = create<Cart>()(
  devtools(
    zustandReporter({ identify: 'Cart' })((set) => ({
      items: [],
      add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
    })),
  ),
);

export const useUi = create<Ui>()(
  devtools(
    zustandReporter({ identify: 'Ui' })((set) => ({
      cartOpen: false,
      toggleCart: () => set((ui) => ({ cartOpen: !ui.cartOpen }), false, 'ui/toggledCart'),
    })),
  ),
);
```

- **One click, every store it touched**: the events come in the order the stores changed, `zustand/Cart` then `zustand/Ui`.
- **`status` lists every label**, with its source, how many events it has, and how long since it changed.
- **`only` and `except`**, options of the session, keep a whole store in or out by its label, matched whole: `rocketStateMcp.enable({ except: ['Ui'] })`.
- **One reporter is for one store.** Each `zustandReporter()` call makes one; given to two stores, it reports both under its one label.

## A store made again {#made-again}

The server keeps one value per label. When two stores report under one label, the label shows the one that was **made or changed last**, and the other goes quiet until it changes. That is what a store made again needs, whichever of the two your app goes on using:

| What makes it again | What the label shows |
| :-- | :-- |
| Hot reload runs the store's module again | The new store, from the moment it is made |
| React's StrictMode runs a `useState` initializer twice (a store made per component, or in a context's provider) | The store the component keeps: it is the one that changes. React 19 keeps the first and React 18 the second; the label follows whichever changes |
| A store made for each request, on a server | Each request's store, in turn. Turn the session on in the browser only: [Next.js](/libraries/zustand/setup#where) |
| A store per test | Nothing at all while no session is on. With one, each test's store takes the label |

A store made again under one reporter, as the store of the live stage is when you press *Reopen and add*: the new one takes the label as it is made, and its first state is an event of its own.

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Cart" changes='Cart → { items: [], add: { __type: "Function", value: "add" } }' note="made again" />
<HubRow type="zustand/Cart" action='{ type: "cart/add" }' changes='Cart.items[0] → "antenna"' />
</HubRows>

In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Cart" (zustand, then zustand); the server shows the
one that changed last. Give each its own label, or stop reporting the one not in use. (Under
React's StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then. When the two stores come from two different libraries, `status` also warns under the label.

Nothing piles up: the reporter holds no list of the stores it made, only the one shown. A store your app throws away goes with its subscription, however many are made.

## Ending a report {#ending}

`stopReporting()` ends the reports of every store the reporter made; the function `reportZustandStore()` returned ends that one. The store goes on working: the `set` its functions were handed passes every write on as before, and `store.setState` is put back. While a session is on, the agent is told the label ended:

<HubRows tool="wait_for_event" call='since: "…"'>
<HubRow type="zustand/Cart" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with `ended` rather than "nothing at"; `status` says when:

<HubResult tool="status" open="labels.0" result='{"running":true,"url":"http://127.0.0.1:49316","appsReportTo":"http://127.0.0.1:49316/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:19:47.847Z","lastReportReceived":"2026-12-11T18:19:49.468Z","cursor":"40812040603-40812040602007","eventsHeld":6,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":1,"errorEvents":0,"labels":[{"label":"Cart","source":"zustand","events":6,"msSinceLastChange":103,"ended":"at event 40812040602007: its report was stopped, and get_state no longer shows it"}],"labelledPods":[]}'>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **A store made by the reporter after `stopReporting()`** is reported afresh: the label is live again.
- **The other stores the reporter made** go quiet, and let go of the store at their next change: their `setState` is put back then, if no middleware has put one of its own over it since.
- **When to call it**: when a store is thrown away while the program goes on (a store made per request on a server, a store of one component that unmounts, the store of one test), so that the agent is not shown a store nobody uses.

```ts
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

// A store per request, or per test: its reporter is made with it, and stopped with it
export function makeCartStore() {
  const reporter = zustandReporter({ identify: 'Cart' });
  const store = createStore<Cart>()(
    devtools(
      reporter((set) => ({
        items: [],
        add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      })),
    ),
  );
  return { store, stopReporting: reporter.stopReporting };
}
```

**A store per component** (a context's provider, one store per editor) is not ended from an effect's cleanup: under StrictMode in development, React runs the cleanup and then the effect again, and the report would stay ended. Left as it is, the label shows the last store that changed, also after its component unmounts, until another store under the label changes. Several instances open at once each make a store under the label, and the label shows the one that changed last; to read each on its own, build the label from what tells them apart, `Draft 1`, `Draft 2`.

<p class="next">Next <a href="/libraries/zustand/privacy-and-cost">What never leaves, and what it costs</a></p>
