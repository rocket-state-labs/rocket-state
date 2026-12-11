---
title: Connect your TanStack Query client
description: Hand a QueryClient to reportQueryClient(), at module level, from a component under the provider, or in Next.js, turn the session on with rocketStateMcp, connect your coding agent, and try it on a live client in the page.
---

# Connect your client

<p class="lede">One call where your client is made, and one line in your app's entry, both in development only. Below, the real TanStack Query runs in this page with the real adapter: press its buttons and read what your agent would.</p>

<TanStackQueryLiveStage />

The app on the stage, written as a React app writes it (the stage runs the same options with the observers `useQuery` and `useMutation` make, and answers its requests itself):

```tsx
import React from 'react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

interface Order {
  id: number;
  item: string;
}

declare function getOrders(): Promise<Order[]>;
declare function postOrder(item: string): Promise<Order>;
// Order 7's server answers 503
declare function getOrder(id: number): Promise<Order>;
declare function postLogin(credentials: {
  email: string;
  password: string;
}): Promise<{ user: string; accessToken: string }>;

export const queryClient = new QueryClient();
reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });

export function Orders() {
  const orders = useQuery({
    queryKey: ['orders'],
    queryFn: getOrders,
    staleTime: 4000,
    gcTime: 5000,
  });
  return <ul>{orders.data?.map((order) => <li key={order.id}>{order.item}</li>)}</ul>;
}

export function PlaceOrder() {
  const client = useQueryClient();
  const placeOrder = useMutation({
    mutationKey: ['placeOrder'],
    mutationFn: postOrder,
    onSuccess: () => client.invalidateQueries({ queryKey: ['orders'] }),
  });
  // The typo the stage's fourth button makes: a key that matches no query
  const refresh = () => client.invalidateQueries({ queryKey: ['Orders'] });
  return (
    <>
      <button onClick={() => placeOrder.mutate('Antenna')}>Place an order</button>
      <button onClick={refresh}>Refresh</button>
    </>
  );
}

export function OrderSeven() {
  const order = useQuery({
    queryKey: ['order', 7],
    queryFn: () => getOrder(7),
    retry: 2,
    retryDelay: 500,
  });
  return <p>{order.isError ? 'Failed' : order.data?.item}</p>;
}

export function SignIn() {
  const signIn = useMutation({ mutationKey: ['login'], mutationFn: postLogin });
  return (
    <button onClick={() => signIn.mutate({ email: 'ada@orbit.supply', password: 'hunter2' })}>
      Sign in
    </button>
  );
}
```

What to look for on the stage:

- **The first request carries the whole state**: the mutations' label and the calls' label, empty, before any query exists.
- **Open the orders** and read a query's first moments as four events: `added` (the cache made it), `observers` (the list subscribed), `fetch`, then `success` with the data. Each says what `state` became: `inactive`, `stale`, `fetching`, `fresh`.
- **Wait four seconds** with the list open: a `stale` event, which no fetch made. `staleTime` passed.
- **Close the orders**: `observers`, and the query is `inactive`. Five seconds later `gcTime` passes, the cache removes it, and its label ends.
- **Place an order**: the mutation is `added` and `pending`; the call `invalidateQueries` with `matched: 1`; the list's `invalidate` and `fetch`, both with the origin `invalidateQueries`; its `success`; and last, the mutation's `success`, which waited for the refetch its `onSuccess` returned.
- **Refresh with a typo**: one event, `invalidateQueries` with `matched: 0`. The cache changed nothing, and without `trackCalls` nothing would be reported at all.
- **Sign in** sends the mutation's variables, and the session never gets the password: it is written `{ "__type": "Redacted" }` before it leaves the app, and so is the token in its data. Pick the event and open *What the app sent*.
- **Load order 7** fails three times: two `failed` events, each with `failureCount` and the message, then `error`. The message is `HttpError: Request failed with status code 503`; the request's `Authorization` header the error holds is never sent.

## `reportQueryClient()` {#reportqueryclient}

Hand it your `QueryClient` and a name, `identify`, where the client is made. It returns the function that ends the report.

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, { identify: 'Queries' });
}
```

- **It takes the client as it is**: it subscribes to the client's query cache and mutation cache, and changes nothing the library does. The queries the cache already holds are reported as a session starts.
- **`identify`** is the first word of every label the client is reported under: `Queries ["orders"]`, `Queries mutations`, `Queries calls`. [Clients, labels and sessions](/libraries/tanstack-query/clients).
- **`trackCalls: true`** adds the client's calls that change queries, each with how many queries it matched: [Calls of the client](/libraries/tanstack-query/calls). The other options choose what is sent: [Choose what is reported](/libraries/tanstack-query/options).

### A client made in a component {#in-a-component}

A React app often makes its client in a component, `useState(() => new QueryClient())`, so that each request of a server render gets its own. React may run that initializer twice and keep one: report the client from a component under the provider, with the library's own `useQueryClient()`, never in the initializer.

```tsx
import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

function ReportQueries() {
  const client = useQueryClient();
  useEffect(() => reportQueryClient(client, { identify: 'Queries' }), [client]);
  return null;
}

export function App({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      {process.env.NODE_ENV !== 'production' && <ReportQueries />}
      {children}
    </QueryClientProvider>
  );
}
```

The effect's cleanup is the function `reportQueryClient()` returns: a client that goes, or a remount under StrictMode, ends its report, and the client the provider keeps is the one reported. The adapter's own tests run this component under `<StrictMode>`.

### Next.js {#nextjs}

With the App Router, TanStack Query's `getQueryClient()` makes a client for every request on the server and one in the browser. Report the browser's, on its branch only: a client made per request would take the labels over and stay subscribed. Turn the session on in the browser too.

```tsx
'use client';
import React from 'react';
import { isServer, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 60 * 1000 } } });
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (isServer) {
    return makeQueryClient();
  }
  if (browserQueryClient === undefined) {
    browserQueryClient = makeQueryClient();
    if (process.env.NODE_ENV !== 'production') {
      reportQueryClient(browserQueryClient, { identify: 'Queries' });
    }
  }
  return browserQueryClient;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
```

What the server prefetched and dehydrated arrives in the browser's cache through `<HydrationBoundary>`: each query it brings is reported as `added`, with its data, and one the cache held already as `setState`. [Hydration](/libraries/tanstack-query/changes#hydration).

### Every framework {#frameworks}

The adapter reads `@tanstack/query-core`'s `QueryClient`, which every binding re-exports, so Vue, Solid, Svelte and Angular apps report theirs the same way. It imports nothing of any of them.

| Binding | Where the client is | What to do |
| :-- | :-- | :-- |
| `@tanstack/react-query` | `new QueryClient()` handed to `<QueryClientProvider>` | Report it where it is made, or [from a component](#in-a-component) |
| `@tanstack/vue-query` | The client handed to `VueQueryPlugin`, or the one it made, which `useQueryClient()` returns in a component | Make it yourself, report it, and hand it to the plugin |
| `@tanstack/solid-query`, `@tanstack/svelte-query` | `new QueryClient()` handed to `QueryClientProvider` | Report it where it is made |
| `@tanstack/angular-query-experimental` | The client handed to `provideTanStackQuery()` | Report it where it is made |
| `@tanstack/query-core` alone | Your own `QueryClient` | The same |

## Turn the session on {#session}

The session is what your client reports to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the client**, in any order. A client reported before the session starts is told to it as it starts: every query the cache holds then, and the mutations.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [Turn a session on](/agent/session#mcp-option).
- **Until it is on, the adapter reads nothing** and calls none of your functions: its listeners ask whether a session is on, and return.

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The client reports into that session, beside the pods:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: { port: 7717 } });
}
```

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Open the orders and tell me what the cache did." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [A query's life](/libraries/tanstack-query/queries).

## Where the client is made {#where}

| The client is made | What to do |
| :-- | :-- |
| Once, in a module | `reportQueryClient()` beside it, as above |
| In a component, `useState(() => new QueryClient())` | [From a component under the provider](#in-a-component), with `useQueryClient()` and an effect |
| Per request on a server, and once in the browser (Next.js, Remix) | [On the browser's branch only](#nextjs), and turn the session on in the browser |
| In a test | Nothing: with no session on, nothing of the client is read. Or call the function it returned |
| Two clients in one app | One `identify` each: [Clients, labels and sessions](/libraries/tanstack-query/clients#several) |

## Out of your production build {#production}

Put the call behind the same check as the session. A bundler then leaves out the call, and with it the adapter, the session and the sender: a production build carries nothing of Rocket State. Vite and React Native write the check as they do for the DevTools bridge: [Out of your production build](/agent/production). What the adapter costs while it is there: [What never leaves, and what it costs](/libraries/tanstack-query/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/tanstack-query/queries">A query's life</a></p>
