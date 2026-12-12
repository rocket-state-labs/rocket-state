---
title: Several TanStack Query clients, labels and sessions
description: How the MCP server shows two query clients, a client made twice under one name, a session that starts after the client, and a report that ends, label by label.
---

# Clients, labels and sessions

<p class="lede">A label is the name the agent asks for, and it always shows one query of one client: the one your app is using. Two clients each get their names; a client made twice hands its labels to the one that changes; a session that starts late is told what the cache holds; a report that ends says so.</p>

## Several clients {#several}

Give each client its own `identify`. They report to the one session, beside every other library's stores and Rocket State's pods, and the agent reads each by its labels:

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const shopClient = new QueryClient();
export const adminClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(shopClient, { identify: 'Shop' });
  reportQueryClient(adminClient, { identify: 'Admin' });
}
```

`['orders']` of each is then `Shop ["orders"]` and `Admin ["orders"]`, and each has its `mutations` label. `status` lists every label with its source, `tanstackQuery`, how many events it has and how long since it changed; the session's `only` and `except` keep labels in or out by name, matched whole.

## Two clients under one name {#same-name}

The server keeps one value per label. When two clients report under one name, each label shows the client that **made or changed it last**, and the other's goes quiet until it changes. That is what a client made again needs: hot reload running the module again, or a client made in a component the app keeps the second of. In development, the first time a label is taken this way while a session is on, the console says so, once per label (for the first three labels of a program):

```text
Rocket State: two stores are reported as "Queries mutations" (tanstackQuery, then tanstackQuery);
the server shows the one that changed last. Give each its own label, or stop reporting the one
not in use. (Under React's StrictMode, a store made in a useState initializer is made twice.)
Rocket State: two stores are reported as "Queries ["orders"]" (tanstackQuery, then tanstackQuery);
the server shows the one that changed last. Give each its own label, or stop reporting the one
not in use. (Under React's StrictMode, a store made in a useState initializer is made twice.)
```

- **A client made in a component is reported from a component**, with `useQueryClient()` and an effect whose cleanup ends the report: then only the client in use reports. [A client made in a component](/libraries/tanstack-query/setup#in-a-component).
- **A client made per request on a server** takes the labels over at each request and stays subscribed: report the browser's alone. [Next.js](/libraries/tanstack-query/setup#nextjs).

## A session that starts later {#late-session}

The adapter reads nothing until a session is on. When one starts, it is told what the cache holds then: every query, each as it is, with no action, and the mutations.

- **Queries made while no session was on** are told to the next session that starts, the same way; a query made and removed in between is never sent.
- **A reload is a new session**: the server numbers its events on from the last, and `wait_for_event` with an older cursor says `sessionRestarted`.
- **Two clients reported, one session**: one program has one session, which every client and every library reports to.

## Ending the report {#ending}

The function `reportQueryClient()` returns ends the report: it stops listening to both caches, puts back the methods `trackCalls` replaced, and tells the session that each label ended. The client goes on working as before.

<HubRows tool="list_events" call='since: "…"'>
<HubRow type='tanstackQuery/Queries ["orders"]' flag="ended" />
<HubRow type="tanstackQuery/Queries mutations" flag="ended" />
<HubRow type="tanstackQuery/Queries calls" flag="ended" />
</HubRows>

`get_state` no longer shows the labels, and `status` says when each ended:

<HubResult tool="status" open="labels.2" result='{"running":true,"url":"http://127.0.0.1:49196","appsReportTo":"http://127.0.0.1:49196/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:18:49.440Z","lastReportReceived":"2026-12-11T18:18:49.625Z","cursor":"17750319785-17750319784013","eventsHeld":13,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Queries calls","source":"tanstackQuery","events":5,"msSinceLastChange":61,"ended":"at event 17750319784013: its report was stopped, and get_state no longer shows it"},{"label":"Queries mutations","source":"tanstackQuery","events":2,"msSinceLastChange":61,"ended":"at event 17750319784012: its report was stopped, and get_state no longer shows it"},{"label":"Queries [\"orders\"]","source":"tanstackQuery","events":6,"msSinceLastChange":61,"ended":"at event 17750319784011: its report was stopped, and get_state no longer shows it"}],"labelledPods":[]}'>
<template #source>The adapter every label of a query client comes from.</template>
<template #events>Every event the label had, from <code>added</code> to its end.</template>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **Calling it twice ends each label once.**
- **When to call it**: when a client is thrown away while the program goes on (the client of one test, a provider that unmounts), so that the agent is not shown queries nobody uses. A query's own label ends without it, as the cache removes the query: [The label ends](/libraries/tanstack-query/queries#ending).

<p class="next">Next <a href="/libraries/tanstack-query/options">Choose what is reported</a></p>
