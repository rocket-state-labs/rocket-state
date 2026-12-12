---
title: Your TanStack Query cache, read by your coding agent
description: Report a TanStack Query client to the Rocket State MCP server, so a coding agent reads every query and mutation, each fetch, success, error and invalidation in the order the cache made them, and the calls that matched nothing.
---

# Your TanStack Query cache, read by your coding agent

<p class="lede">Keep TanStack Query. Hand your client to one function, and the coding agent driving your app reads the cache the way you read TanStack Query's devtools, without a screen: every query under its key, the moment it went fetching, fresh, stale or inactive, each mutation and its variables, and an invalidation that matched no query at all. TanStack Query 4 and 5, every release that can be installed, every framework.</p>

<HubHero library="tanstack-query" lines="tanstack-query" imports="reportQueryClient" fact="Imports nothing of TanStack Query" fact-text="It listens to the two caches of the client you hand it, never changes a query, and never throws into the library." />

## An agent at work on a TanStack Query app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="tanstack-query" />
</div>

Two sessions on one app whose cart is server state. In the first, the cart badge stays at 0: the agent clicks, reads that the mutation `addItem` succeeded and that `["cart"]` came back with one item, and so knows the fault is in the badge, which read the cart with `getQueryData` and never subscribed. In the second, it adds a coupon and checks it in the running app: `applyCoupon` succeeded, `["cart"]` was refetched, and its `data.total` went from 40 to 36. Neither answer is on the screen. Both are in the cache.

## What the agent reads {#what-it-reads}

Every query is a label the agent reads by its key. This is a list's query once it was answered, as `npx rocket-state mcp` returned it to `get_state`; every change to it is an event, with TanStack Query's own action ([an agent finding an invalidation that matched nothing](/libraries/tanstack-query/calls#matched)):

<HubResult tool="get_state" call='path: "[\"Queries [\\\"orders\\\"]\"]"' open="state" result='{"cursor":"51295242728-51295242727005","path":"[\"Queries [\\\"orders\\\"]\"]","state":{"queryKey":["orders"],"state":"fresh","status":"success","fetchStatus":"idle","isStale":false,"isInvalidated":false,"observers":1,"data":[{"id":1,"item":"Fuel cell"},{"id":2,"item":"Heat shield"}],"dataUpdatedAt":1797013125946,"error":null,"errorUpdatedAt":0,"fetchFailureCount":0,"fetchFailureReason":null}}'>
<template #queryKey>One label per query: the name you gave the client, then the query's key, <code>Queries ["orders"]</code>.</template>
<template #state>The word TanStack Query's devtools would show: <code>fetching</code>, <code>inactive</code>, <code>paused</code>, <code>stale</code> or <code>fresh</code>.</template>
<template #observers>How many mounted <code>useQuery</code> read it.</template>
<template #data>What the server answered, redacted by name and trimmed as you choose.</template>
<template #error>The last error, as its name and message, never the request it holds.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a query client:

<Cards>
<Card title="A query's life" href="/libraries/tanstack-query/queries">Each query under its key: its state as devtools name it, its data and error, and its label from the first mount to garbage collection.</Card>
<Card title="Fetches, failures and writes" href="/libraries/tanstack-query/changes">Every action the cache dispatches: retries, cancellations, a pause offline, hydration, an infinite query's next page, your setQueryData.</Card>
<Card title="Mutations" href="/libraries/tanstack-query/mutations">The latest twenty, their variables and their status, in order with the refetch their onSuccess waited for.</Card>
<Card title="Calls of the client" href="/libraries/tanstack-query/calls">invalidateQueries and the six other calls, each with the queries it matched, and the reports it caused.</Card>
</Cards>

## Three steps {#three-steps}

**1. The client is reported**, under a name, where you make it:

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
}
```

**2. The app turns the session on**, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

**3. The agent gets the server.** It ships in the package; your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your client](/libraries/tanstack-query/setup#agent).

<p class="next">Next <a href="/libraries/tanstack-query/setup">Connect your client</a></p>
