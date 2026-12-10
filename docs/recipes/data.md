---
title: Requests and server data
description: Recipes on top of asyncPod, a cache of requests by key, polling and retry, endless lists, optimistic updates, and Suspense.
---

# Requests and server data

<p class="lede">An async pod is one request with its state: the newest answer wins, an older request is cancelled, and loading and errors are values you read. These five recipes build what a data-fetching library adds on top, in a file each.</p>

## A cache of requests by key {#keyed-async-cache}

One async pod holds one result. Ask for user 2 and user 1's is replaced; two components asking for the same user make two requests. This keeps an async pod per key, shares it between everyone who asks, serves a fresh result without asking again, and refetches on invalidation.

<<< @/../recipes/patterns/keyed-async-cache.ts#snippet{ts}

<RecipeSource path="patterns/keyed-async-cache.ts" />

In a component it reads like any async pod: `usePodValue(users.get(id).data)`.

## Polling and retry {#polling-and-retry}

`withRetry` wraps a fetcher so that a failure is tried again, with a growing pause, before it reaches `error`. `poll` asks again on a timer, counted from the last answer. Both stop at once when the request is replaced or cancelled.

<<< @/../recipes/patterns/polling-and-retry.ts#snippet{ts}

<RecipeSource path="patterns/polling-and-retry.ts" />

## Load more {#load-more}

A feed is state of its own shape: the items so far, where to go on from, whether there is more. So it is a plain pod and one function that loads the next page, and refuses to run twice at once.

<<< @/../recipes/patterns/load-more.ts#snippet{ts}

<RecipeSource path="patterns/load-more.ts" />

## Optimistic updates {#optimistic-update}

An async pod's `data` is what the server last said. To show a change before the server confirms it, lay the hoped-for value over it. When the request fails the overlay goes, and the true data shows again: there is nothing to roll back by hand.

<<< @/../recipes/patterns/optimistic-update.ts#snippet{ts}

<RecipeSource path="patterns/optimistic-update.ts" />

## Suspense {#suspense}

Loading is state in Rocket State, not a thrown promise. If your app is built around `<Suspense>` boundaries, this hook gives an async pod that behaviour: it returns the data, suspends until there is some, or throws the request's error for the nearest error boundary.

<<< @/../recipes/patterns/suspense.tsx#snippet{tsx}

<RecipeSource path="patterns/suspense.tsx" />

<p class="next">Next <a href="/recipes/state">Shaping and writing state</a></p>
