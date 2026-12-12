---
title: Several Redux stores, labels and reloads
description: How the MCP server shows several Redux stores, a store made again by hot reload or React's StrictMode, a store made per request or per test, and a report that ends.
---

# Stores, labels and reloads

<p class="lede">A label is the name the agent asks for, and it always shows one store: the one your app is using. Several stores each get one; a store made twice by StrictMode or hot reload hands its label to the one that changes; a store that goes away says so.</p>

## Several stores {#several}

Give each store a reporter of its own, under a label of its own. They all report to the one session, beside the stores of any other library and Rocket State's pods, and the agent reads each by its label:

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const shop = createSlice({ name: 'shop', initialState: { items: [] as string[] }, reducers: {} });
const editor = createSlice({ name: 'editor', initialState: { text: '' }, reducers: {} });

export const shopStore = configureStore({
  reducer: { shop: shop.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});

export const editorStore = configureStore({
  reducer: { editor: editor.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Editor' })),
});
```

- **One click, every store it touched**: the events come in the order the stores changed, `redux/Shop` then `redux/Editor`.
- **`status` lists every label**, with its source, how many events it has, and how long since it changed.
- **`only` and `except`**, options of the session, keep a whole store in or out by its label, matched whole: `rocketStateMcp.enable({ except: ['Editor'] })`.
- **One reporter is for one store.** Given to two, it reports both under its one label, and the label shows the one that changed last.

## A store made again {#made-again}

The server keeps one value per label. When two stores report under one label, the label shows the one that was **made or changed last**, and the other goes quiet until it changes. That is what a store made again needs, whichever of the two your app goes on using:

| What makes it again | What the label shows |
| :-- | :-- |
| Hot reload runs the store's module again | The new store, from the moment it is made |
| React's StrictMode runs a `useState` initializer twice | The store the component keeps: it is the one that changes. React 19 keeps the first and React 18 the second; the label follows whichever changes |
| A `makeStore()` for each request, on a server | Each request's store, in turn. Turn the session on in the browser only: [Next.js](/libraries/redux/setup#where) |
| A store per test | Nothing at all while no session is on. With one, each test's store takes the label |

In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Shop" (redux, then redux); the server shows the one
that changed last. Give each its own label, or stop reporting the one not in use. (Under
React's StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then. When the two stores come from two different libraries, `status` also warns under the label.

Nothing piles up: the reporter holds no list of the stores it was given, only the one shown. A store your app throws away goes with its subscription, however many are made.

## Ending a report {#ending}

`stopReporting()` ends the reports of every store the reporter was given; the function `reportReduxStore()` returned ends that one. The store goes on working, and the reporter passes every action on as before. While a session is on, the agent is told the label ended:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="redux/Shop" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with `ended` rather than "nothing at"; `status` says when:

<HubResult tool="status" open="labels.0" result='{"running":true,"url":"http://127.0.0.1:60245","appsReportTo":"http://127.0.0.1:60245/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T17:36:16.233Z","lastReportReceived":"2026-12-11T17:36:16.273Z","cursor":"2364574895-2364574894003","eventsHeld":3,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Shop","source":"redux","events":3,"msSinceLastChange":22,"ended":"at event 2364574894003: its report was stopped, and get_state no longer shows it"}],"labelledPods":[]}'>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **`<label> selectors` ends with it.**
- **A store given to the reporter after `stopReporting()`** is reported afresh: the label is live again.
- **When to call it**: when a store is thrown away while the program goes on (a store made per request on a server, or the store of one test), so that the agent is not shown a store nobody uses.

```ts
import { configureStore, type Reducer } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

export function makeStore(reducer: Reducer<{ cart: string[] }>) {
  const reporter = reduxReporter({ identify: 'Shop' });
  const store = configureStore({
    reducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
  return { store, stopReporting: reporter.stopReporting };
}
```

<p class="next">Next <a href="/libraries/redux/options">Choose what is reported</a></p>
