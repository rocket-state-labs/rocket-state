---
title: What the agent reads of a TanStack Query query
description: One label per query, under its key - its state as TanStack Query's devtools name it, its status, data, error and observers, every step of its life from the first mount to garbage collection, and why a fetch carries no origin.
---

# A query's life

<p class="lede">Your agent reads each query the way you read it in TanStack Query's devtools: under its key, with the word devtools would show, its data and its error, and every step it took, in the order the cache took them. Every example on this page is what the server returned for a real client.</p>

<TanStackQueryLife />

## One label per query {#labels}

Each query of the cache is a label of its own, `<identify> <queryHash>`: the name you gave the client, then the library's own string of the query's key. `['orders']` is `Queries ["orders"]`, `['order', 7]` is `Queries ["order",7]`, and `['todos', { page: 1 }]` is `Queries ["todos",{"page":1}]`.

- **A label is made as a session first sees the query**, with the action `added`, and ends as the cache removes it. A query the cache held before the session started is reported as the session starts, with no action.
- **A path of it is quoted**, since the label holds brackets: `["Queries [\"orders\"]"].data[0].item`. The server writes every path that way, and `get_state` takes it back as it is.
- **The agent filters by it exactly**: `wait_for_event` with `label: 'Queries ["orders"]'` waits for that query alone, and `find_in_state` with `text: "orders"` finds it among the others.
- **One label per query keeps each report small.** A change of one query sends that query, never the whole cache.

## What a query holds {#value}

`get_state` of one query whose fetch failed three times, its last answer a 404:

<HubResult tool="get_state" call='path: "[\"Queries [\\\"order\\\",7]\"]"' open="state" result='{"cursor":"20771126854-20771126853007","path":"[\"Queries [\\\"order\\\",7]\"]","state":{"queryKey":["order",7],"state":"stale","status":"error","fetchStatus":"idle","isStale":true,"isInvalidated":true,"observers":1,"dataUpdatedAt":0,"error":"AxiosError: Request failed with status code 404","errorUpdatedAt":1797013127422,"fetchFailureCount":3,"fetchFailureReason":"AxiosError: Request failed with status code 404"}}'>
<template #queryKey>The key, as your code wrote it.</template>
<template #state>The word TanStack Query's devtools show: <code>fetching</code>, <code>inactive</code>, <code>paused</code>, <code>stale</code> or <code>fresh</code>. <a href="#state">Below</a>.</template>
<template #status>Whether it has data: <code>pending</code>, <code>success</code> or <code>error</code>. TanStack Query 4's <code>loading</code> is written <code>pending</code>, so an agent reads one word on both majors.</template>
<template #fetchStatus>Whether its function runs: <code>fetching</code>, <code>paused</code> (waiting for the network) or <code>idle</code>.</template>
<template #isStale>TanStack Query's own <code>query.isStale()</code>.</template>
<template #observers>How many observers read it: a <code>useQuery</code> each, mounted.</template>
<template #dataUpdatedAt>When data last arrived, in milliseconds since 1970: <code>0</code>, never. No <code>data</code> field: it has none.</template>
<template #error>The last error, as <code>"&lt;name&gt;: &lt;message&gt;"</code>. The request the <code>AxiosError</code> held was never sent.</template>
<template #fetchFailureCount>The tries that failed in the latest fetch (the first and two retries), and why the last one did.</template>
</HubResult>

- **`data`** is there once the query has some, as [`serializeData`](/libraries/tanstack-query/options#serializedata) returns it when you give one. **`errorUpdatedAt`** is the library's own time, like `dataUpdatedAt`.
- **`isInvalidated`** is `true` from an invalidation until the next success. TanStack Query 5 sets it on an error too.
- **`fetchMore`** is there while an infinite query fetches a page: `forward` or `backward`. [Infinite queries](/libraries/tanstack-query/changes#infinite).
- **`meta`** is there when the query has one, as you wrote it.
- **Nothing else of the `Query` object is sent**: not its options, not its observers, not its promise. The value is plain data the adapter builds.

## `state`, the word devtools show {#state}

TanStack Query's devtools give each query one word, by a rule in an order. The adapter writes the same word, by the same rule, into `state`:

| `state` | When |
| :-- | :-- |
| `fetching` | Its function is running, whatever else is true |
| `inactive` | No observer reads it: no mounted `useQuery`. It stays in the cache for `gcTime`, then goes |
| `paused` | It wants to fetch and waits for the network |
| `stale` | Its data is older than `staleTime`, it was invalidated, or it has none yet |
| `fresh` | None of those: a new mount, a window focus or a reconnect will not refetch it |

**A query nobody reads is `inactive`, and its `isStale` is TanStack Query's own answer for it**: `true` only when it has no data or was invalidated. In the life above, unmounting the list turned `isStale` from `true` to `false`, as `query.isStale()` says.

## Every step, in order {#steps}

The first mount of a list, and its answer, are four events: the cache makes the query, the list's observer subscribes, the fetch starts, the answer arrives.

<HubRows tool="list_events" call='since: "…"' caption="… stands for the label, [&quot;Queries [\&quot;orders\&quot;]&quot;].">
<HubRow type='tanstackQuery/Queries ["orders"]' action="added" changes='…' />
<HubRow type='tanstackQuery/Queries ["orders"]' action="observers" changes="….state inactive → stale, ….observers 0 → 1" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" changes="….state stale → fetching, ….fetchStatus idle → fetching" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" changes="….state fetching → fresh, ….status, ….fetchStatus, ….isStale, ….dataUpdatedAt, ….data" />
</HubRows>

- **`added` comes before the observer**: `useQuery` builds the query in the cache, then subscribes. Its value is `inactive` until then.
- **`observers`** is the action of every change of the count, and of nothing else: a mount, an unmount, a second component that reads the same key.
- **`stale`** is the action of a query whose staleness alone turned, with time, while something reads it: `staleTime` passed. TanStack Query works that out on a timer it sets in a browser only.
- **An event that changed nothing shown is not sent.** `useQuery` sets its observer's options at every render, and works its result out again; the adapter reports neither, unless what it shows changed. A burst of fifty queries, three observers each, is three hundred reports: `added`, three `observers`, `fetch` and `success` for each, out of more than six hundred events of the cache.

Every action the cache can dispatch, with what each looks like: [Fetches, failures and writes](/libraries/tanstack-query/changes).

## The label ends {#ending}

When the cache removes a query (its `gcTime` passed with no observer, `removeQueries()`, `queryClient.clear()`), its label ends:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type='tanstackQuery/Queries ["orders"]' action="observers" changes="….state stale → inactive, ….isStale true → false, ….observers 1 → 0" />
<HubRow type='tanstackQuery/Queries ["orders"]' flag="ended" note="600 ms later" />
</HubRows>

`get_state` no longer shows it, and answers a path of it with what happened:

```json
{
  "cursor": "51295242728-51295242727008",
  "path": "[\"Queries [\\\"orders\\\"]\"].data",
  "ended": "\"Queries [\"orders\"]\" ended at event 51295242727008: its report was stopped (a store disconnected, a component unmounted), so it holds no state now. A new report under that label brings it back."
}
```

- **A query made again under the same key** (the list mounts again) is a new label, from `added`: the agent reads a fresh life, not the old one's last state.
- **An observer that outlived its query** (it was removed while a component still read it) makes a new query when it fetches again, reported the same way.
- **`status` says when each label ended**, and keeps counting its events. [Clients, labels and sessions](/libraries/tanstack-query/clients).

## No origin for a fetch {#no-origin}

The cache says what happened to a query, never why a fetch started: a mount, a window focus, a reconnect, an interval and an invalidation each dispatch the same `fetch`. So the adapter guesses nothing, and a fetch carries no `origin`. The order says it instead. Here the network came back while one query waited for it, and the cache refetched two others on its own:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type='tanstackQuery/Queries ["stock"]' action="fetch" changes="….state stale → paused, ….fetchStatus idle → paused" />
<HubRow type='tanstackQuery/Queries ["stock"]' action="pause" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="fetch" changes="….state stale → fetching, ….fetchStatus idle → fetching" />
<HubRow type='tanstackQuery/Queries ["catalogue"]' action="fetch" changes="….state stale → fetching, ….fetchStatus idle → fetching" />
<HubRow type='tanstackQuery/Queries ["stock"]' action="continue" changes="….state paused → fetching, ….fetchStatus paused → fetching" />
</HubRows>

- **`invalidate` then `fetch` of the same query** is an invalidation. **`observers` then `fetch`** is a mount.
- **A `success` the app wrote itself** has an origin: `setQueryData`. [Your own writes](/libraries/tanstack-query/changes#set-query-data).
- **With `trackCalls: true`**, every report made while one of the client's calls runs has that call as its origin: an `invalidateQueries` names the `invalidate` and the `fetch` it caused. [Calls of the client](/libraries/tanstack-query/calls#origins).

<p class="next">Next <a href="/libraries/tanstack-query/changes">Fetches, failures and writes</a></p>
