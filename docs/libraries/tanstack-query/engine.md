---
title: What Rocket State's engine adds for a TanStack Query app
description: Rocket State's own state engine beside TanStack Query in one app - the state that is not server data in pods, components that hear of the field they read, each write with the origin you give it - both reported to one MCP session.
---

# What the engine adds

<p class="lede">Everything on these pages works with the TanStack Query you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. TanStack Query keeps your server's data; the engine keeps the state your app owns, beside it, and both report to one agent.</p>

<HubDoor library="tanstack-query" title="Your app's own state, read one field at a time" link="/learn/async/fetch-data" link-text="Fetch data with async pods">

The state that is not server data (a filter, a selection, a draft, what a form holds) lives in pods: each field a pod of its own, so a component hears of the field it reads and nothing runs for it otherwise. A write of a pod says where it came from once you name it, and the agent reads it beside your queries.

</HubDoor>

```tsx
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

interface Order {
  id: number;
  item: string;
  status: 'open' | 'shipped';
}

declare function getOrders(status: Order['status']): Promise<Order[]>;

// What the app owns: one pod, labelled for the agent
export const filter$ = pod({ status: 'open' as Order['status'] }, { identify: 'Filter' });

export function Orders() {
  // Renders when the status changes, and for nothing else of the app's state
  const status = usePodValue(filter$.status);
  const orders = useQuery({ queryKey: ['orders', status], queryFn: () => getOrders(status) });
  return <ul>{orders.data?.map((order) => <li key={order.id}>{order.item}</li>)}</ul>;
}

export function ShowShipped() {
  return <button onClick={() => filter$.status.set('shipped')}>Shipped</button>;
}
```

## What you get {#what-you-get}

- **A component hears of the field it reads.** `usePodValue(filter$.status)` renders when the status changes, and for no other write. No provider, no selector to keep stable. [The measurements](/why/speed).
- **Every write has an origin.** A pod's event says what wrote it, and a reaction what woke it: the agent reads which write changed the filter, right before the query for the new filter appears. [What the agent reads back](/agent/events#origin).
- **Async work of the app's own, when it wants no cache.** `asyncPod()` follows one async function, remembers its arguments, and lets only the newest request write: for a search box, a validation, a request that belongs to one screen. [Fetch data](/learn/async/fetch-data).

## One app, both {#both}

A query client and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the client reported:

```ts
import { QueryClient } from '@tanstack/react-query';
import { pod } from 'rocket-state';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const queryClient = new QueryClient();
export const filter$ = pod({ status: 'open' }, { identify: 'Filter' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
  reportQueryClient(queryClient, { identify: 'Queries' });
}
```

One `wait_for_event` then returns the write of `Filter.status`, the query `Queries ["orders","shipped"]` it led to, and its answer, in the order they happened. Start with the engine: [Build something in 5 minutes](/learn/quickstart). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/tanstack-query/">Your TanStack Query cache, read by your coding agent</a></p>
