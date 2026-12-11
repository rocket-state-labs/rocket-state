---
title: What the agent reads of TanStack Query mutations
description: The latest twenty mutations under one label, with their key, status, variables, data and error, every step each takes, an optimistic update and its rollback in order, a mutation paused offline, and what is never sent.
---

# Mutations

<p class="lede">Every mutation your app runs is read with its key, what it was called with, what it answered, and each step it took, in order with what it did to your queries: the agent sees an `onSuccess` invalidate a list and the list refetch, before the mutation itself is done.</p>

## One label, the latest twenty {#label}

The mutations share one label, `<identify> mutations`: the latest twenty the cache holds, the newest last, each under its `mutationId`. `get_state` after an order was placed:

<HubResult tool="get_state" call='path: "Queries mutations"' open="state.1" result='{"cursor":"64757248001-64757248000011","path":"Queries mutations","state":{"1":{"mutationKey":["placeOrder"],"status":"success","isPaused":false,"failureCount":0,"failureReason":null,"error":null,"submittedAt":1797013128313,"variables":{"item":"Antenna"},"data":{"id":3,"item":"Antenna"}}}}'>
<template #mutationKey>The key you gave <code>useMutation</code>, if any.</template>
<template #status><code>idle</code>, <code>pending</code>, <code>success</code> or <code>error</code>. TanStack Query 4's <code>loading</code> is written <code>pending</code>.</template>
<template #isPaused><code>true</code> while it waits for the network.</template>
<template #failureCount>The tries that failed, and why the last did, as <code>"&lt;name&gt;: &lt;message&gt;"</code>.</template>
<template #submittedAt>When <code>mutate</code> was called (TanStack Query 5).</template>
<template #variables>What the app passed to <code>mutate</code>, with every secret by name redacted.</template>
<template #data>What it answered, as <code>serializeData</code> returns it when you give one.</template>
</HubResult>

- **`scope`** is there for a mutation given one (`scope: { id: 'todos' }`): the mutations of one scope run one after another.
- **The label is there from the start**, `{}` while there is none, so the agent can wait on it.
- **Twenty, then the oldest goes.** A mutation the cache removes (its `gcTime` passed, or `getMutationCache().clear()`) leaves the list at once.

## Every step of a mutation {#steps}

Each change of a mutation is an event of the label, its action naming the mutation: `{ type, mutationId, mutationKey }`, `mutationKey` when it has one. A mutation whose `onSuccess` invalidates the list, and returns the promise:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "added", mutationId: 1, mutationKey: ["placeOrder"] }' changes='Queries mutations["1"]' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 1, mutationKey: ["placeOrder"] }' changes='Queries mutations["1"].status, ….submittedAt, ….variables' />
<HubRow type='tanstackQuery/Queries ["orders"]' action="invalidate" changes="….isInvalidated" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" changes="….state, ….fetchStatus" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" changes="….state, ….fetchStatus, ….isInvalidated, ….data[2], ….dataUpdatedAt" />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "success", mutationId: 1, mutationKey: ["placeOrder"] }' changes='Queries mutations["1"].status, ….data' />
</HubRows>

- **The mutation's `success` comes last**, after the refetch: TanStack Query marks a mutation done once the promise its `onSuccess` returned has settled. A mutation whose `success` never comes is often waiting on that promise.
- **The actions**: `added` (the cache made it), `pending` (it runs, also when `onMutate`'s result is stored on it), `success`, `error`, `failed` (a try failed and will be retried), `pause` and `continue`, and `removed`.
- **The order is the library's.** The mutations and the queries report to one session, so one list holds them in the order they happened.

## An optimistic update and its rollback {#optimistic}

The pattern TanStack Query's guide teaches: cancel the list's fetches, write the new list, keep the old one, and write it back on an error. Each write is a `success` with the origin `setQueryData`, and the mutation's `error` comes last:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "added", mutationId: 2, mutationKey: ["cancelOrder"] }' changes='Queries mutations["2"] → { mutationKey: ["cancelOrder"], status: "idle", … }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 2, mutationKey: ["cancelOrder"] }' changes='….status "idle" → "pending", ….variables → 3' />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" note='origin "setQueryData"' changes='….data[2] { id: 3, item: "Antenna" } → removed' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 2, mutationKey: ["cancelOrder"] }' changes="….submittedAt" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" note='origin "setQueryData"' changes='….data[2] → { id: 3, item: "Antenna" }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "error", mutationId: 2, mutationKey: ["cancelOrder"] }' changes='….status "pending" → "error", ….failureCount 0 → 1, ….error → "Error: Order 3 has shipped"' />
</HubRows>

- **The `cancelQueries()` that opens it** reported nothing here: no fetch of the list was running. When one is, it is a `cancelled` event, and without that call an answer can land after the write and undo it: [An optimistic update, found step by step](/libraries/tanstack-query/worked-session).
- **`onMutate`'s result, the `context`, is never sent.** It is most often a copy of the list before the write, which the query's own events already show.

## Paused offline {#paused}

Offline, a mutation waits for the network: `pending` with `isPaused: true`, then `pause`, then `continue` and its end once the network is back.

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 3, mutationKey: ["saveDraft"] }' changes='….status, ….isPaused, ….submittedAt, ….variables' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pause", mutationId: 3, mutationKey: ["saveDraft"] }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "continue", mutationId: 3, mutationKey: ["saveDraft"] }' changes="….isPaused" note="the network is back" />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "success", mutationId: 3, mutationKey: ["saveDraft"] }' changes="….status, ….data" />
</HubRows>

`get_state` while it waits holds the draft it will send: `"variables": "Two fuel cells"`, `"status": "pending"`, `"isPaused": true`. A mutation stuck so is waiting for a network TanStack Query believes is gone.

## Removed from the cache {#removed}

`getMutationCache().clear()`, or a finished mutation's `gcTime` passing: one `removed` for each, and the mutation leaves the list.

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "removed", mutationId: 1, mutationKey: ["placeOrder"] }' changes='Queries mutations["1"], Queries mutations["2"], Queries mutations["3"], Queries mutations["4"]' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "removed", mutationId: 2, mutationKey: ["cancelOrder"] }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "removed", mutationId: 3, mutationKey: ["saveDraft"] }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "removed", mutationId: 4, mutationKey: ["login"] }' />
</HubRows>

`clear()` empties the cache before it tells each removal, so the first event carries every change and the others name what went. A mutation removed while it ran reports nothing more.

## What a mutation sends {#mutation-value}

`variables` are what your code passed to `mutate`, and `data` what the server answered: a sign-in's password, a token. A value under a key that names a secret is redacted in the app, before it is sent:

<HubResult tool="list_events" call='since: "…", detail: "changes"' open="events.1" result='{"events":[{"id":64757248000023,"msSinceSessionStart":526,"type":"tanstackQuery/Queries mutations","action":{"type":"added","mutationId":4,"mutationKey":["login"]},"changes":[{"path":"Queries mutations[\"4\"]","after":{"mutationKey":["login"],"status":"idle","isPaused":false,"failureCount":0,"failureReason":null,"error":null,"submittedAt":0}}]},{"id":64757248000024,"msSinceSessionStart":526,"type":"tanstackQuery/Queries mutations","action":{"type":"pending","mutationId":4,"mutationKey":["login"]},"changes":[{"path":"Queries mutations[\"4\"].status","before":"idle","after":"pending"},{"path":"Queries mutations[\"4\"].submittedAt","before":0,"after":1797013128692},{"path":"Queries mutations[\"4\"].variables","after":{"email":"ada@orbit.supply","password":{"__type":"Redacted"}}}]},{"id":64757248000025,"msSinceSessionStart":527,"type":"tanstackQuery/Queries mutations","action":{"type":"success","mutationId":4,"mutationKey":["login"]},"changes":[{"path":"Queries mutations[\"4\"].status","before":"pending","after":"success"},{"path":"Queries mutations[\"4\"].data","after":{"user":"ada","accessToken":{"__type":"Redacted"}}}]}],"cursor":"64757248001-64757248000025"}'>
<template #changes>The password never left the app. The token its answer carried is redacted the same way, in <code>data</code>.</template>
</HubResult>

A secret under a name the list does not know is sent as it is. Leave such a mutation out entirely with [`shouldReportMutation`](/libraries/tanstack-query/options#shouldreportmutation), or its answer with [`serializeData`](/libraries/tanstack-query/options#serializedata). [What never leaves](/libraries/tanstack-query/privacy-and-cost#redaction).

<p class="next">Next <a href="/libraries/tanstack-query/calls">Calls of the client</a></p>
