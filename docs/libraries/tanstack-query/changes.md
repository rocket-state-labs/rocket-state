---
title: Fetches, failures and writes, read by your agent
description: Every action TanStack Query's cache dispatches, as the agent reads it - a fetch and its success, a failed try and its retry, an error, a cancelled fetch, a pause offline, an invalidation, your setQueryData, hydration and an infinite query's next page.
---

# Fetches, failures and writes

<p class="lede">Every change of a query is an event with TanStack Query's own action: the fetch, the answer, each try that failed, the cancel, the pause offline, the invalidation and your own writes. This page is what each one looks like to the agent, from real runs.</p>

## Every action {#actions}

| Action | What happened |
| :-- | :-- |
| `added` | The cache made the query while a session is on. One it held before is first reported with no action |
| `observers` | The number of observers changed: a `useQuery` mounted or unmounted |
| `fetch` | Its function started (or, offline, wants to start: `state` is `paused`) |
| `success` | Data arrived. With the origin `setQueryData`, your code wrote it |
| `failed` | A try failed and will be retried: `failureCount`, and the error's `message` |
| `error` | The fetch failed for good: the error's `message` |
| `cancelled` | A fetch was cancelled |
| `invalidate` | `invalidateQueries` marked it |
| `pause`, `continue` | A fetch waits for the network, and goes on |
| `setState` | Its state was written whole: a hydration into a query that existed, a reset |
| `stale` | Only its staleness turned, with time, while something reads it |
| `ended` (a field, not an action) | The cache removed it |

The agent waits for any of them by name: `wait_for_event` with `action: "error"`, `action: "success"`, `label: 'Queries ["orders"]'`.

## A failed try, and the error {#failures}

TanStack Query retries a failed fetch (three times by default in a browser). Each failed try is an event, `failed`, and the last is `error`:

<HubRows tool="list_events" call='since: "…"' caption="A query with retry: 2. … stands for its label.">
<HubRow type='tanstackQuery/Queries ["order",7]' action="fetch" changes="….state, ….fetchStatus" />
<HubRow type='tanstackQuery/Queries ["order",7]' action='{ type: "failed", failureCount: 1, message: "AxiosError: Request failed with status code 503" }' changes="….fetchFailureCount, ….fetchFailureReason" />
<HubRow type='tanstackQuery/Queries ["order",7]' action='{ type: "failed", failureCount: 2, message: "AxiosError: Request failed with status code 503" }' changes="….fetchFailureCount" />
<HubRow type='tanstackQuery/Queries ["order",7]' action='{ type: "error", message: "AxiosError: Request failed with status code 404" }' changes="….state, ….status, ….fetchStatus, ….isInvalidated, ….error, ….errorUpdatedAt, ….fetchFailureCount, ….fetchFailureReason" />
</HubRows>

The error, opened with `get_event`:

<HubResult tool="get_event" call="id: 20771126853007" result='{"id":20771126853007,"msSinceSessionStart":77,"type":"tanstackQuery/Queries [\"order\",7]","action":{"type":"error","message":"AxiosError: Request failed with status code 404"},"changes":[{"path":"[\"Queries [\\\"order\\\",7]\"].state","before":"fetching","after":"stale"},{"path":"[\"Queries [\\\"order\\\",7]\"].status","before":"pending","after":"error"},{"path":"[\"Queries [\\\"order\\\",7]\"].fetchStatus","before":"fetching","after":"idle"},{"path":"[\"Queries [\\\"order\\\",7]\"].isInvalidated","before":false,"after":true},{"path":"[\"Queries [\\\"order\\\",7]\"].error","before":null,"after":"AxiosError: Request failed with status code 404"},{"path":"[\"Queries [\\\"order\\\",7]\"].errorUpdatedAt","before":0,"after":1797013127422},{"path":"[\"Queries [\\\"order\\\",7]\"].fetchFailureCount","before":2,"after":3},{"path":"[\"Queries [\\\"order\\\",7]\"].fetchFailureReason","before":"AxiosError: Request failed with status code 503","after":"AxiosError: Request failed with status code 404"}],"valueNotShown":"The whole value after this event: include: \"value\" adds it"}'>
<template #action>The error's name and message. The <code>AxiosError</code> held the request and its <code>Authorization</code> header; neither left the app.</template>
<template #changes>The query's error, and the count of tries: three, the first two 503s and the last a 404.</template>
</HubResult>

- **An error is written `"<name>: <message>"`** wherever it has a message (an `Error`, or any object with a string `message`, named `Error` when it has no name), in the action, in `error` and in `fetchFailureReason`. What it holds beside is never sent.
- **What is thrown without a message is sent as it is**: `throw { status: 404 }` is `{ status: 404 }`. A secret in it would be sent too: throw errors.
- **A failed query is not a thrown error.** The query catches what its function threw, so the event has no `error` field of its own and `status` does not count it: the agent finds failed queries with `action: "error"`.
- **`failed` carries the count from every release**; its `message`, and `fetchFailureReason`, from TanStack Query 4.13.0. [Tested releases](/libraries/tanstack-query/releases#by-version).

## A cancelled fetch {#cancelled}

`cancelQueries()`, or the last observer unmounting while a fetch that reads its `signal` runs: the fetch stops, and the query goes back to the state it had before it. One event, `cancelled`:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" changes="….state stale → fetching, ….fetchStatus idle → fetching" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="cancelled" changes="….state fetching → stale, ….fetchStatus fetching → idle" />
</HubRows>

- **The data it had is kept**, and nothing else changes: `status` stays `success`. A first fetch cancelled leaves the query `pending`, with no data.
- **`cancelQueries(filters, { revert: false })`** leaves the query with the error instead: still `cancelled`, with `status` `error` and `error` `"CancelledError"`.
- **Every release reads the same.** Before TanStack Query 5.85.2 the cache dispatches an `error` that carries a `CancelledError`; from 5.85.2 a `setState` that puts the query back. The adapter calls both `cancelled`.
- **No fetch running, no event.** A `cancelQueries()` that found nothing to stop changes nothing; with [`trackCalls`](/libraries/tanstack-query/calls) the call itself is an event.

## Paused, waiting for the network {#paused}

Offline, a query that wants to fetch waits. Its `fetch` leaves it `paused`, then `pause` says it waits, and `continue` that it goes on once the network is back:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type='tanstackQuery/Queries ["stock"]' action="fetch" changes="….state stale → paused, ….fetchStatus idle → paused" />
<HubRow type='tanstackQuery/Queries ["stock"]' action="pause" />
<HubRow type='tanstackQuery/Queries ["stock"]' action="continue" changes="….state paused → fetching, ….fetchStatus paused → fetching" />
<HubRow type='tanstackQuery/Queries ["stock"]' action="success" changes='….state fetching → stale, ….status pending → success, …, ….data → { fuelCells: 12 }' />
</HubRows>

`pause` changes nothing shown, and is still an event: it names what the query waits for. A query that never leaves `paused` is waiting for a network TanStack Query believes is gone. Mutations pause the same way: [Mutations](/libraries/tanstack-query/mutations#paused).

## Your own writes: `setQueryData` {#set-query-data}

What your code writes into the cache (`setQueryData`, `setQueriesData`, an optimistic update and its rollback) is a `success` with the origin `setQueryData`, which no fetch ever has:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" note='origin "setQueryData"' changes='….status pending → success, ….isStale true → false, ….dataUpdatedAt, ….data → [{ id: 1, item: "Fuel cell" }, { id: 2, item: "Heat shield" }]' />
</HubRows>

So the agent tells a write of the app's from an answer of the server's at a glance, and finds the write that an answer overwrote: [An optimistic update, found step by step](/libraries/tanstack-query/worked-session).

## Invalidation {#invalidate}

`invalidateQueries()` marks each query it matches, `invalidate`, and refetches the ones something reads: `fetch`, then `success`.

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type='tanstackQuery/Queries ["orders"]' action="invalidate" changes="….isInvalidated false → true" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" changes="….state stale → fetching, ….fetchStatus idle → fetching" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" changes='…, ….isInvalidated true → false, ….data[2] → { id: 3, item: "Antenna" }, …' />
</HubRows>

An inactive query is marked and not refetched, so `invalidate` comes alone. A key that matches no query changes nothing, and the cache says nothing at all: [`trackCalls`](/libraries/tanstack-query/calls#matched) makes that call an event.

## Hydration {#hydration}

What a server prefetched and dehydrated reaches the browser's cache through `hydrate()` (or `<HydrationBoundary>`). A query it brings is reported once, as `added`, with its data and no fetch; newer data hydrated into a query that exists is `setState`:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type='tanstackQuery/Queries ["user"]' action="added" changes='… → { queryKey: ["user"], state: "inactive", status: "success", …, data: { name: "Ada" }, … }' />
<HubRow type='tanstackQuery/Queries ["user"]' action="setState" changes='….data.name "Ada" → "Ada Lovelace", ….dataUpdatedAt' />
</HubRows>

A `fetch` right after hydration is the client refetching what the server sent, often because the query's `staleTime` is `0` and a component mounted. `<HydrationBoundary>` may hydrate while it renders: the adapter then reports from inside that render, and never throws into it.

## Infinite queries {#infinite}

An infinite query is one query, its data `{ pages, pageParams }`. While it fetches a page, `fetchMore` says which way:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type='tanstackQuery/Queries ["catalogue"]' action="fetch" changes='….state stale → fetching, ….fetchStatus idle → fetching, ….fetchMore → "forward"' />
<HubRow type='tanstackQuery/Queries ["catalogue"]' action="success" changes='….fetchMore "forward" →, ….data.pages[1] → { page: 1, items: ["part 3", "part 4"] }, ….data.pageParams[1] → 1, …' />
</HubRows>

Every report of it sends all its pages again. A long list is better summed up: [`serializeData`](/libraries/tanstack-query/options#serializedata).

## A disabled query {#disabled}

`enabled: false`, or `skipToken` as its function (TanStack Query 5.25 and later): the query is `added` and observed, and never fetches. Its label holds `status: "pending"` and `fetchStatus: "idle"` for as long as it stays disabled: the answer to "why is this query's data never there".

## What is not reported {#not-reported}

- **What changes nothing shown**: an observer's options, set again at every render of `useQuery`; results worked out again to the same state.
- **A state twice.** A listener of your own that writes into the cache as it hears of a change writes inside TanStack Query's dispatch; the state the adapter then reads is reported once, with the write that made it.
- **A query removed before a session saw it**, and one [`shouldReportQuery`](/libraries/tanstack-query/options#shouldreportquery) left out.
- **`placeholderData` and `select`**: they belong to an observer's result, not to the query in the cache.

<p class="next">Next <a href="/libraries/tanstack-query/mutations">Mutations</a></p>
