---
title: The calls of a TanStack Query client, read by your agent
description: With trackCalls, every invalidateQueries, refetchQueries, resetQueries, removeQueries, cancelQueries, setQueryData and setQueriesData call is an event with its filters and how many queries it matched, and the reports it caused name it as their origin.
---

# Calls of the client

<p class="lede">The cache says what happened to a query, never which line of your code made it happen, and a call whose key matches no query makes it say nothing at all. With <code>trackCalls: true</code> your agent reads the calls themselves: each one, its filters, how many queries it matched, and what it caused.</p>

## `trackCalls` {#track-calls}

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
}
```

Seven methods of the client are noted as they are called: `invalidateQueries`, `refetchQueries`, `resetQueries`, `removeQueries`, `cancelQueries`, `setQueryData` and `setQueriesData`. Your code calls them as before, from a component's `useQueryClient()`, a mutation's `onSuccess` or a module: the client is the same object.

## A call that matched nothing {#matched}

The bug the cache cannot show: an invalidation whose key is not the query's. An order is placed, and the list never shows it:

<TanStackQueryAgentReplay />

The mutation succeeded, its `onSuccess` called `invalidateQueries({ queryKey: ['order'] })`, and the list's key is `['orders']`. A call that matches nothing changes nothing in the cache, so the cache tells nobody, and devtools have nothing to show. With `trackCalls` it is one event of the label `<identify> calls`, opened here with `get_event`:

<HubResult tool="get_event" call="id: 22924105928007" result='{"id":22924105928007,"msSinceSessionStart":143,"type":"tanstackQuery/Queries calls","action":{"type":"invalidateQueries","matched":0},"changes":[{"path":"Queries calls[0]","after":{"method":"invalidateQueries","filters":{"queryKey":["order"]},"matched":0}}],"valueNotShown":"The whole value after this event: include: \"value\" adds it"}'>
<template #action>The method, and how many queries its filters matched: none.</template>
<template #changes>The call as the label keeps it: the method, the plain part of its filters, and the count.</template>
</HubResult>

- **`matched` is counted before the call runs**, with the cache's own `findAll(filters)`, so a `removeQueries` still says how many it removed.
- **An agent asks for these at once**: `wait_for_event` with `label: "Queries calls"`, or `action: "invalidateQueries"`.
- **`matched: 0` is the answer** to "I invalidated and nothing refetched", "I removed it and it is still there", "I set the data and the screen did not change" (a `setQueryData` under a new key makes a new query: `matched: 0`, then `added`).

## What each call caused {#origins}

Every query report made while a tracked call runs has the call as its `origin`. What the call starts and finishes later, a refetch's answer, has none:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="tanstackQuery/Queries calls" action='{ type: "invalidateQueries", matched: 1 }' changes="Queries calls[1]" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="invalidate" origin="invalidateQueries" changes="….isInvalidated" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" origin="invalidateQueries" changes="….state, ….fetchStatus" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" changes="….state, ….fetchStatus, ….isInvalidated, ….dataUpdatedAt" note="22 ms later" />
</HubRows>

- **A call the library makes inside another is part of it.** `invalidateQueries` refetches through `refetchQueries`: one call is noted, and the `fetch` names `invalidateQueries`.
- **A write keeps its own origin.** `setQueriesData` calls `setQueryData` once per query it matched: the call noted is `setQueriesData`, and each query's `success` says `setQueryData`, as every write of the app's does.

## The calls' label {#calls-label}

`<identify> calls` holds the latest twenty, the newest last. `get_state` after one call of each method:

```json
{
  "cursor": "22924105929-22924105928024",
  "path": "Queries calls",
  "state": [
    { "method": "invalidateQueries", "filters": { "queryKey": ["order"] }, "matched": 0 },
    { "method": "invalidateQueries", "filters": { "queryKey": ["orders"] }, "matched": 1 },
    { "method": "setQueryData", "filters": { "queryKey": ["order", 3], "exact": true }, "matched": 0 },
    { "method": "setQueriesData", "filters": { "queryKey": ["order"] }, "matched": 1 },
    { "method": "refetchQueries", "filters": { "type": "active" } },
    { "method": "resetQueries", "filters": { "predicate": true } },
    { "method": "cancelQueries", "filters": { "queryKey": ["orders"], "exact": true }, "matched": 1 },
    { "method": "removeQueries", "filters": { "queryKey": ["order", 3] }, "matched": 1 }
  ]
}
```

- **`filters` is their plain part**: `queryKey`, `exact`, `type`, `refetchType` and `stale`. A `setQueryData` is its key, `exact: true`.
- **A `predicate` is written `predicate: true`**, and never called by the adapter.
- **`matched` is left out where counting would run your code**: a `predicate`, or a `type` of `active` or `inactive`, which asks each observer's `enabled`. Your functions run exactly as often as without the adapter.
- **TanStack Query 4's form, a key first** (`invalidateQueries(['orders'], { exact: true })`), is read as `{ queryKey, exact }`.

The same calls as events, each with what it did:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="tanstackQuery/Queries calls" action='{ type: "setQueryData", matched: 0 }' changes="Queries calls[2]" />
<HubRow type='tanstackQuery/Queries ["order",3]' action="added" origin="setQueryData" />
<HubRow type='tanstackQuery/Queries ["order",3]' action="success" origin="setQueryData" changes="….status, ….isStale, ….dataUpdatedAt, ….data" />
<HubRow type="tanstackQuery/Queries calls" action='{ type: "setQueriesData", matched: 1 }' changes="Queries calls[3]" />
<HubRow type='tanstackQuery/Queries ["order",3]' action="success" origin="setQueryData" changes="….data.shipped" />
<HubRow type="tanstackQuery/Queries calls" action='{ type: "refetchQueries" }' changes="Queries calls[4]" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" origin="refetchQueries" changes="….state, ….fetchStatus" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" changes="….state, ….fetchStatus, ….dataUpdatedAt" />
<HubRow type="tanstackQuery/Queries calls" action='{ type: "resetQueries" }' changes="Queries calls[5]" />
<HubRow type='tanstackQuery/Queries ["order",3]' action="setState" origin="resetQueries" changes="….status, ….isStale, ….data, ….dataUpdatedAt" />
<HubRow type="tanstackQuery/Queries calls" action='{ type: "cancelQueries", matched: 1 }' changes="Queries calls[6]" />
<HubRow type="tanstackQuery/Queries calls" action='{ type: "removeQueries", matched: 1 }' changes="Queries calls[7]" />
<HubRow type='tanstackQuery/Queries ["order",3]' flag="ended" />
</HubRows>

The `cancelQueries` matched the list and found no fetch running, so it changed nothing: the call is there, and nothing after it.

## What it changes of your client {#what-it-changes}

`trackCalls` is the one option that changes something of the app's: while the report lasts, the seven methods are replaced on the client itself, as properties of the instance over its class's.

- **Each call is passed on as it was made**, its result and its errors untouched: the promise `invalidateQueries` returns is the library's.
- **While no session is on**, a call is passed on and noted nowhere.
- **The function `reportQueryClient()` returns puts each method back**, unless something replaced it since (a test's spy set after the report is left as it is). A method the client held as its own before is put back as it was.
- **Without `trackCalls`, nothing of the client is replaced**, and there is no `<identify> calls` label.

<p class="next">Next <a href="/libraries/tanstack-query/clients">Clients, labels and sessions</a></p>
