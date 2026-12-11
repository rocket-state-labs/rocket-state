---
title: Your TanStack Query cache, read by your coding agent
description: Report a TanStack Query client to the Rocket State MCP server, so a coding agent reads every query and mutation, each fetch, success, error and invalidation in the order the cache made them, and the calls that matched nothing.
---

# Your TanStack Query cache, read by your coding agent

<p class="lede">Keep TanStack Query. Hand your client to one function, and the coding agent driving your app reads the cache the way you read TanStack Query's devtools, without a screen: every query under its key, the moment it went fetching, fresh, stale or inactive, each mutation and its variables, and an invalidation that matched no query at all. TanStack Query 4 and 5, every release, every framework.</p>

<HubHero library="tanstack-query" lines="tanstack-query" imports="reportQueryClient" fact="Imports nothing of TanStack Query" fact-text="It listens to the two caches of the client you hand it, never changes a query, and never throws into the library." />

## An agent finds a TanStack Query bug {#watch}

<!--
  The home page's agent scene, asked for one library, belongs here once it takes one:
  <AgentScene library="tanstack-query" />. Until then, TanStack Query's own replay stands in
  its place.
-->

<TanStackQueryAgentReplay />

The order was placed, and the list never showed it. The screen cannot say why; the session can. The mutation succeeded, its `onSuccess` called `invalidateQueries({ queryKey: ['order'] })`, and the list's key is `['orders']`. A call that matches nothing changes nothing in the cache, so the cache tells nobody, and devtools have nothing to show. With `trackCalls: true` the call is an event of its own, with `matched: 0`.

## What the agent reads {#what-it-reads}

Every change of a query is an event. This is the first answer of a list, as `npx rocket-state mcp` returned it to `wait_for_event` with `action: "success"`:

<HubResult tool="wait_for_event" call='since: "8599684463-8599684462001", action: "success", detail: "changes"' open="events.0" result='{"events":[{"id":8599684462005,"msSinceSessionStart":88,"type":"tanstackQuery/Queries [\"orders\"]","action":{"type":"success"},"changes":[{"path":"[\"Queries [\\\"orders\\\"]\"].state","before":"fetching","after":"fresh"},{"path":"[\"Queries [\\\"orders\\\"]\"].status","before":"pending","after":"success"},{"path":"[\"Queries [\\\"orders\\\"]\"].fetchStatus","before":"fetching","after":"idle"},{"path":"[\"Queries [\\\"orders\\\"]\"].isStale","before":true,"after":false},{"path":"[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt","before":0,"after":1797013507584},{"path":"[\"Queries [\\\"orders\\\"]\"].data","after":[{"id":1,"item":"Fuel cell"},{"id":2,"item":"Heat shield"}]}]}],"cursor":"8599684463-8599684462005","timedOut":false}'>
<template #type>One label per query: the name you gave the client, then the query's hash, the library's own string of its key.</template>
<template #action>TanStack Query's own action, as the cache dispatched it: <code>fetch</code>, <code>success</code>, <code>error</code>, <code>invalidate</code> and the rest.</template>
<template #changes>What the agent would see change in devtools: <code>state</code> from <code>fetching</code> to <code>fresh</code>, the status, and the data that arrived.</template>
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
