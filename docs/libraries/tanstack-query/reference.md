---
title: rocket-state/adapters/tanstack-query reference
description: Every export of rocket-state/adapters/tanstack-query - reportQueryClient() and its types - with its signature, every option, every label, every field and every action it reports, exactly.
---

# `rocket-state/adapters/tanstack-query`

```ts
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import type {
  ReportQueryClientOptions,
  TanStackMutation,
  TanStackMutationState,
  TanStackQuery,
  TanStackQueryClient,
  TanStackQueryState,
} from 'rocket-state/adapters/tanstack-query';
```

Reports the queries and mutations of a TanStack Query client (`@tanstack/query-core` 4.0.0 and later, the client every binding re-exports) to [the MCP server](/reference/mcp), where a coding agent reads them. It imports nothing of TanStack Query and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/reference/adapters#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your client](/libraries/tanstack-query/setup).

## `reportQueryClient()` {#reportqueryclient}

```ts
import type { ReportQueryClientOptions, TanStackQueryClient } from 'rocket-state/adapters/tanstack-query';

declare function reportQueryClient(
  queryClient: TanStackQueryClient,
  options: ReportQueryClientOptions,
): () => void;
```

Subscribes to the client's query cache and mutation cache, and reports every query and the latest mutations under labels named by `identify`. Returns the function that ends the report.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The first word of every label: `Queries` gives `Queries ["todos",1]`, `Queries mutations` and `Queries calls`. Two clients reported at once need two |
| `serializeData` | `(data: unknown, owner: TanStackQuery \| TanStackMutation) => unknown` | the data | What of a query's or a mutation's data is reported: a summary, a part, or `undefined` to leave it out. Called at each report that has data, while a session is on; when it throws, that report leaves the data out |
| `shouldReportQuery` | `(query: TanStackQuery) => boolean` | every query | Whether a query is reported. Asked once per query, as a session first sees it; one it refuses, or throws for, is left out |
| `shouldReportMutation` | `(mutation: TanStackMutation) => boolean` | every mutation | The same for a mutation |
| `trackCalls` | `boolean` | `false` | `true` to report the client's calls that change queries, each with how many queries it matched (below) |

Every option's function is called only while a session is on, inside a `try`. [Each, with what the agent reads before and after](/libraries/tanstack-query/options).

- **What it subscribes to**: the two caches, as it is called. Not the focus manager or the online manager. While no session is on, its listeners only ask whether one is on.
- **The function it returns** stops both listeners, ends every label (each query's, `<identify> mutations`, `<identify> calls`), and puts back the methods `trackCalls` replaced, unless something replaced them since. Calling it again does nothing.
- **It never throws into the library**, whose listeners run inside its dispatch, at times inside a render. A query that cannot be read now is not reported now.
- **One label, one live report**, whichever library reports it: two clients under one `identify` share each label, which shows the one made or changed last; in development, while a session is on, a warning names each label they share.

## Labels {#labels}

| Label | Its value |
| :-- | :-- |
| `<identify> <queryHash>`, one per query: `Queries ["todos",1]` | `queryKey`; `state`; `status`; `fetchStatus`; `fetchMore` while an infinite query fetches a page; `isStale`; `isInvalidated`; `observers`; `data`; `dataUpdatedAt`; `error`; `errorUpdatedAt`; `fetchFailureCount`; `fetchFailureReason` (from 4.13.0); `meta` when the query has one |
| `<identify> mutations` | The latest twenty mutations, newest last, by `mutationId`: `mutationKey`, `status`, `isPaused`, `failureCount`, `failureReason` (from 4.13.0), `error`, `submittedAt` (from 5), `variables`, `data`, `scope` |
| `<identify> calls`, with `trackCalls` | The latest twenty calls, `{ method, filters, matched }` |

- **A query's label** is made as a session first sees the query and ends as the cache removes it (`removeQueries`, garbage collection, `clear()`). `queryHash` is the library's own string of the key. A path of it is quoted: `["Queries [\"todos\",1]"].data`.
- **`state`** is the word TanStack Query's devtools show, by their rule and in its order: `fetching` when fetching, `inactive` with no observer, `paused`, `stale`, `fresh`.
- **`status`**: `pending`, `success` or `error`; TanStack Query 4's `loading` is written `pending`. A mutation's is `idle`, `pending`, `success` or `error`.
- **`isStale`** is `query.isStale()`, read inside a `try`.
- **An error** with a message is `"<name>: <message>"` (`Error` when it has no name); anything else thrown is sent as it is. A cancellation is `"CancelledError"`.
- **`filters`** are the plain part of a call's filters: `queryKey`, `exact`, `type`, `refetchType`, `stale`, and `predicate: true` for a predicate, which is never called. A key given first, as TanStack Query 4 takes it, is read as `queryKey`; `setQueryData`'s key is `{ queryKey, exact: true }`. `matched` is how many queries `findAll(filters)` matched before the call ran, left out when counting would run the app's `predicate` or `enabled` (a `type` of `active` or `inactive`).

## Actions {#actions}

| Action | When |
| :-- | :-- |
| none | The first report of a query the cache held before the session saw it, and of the mutations' and the calls' labels |
| `added` | The cache made the query while a session is on |
| `fetch`, `success`, `invalidate`, `pause`, `continue` | The cache's own action |
| `error`, with `message` | The query failed |
| `failed`, with `failureCount` and `message` (from 4.13.0) | A try failed and will be retried |
| `setState` | A hydration of a query that existed, a reset |
| `cancelled` | A fetch was cancelled: an `error` that carries a `CancelledError` before 5.85.2, a `setState` that ends the fetch from 5.85.2 |
| `observers` | The number of observers changed |
| `stale` | Only the staleness turned, with time, while the query has observers |
| `{ type, mutationId, mutationKey }` | A mutation: `type` is `added`, `pending` (4's `loading`), `success`, `error`, `failed`, `pause`, `continue` or `removed`; `mutationKey` when it has one |
| `{ type: <method>, matched }` | A tracked call; `matched` as above |

**Origins.** A `success` the app wrote (`setQueryData`, an optimistic update, its rollback) has the origin `setQueryData`. With `trackCalls`, every query report made while a tracked call runs has the method as its origin (a `setQueryData` stays `setQueryData`); what the call starts and finishes later has none; a call the library makes inside another is part of the outer one. Nothing else has an origin.

**Not reported**: the events that change nothing shown (an observer's options set at every render, results worked out again to the same state); a state already reported, written by another listener inside the library's dispatch; the events of an observer of a removed query, until it makes a new query.

## `trackCalls` {#trackcalls}

Replaces seven methods of this client, as properties of the instance over its class's, while the report lasts: `invalidateQueries`, `refetchQueries`, `resetQueries`, `removeQueries`, `cancelQueries`, `setQueryData` and `setQueriesData`. Each call is passed on as it was made, its result and its errors untouched. While a session is on, each is reported under `<identify> calls` with the action `{ type: <method>, matched }`. A method the client does not have is not replaced. [Calls of the client](/libraries/tanstack-query/calls).

## Types {#types}

The parts of TanStack Query's objects the adapter reads, typed structurally, so that a client of either major (and of any binding) fits without TanStack Query's types:

```ts
interface ReportQueryClientOptions {
  identify: string;
  shouldReportQuery?: ((query: TanStackQuery) => boolean) | undefined;
  shouldReportMutation?: ((mutation: TanStackMutation) => boolean) | undefined;
  serializeData?: ((data: unknown, owner: TanStackQuery | TanStackMutation) => unknown) | undefined;
  trackCalls?: boolean | undefined;
}

/** The part of a `QueryClient` the adapter uses. */
interface TanStackQueryClient {
  getQueryCache(): TanStackQueryCache;
  getMutationCache(): TanStackMutationCache;
}

/** The caches, as far as the adapter reads them (not exported). */
interface TanStackQueryCache {
  subscribe(listener: (event: { type: string; query: TanStackQuery }) => void): () => void;
  getAll(): TanStackQuery[];
  get(queryHash: string): TanStackQuery | undefined;
  findAll(filters?: object): TanStackQuery[];
}

interface TanStackMutationCache {
  subscribe(listener: (event: { type: string; mutation?: TanStackMutation }) => void): () => void;
  getAll(): TanStackMutation[];
}

/** One query of the cache (`Query`). */
interface TanStackQuery {
  queryKey: readonly unknown[];
  /** The library's own stable string of the key: `["todos",1]`. */
  queryHash: string;
  state: TanStackQueryState;
  meta?: unknown;
  getObserversCount(): number;
}

/** What the cache keeps of one query: `state` is a new object after every change. */
interface TanStackQueryState {
  data: unknown;
  error: unknown;
  status: string;
  fetchStatus: string;
  dataUpdatedAt: number;
  errorUpdatedAt: number;
  fetchFailureCount: number;
  /** From TanStack Query 4.13.0. */
  fetchFailureReason?: unknown;
  isInvalidated: boolean;
  fetchMeta?: unknown;
}

/** One mutation of the cache (`Mutation`). */
interface TanStackMutation {
  mutationId: number;
  options: { mutationKey?: unknown; scope?: unknown };
  state: TanStackMutationState;
}

interface TanStackMutationState {
  status: string;
  isPaused: boolean;
  failureCount: number;
  /** From TanStack Query 4.13.0. */
  failureReason?: unknown;
  error: unknown;
  /** From TanStack Query 5. */
  submittedAt?: number;
  variables: unknown;
  data: unknown;
}
```

- **The client's type is the library's own.** `reportQueryClient()` takes the `QueryClient` of `@tanstack/query-core` and the one a binding re-exports, and the predicates and `serializeData` are handed the library's own `Query` and `Mutation`, typed as above: `query.queryKey[0]`, `mutation.options.mutationKey`.
- `TanStackQueryCache` and `TanStackMutationCache` are written here shorter than the adapter's own, whose events also carry the library's action; neither is exported.
- Every option takes `undefined` under `exactOptionalPropertyTypes`.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `tanstackQuery/<label>` |
| `action` | Every report but the first of a label the session found already there |
| `origin` | `setQueryData`, or with `trackCalls` the method under way |
| `changes`, `changed` | What the event changed, worked out by the server |
| `ended` | The cache removed the query, or the report was stopped |

How the server shows every field: [What the agent reads back](/agent/events). The session's options (`port`, `only`, `except`, `redact`, `lru`): [`rocketStateMcp`](/reference/adapters#rocketstatemcp). TanStack Query 3 (`react-query`) has no adapter of its own; [`reportStore()`](/reference/adapters#recipe-tanstack-query-3) reports its cache.

<p class="next">Next <a href="/libraries/tanstack-query/releases">Tested releases</a></p>
