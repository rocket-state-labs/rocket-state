---
title: The TanStack Query releases the adapter is tested on
description: Every release of @tanstack/query-core from 4.0.0 is run against the adapter's tests, and each new one the day it is published; the two left out and why, and what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of <code>@tanstack/query-core</code> since 4.0.0, the client every binding of TanStack Query 4 and 5 re-exports, is installed on its own and run against the adapter's tests. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="tanstack-query" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading TanStack Query changes nothing in your code. The adapter imports nothing of TanStack Query: it reads the client you hand it through the part of `@tanstack/query-core` that 4 and 5 share (the two caches, their `subscribe`, a query's `state`, `queryHash` and observers), and writes one word where the two majors use two.

- **Every framework.** React, Vue, Solid, Svelte and Angular each re-export `@tanstack/query-core`'s `QueryClient`, so the release that counts is the core's your binding depends on. The adapter's tests run on the core, and in React with `@tanstack/react-query`.
- **Two releases are left out**, each published broken: `4.39.0` with its type declarations and no JavaScript, and `5.94.4` with its sources and no build. Neither can be imported, by the adapter or by an app.

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where TanStack Query itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| 4.x | A query with no data yet is `loading`, and so is a running mutation: both are written `pending`, the word of 5. `cacheTime` is 4's name for `gcTime`. An infinite query's first page parameter is `undefined`, sent as `null` |
| 4.x, with `trackCalls` | The client's methods also take a key first and the filters after it (`invalidateQueries(['orders'], { exact: true })`): read as `{ queryKey, exact }` |
| 4.0 to 4.12 | A failed try keeps no reason: no `fetchFailureReason` or `failureReason`, and `failed` carries its `failureCount` without a `message` |
| 5.0 and later | A mutation has `submittedAt`, and may have a `scope` |
| 5.25 and later | `skipToken`: a query given it is `added` and observed, and never fetches |
| 5.31.0 to 5.62.9 | A mutation's `mutationId` counts from the moment its cache was made, so the mutations' label holds large numbers as keys |
| Before 5.52.0 | The `CancelledError` a cancelled fetch fails with is a class of its own, with no message. The adapter knows it in every release: `"CancelledError"` |
| Before 5.85.2 | A cancelled fetch is an `error` action carrying the `CancelledError`, from 5.85.2 a `setState` that puts the query back. Both are `cancelled` |
| 5.85.6 and later | The query is put back inside the `cancelQueries` call itself: with `trackCalls`, its `cancelled` has the origin `cancelQueries` |
| `@tanstack/react-query` 5 | Needs React 18 or later; 4 runs on React 16.8 and later |

TanStack Query 3, published as `react-query`, keeps its cache another way and has no adapter of its own: [`reportStore()`](/reference/adapters#recipe-tanstack-query-3) reports it.

<p class="next">Next <a href="/libraries/tanstack-query/engine">What the engine adds</a></p>
