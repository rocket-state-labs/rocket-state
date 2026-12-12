---
title: Debug TanStack Query With an AI Coding Agent and MCP
description: "A stock count stays stale after a mutation. Read what the TanStack Query cache did: each invalidation, refetch and error, as an AI coding agent sees it."
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - TanStack Query
  - React Query
  - MCP
  - query cache
  - invalidation
  - stale data
  - mutations
  - coding agents
takeaways:
  - A stale count on screen can come from at least three faults in a TanStack Query app, and in our run the screen showed the same number for all three.
  - "With call tracking on, an invalidateQueries whose key matches no query is reported as one event with matched: 0, though the cache itself sends nothing for it."
  - When the refetch ran and answered with the old data, the cache events show it ran, and the next check is the request and the server, not the query code.
  - The adapter reads the query and mutation caches. It does not intercept requests or trace the network, so a network tool still has its place.
faq:
  - question: Does this work with TanStack Query for Vue, Solid, Svelte or Angular?
    answer: Yes. The adapter reads the QueryClient of @tanstack/query-core, which each binding re-exports, so you report the client where it is made. The setup page lists where the client is in each binding.
  - question: Can the agent invalidate or refetch a query itself through this?
    answer: No. The server's tools only read, apart from the ones that start and stop its listening. An agent changes the cache the way a user does, through the app.
  - question: Why does a query show isStale false when I think it should refetch?
    answer: isStale is the library's own answer, and a query with no observer (state inactive) is stale only if it has no data or was invalidated. Read state, observers and isInvalidated together.
  - question: What about TanStack Query 3, published as react-query?
    answer: It has no adapter of its own. Its cache can be reported through reportStore(), which takes any store that has a subscribe and a getSnapshot; the adapter reference has a recipe.
order: 30
---

A screen shows what an app's data looks like now, not how it got there. In a shop built on TanStack Query, a library that keeps copies of server data in a cache (a local store of answers, one entry per question, each entry called a query), a person reserves a fuel cell. The server accepts, and the badge still reads "12 in stock". Three different faults give that same screen: the server refused the reservation, the app asked the cache to refresh the wrong entry, or the refresh ran and the server answered with the old number.

This article reads the cache's own events instead of the screen. We build Rocket State, an open-source MCP server (MCP is the protocol a coding agent uses to call outside tools) with an adapter for TanStack Query, and the output below came from it, so read this as a demonstration from the team that made the tool. The short answer: when the app refreshes an entry that does not exist, the adapter reports one event, `invalidateQueries` with `matched: 0`, and the refresh that should have followed is missing from the list.

## Which stock bug can reading the code not settle?

The demo is a small shop, Orbit Supply. A badge reads the stock with `useQuery`, which asks the cache for the entry under the key `['stock']` and fetches it if needed. A button reserves one fuel cell with `useMutation`, a write to the server. When the write succeeds, `onSuccess` calls `invalidateQueries`, which marks matching entries stale and refetches the ones a component is showing. The shop and its server are a constructed example, and the server is a function in the file, so every run is the same.

After one click the screen reads:

<<< @/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/screen-typo.txt

Three faults fit that output, and each leaves a different trace in the cache. The traces below are from our runs, one variant each:

| Fault | The code looks like | What the cache reported |
| :-- | :-- | :-- |
| The server refused the reservation | The mutation function throws | A mutation `error` with the message, and no invalidation |
| The invalidation matched no query | A key that differs from the query's | `invalidateQueries` with `matched: 0`, and no event for the stock query |
| The refetch returned the old count | Nothing in the front end | `invalidate`, `fetch`, `success` for the stock query, with no change to its data |

<BlogVisual id="tanstackDebug.traces" />

A fourth case, a click that never reached the mutation, leaves no event at all, and [the site's troubleshooting page](/agent/troubleshooting#no-event) covers what to check then.

The second and third faults are the hard ones. A key typo reads as reasonable in a file, and a stale answer from a server is not in your files at all.

## How do you set it up?

You need Node, a TanStack Query client (version 4.0.0 or later; we ran <Fact name="tanstackDebug.query" />) and two lines in development. The adapter subscribes to the client's two caches and changes nothing the library does, with one exception: `trackCalls: true` replaces the client's methods that change the cache, `invalidateQueries` among them, with wrappers that note each call and pass it on unchanged. Put both lines behind a development check, and a production build carries none of it.

```bash
npm install rocket-state @tanstack/react-query
claude mcp add rocket-state -- npx rocket-state mcp
```

Where the client is made:

<<< @/../recipes/blog/debug-tanstack-query-with-ai/client.mjs#client

In the stock component:

<<< @/../recipes/blog/debug-tanstack-query-with-ai/stock-typo.mjs#stock

The full example is in the repository:

<RecipeSource path="blog/debug-tanstack-query-with-ai" />

In your own app, `reportQueryClient` goes where the client is made and `rocketStateMcp.enable({ name: 'Orbit Supply' })` in your entry file; [the setup page](/libraries/tanstack-query/setup) shows a client made in a component and the Next.js App Router.

## What does the cache report after one click?

The server's tool `status` returns a cursor that marks now. After the click, `wait_for_event` with that cursor and `detail: "changes"` returns every event since, each change with its value before and after. `settleMs: 400` makes the call keep collecting until the app has been quiet for that long, so the click and what followed come back in one call. Our script made these calls, not a model: they are the calls the server's own instructions describe, and what follows is what the server returned. A script also played the clicks, in jsdom with React <Fact name="tanstackDebug.react" />.

The first two events, the mutation being added and going `pending`, are left out here (the capture has them). The rest of the list was:

<<< @/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/typo-after-pending.json

<BlogVisual id="tanstackDebug.console" />

Read it line by line:

- **The click ran.** The `reserve` mutation went `pending`, then `success`.
- **The server accepted it.** Its answer was `left: 11`.
- **The invalidation named `["stocks"]` and matched 0 queries.** A call whose key matches nothing changes nothing in the cache, so the cache sends no event for it. Call tracking is the reason this event exists.
- **No event for `Queries ["stock"]` followed.** The list has no `invalidate` and no `fetch` for it.

Calling `get_state` on the stock query adds freshness:

<<< @/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/typo-stock-state.json

`status` says whether the query has data and `fetchStatus` whether its function is running, the two words TanStack's [queries guide](https://tanstack.com/query/latest/docs/framework/react/guides/queries) defines. `state` is one word for the whole entry. TanStack's devtools source, `getQueryStatusLabel` in `packages/query-devtools/src/utils.tsx`, returns `fetching`, `inactive`, `paused`, `stale` or `fresh` by checking those conditions in that order, and the adapter writes the same word by the same rule. Here it is `fresh`: with `staleTime` at 30 seconds, nothing else will refetch this query soon.

<BlogVisual id="tanstackDebug.typoTimeline" />

The library's default `staleTime` is zero, and we ran that case too: the same typo with no `staleTime`. After the click the list was the same, with `matched: 0` and no stock event, and the badge still read 12. Then the window lost focus and regained it, which TanStack's [important defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) say refetches stale queries. The list then held a `fetch` and a `success` with no origin:

<<< @/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/default-stale-success.json

The badge then read 11. So with the defaults, a focus or a remount can repair the typo by chance, which is how it comes to look intermittent. A fetch with no origin is one the cache started for its own reasons; an invalidation's fetch carries the origin `invalidateQueries`.

The fix is the key, `['stock']`. After it, the same calls returned a different list:

<<< @/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/fixed-stock-success.json

The order in the list is the proof: `invalidateQueries` with `matched: 1`, then `invalidate`, then `fetch`, then this `success`, then the mutation's `success` last. That last position follows TanStack's [guide to invalidating from mutations](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations): the `onSuccess` returned the promise, so the mutation waited for the refetch. The screen log ended on <code><Fact name="tanstackDebug.fixedScreen" /></code>.

An event is evidence, not proof. It says what the cache did and in what order. It does not say which line of your code meant to invalidate what, or whether `['stock']` is the key you want.

## What if the key is right and the count is still old?

When every cache event is correct and the number is still old, the cache did its job and the fault is on the other side of the request. In a second variant the key is `['stock']`, and the server's first read after a write returns the old count, as a read replica that has not caught up might. The screen ended on 12. The stock query's events:

<<< @/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/lagging-stock.json

The invalidation matched one query, the fetch ran, and the `success` changed no `data` field: only the time and the flags. The mutation's own event, in the same list, carried `left: 11`. So the list holds two server answers that disagree, 11 from the write and 12 from the read.

<BlogVisual id="tanstackDebug.outcomes" />

It does not say why the server answered 12. The adapter reads the two caches. It does not see the request or the response, and it is not a network trace. That is the point to switch tools. [Playwright MCP](https://github.com/microsoft/playwright-mcp) documents `browser_network_requests` to list a page's requests and `browser_network_request` to read one, headers and body; [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md) documents `list_network_requests` and `get_network_request`, which can return response bodies. The cache events say which request to open: the stock fetch that started at <Fact name="tanstackDebug.laggingFetchMs" /> ms.

From there the fix depends on your server. TanStack's [guide to updates from mutation responses](https://tanstack.com/query/latest/docs/framework/react/guides/updates-from-mutation-responses) describes another route on the front end: write the response into the cache with `setQueryData` in `onSuccess`. We did not run that option.

## What does a failed mutation look like?

A failed mutation is a status change on the mutations' label, with the error as its name and message, and no invalidation after it. In a third variant the server throws <code><Fact name="tanstackDebug.refusalMessage" /></code>. The screen shows the note "Could not reserve" and the count stays 12. The list held one event for it, whose changes were `status` from `pending` to `error`, `failureCount` from 0 to 1, and `failureReason` and `error` both <code>"<Fact name="tanstackDebug.refusal" />"</code>. No `invalidateQueries` event followed, because `onSuccess` never ran.

In this run `status` reported `errorEvents: 0`: a failed mutation is a normal state of the cache, not something that threw. To find failures, wait for `action: "error"`. A failed query reads the same way, with its retries as `failed` events before the final `error`.

## What does this not show, and when do you not need it?

You do not need this when TanStack Query's own devtools already answer your question: they run in the browser, in development, and include a data explorer for each query and mutation. What the adapter adds is the order across a whole interaction, in a list a script or an agent can wait on and filter, without a screenshot. A failing test, a console error or a pasted query key can also be enough.

TanStack's devtools also have WebMCP tools, which let an agent running in the browser read library internals through the browser's WebMCP interface, and the [documentation page](https://tanstack.com/devtools/latest/docs/webmcp-tools) gives `getQueryCache` as its Query example. That serves an agent inside the page. This article is about a coding agent that drives your app from outside, through a local server.

<BlogVisual id="tanstackDebug.flow" />

Limits, as plain facts:

- **No requests.** The adapter does not intercept requests and is not a network trace. It sees what the two caches report.
- **No origin for most fetches.** The cache does not say why a fetch started: a mount, a window focus, a reconnect, an interval and an invalidation each dispatch the same `fetch`. Call tracking adds the origin when the fetch happened inside a tracked call, as above.
- **Call tracking changes the client.** It is the one option that wraps methods of your client, and the function `reportQueryClient` returns puts them back. Without it, nothing of the client is replaced, and a key that matches nothing leaves no trace at all.
- **Data is sent as it is.** Values under keys such as `password` and `token` are redacted in the app, and an error leaves as its name and message, never the request it holds. A secret under another name, or inside a string, is sent as it is: trim it with `serializeData`, `shouldReportQuery` or `shouldReportMutation`.
- **It is for development.** It reports to your own machine, and behind a build-time check a production build carries none of it.
- **It is the adapter.** Rocket State's own engine reports more, such as the origin of every write, and the adapter does not claim to.

If nothing shows up at all, start from [When something does not show up](/agent/troubleshooting).

## What should you do next?

Connect the client in a development build, click the thing that looks stale, and read what the cache did. The adapter works with TanStack Query 4.0.0 and later in React, Vue, Solid, Svelte and Angular, since each re-exports the same core client. The project runs it against <Fact name="releases.tanstack-query" /> published releases of the core. Releases that could not be installed, <Fact name="tanstackDebug.excludedCount" /> of them (<Fact name="tanstackDebug.excludedVersions" />), are not in it. The adapter entry costs at most <Fact name="size.rocket-state/adapters/tanstack-query" /> gzipped in development, and nothing in a production build.

Start with [the TanStack Query guide](/libraries/tanstack-query/). Two other bugs of this family have a page of their own in it: [an invalidation that matched nothing](/libraries/tanstack-query/calls#matched), and [an optimistic update that an in-flight fetch overwrote](/libraries/tanstack-query/worked-session).

To see the same loop on other state, read [from user interaction to root cause: debugging application state with AI](/blog/from-user-interaction-to-root-cause). For a store that has actions of its own, read [how to connect Redux to Claude Code, Cursor and other AI coding agents](/blog/connect-redux-to-ai-coding-agents), and for state in machines, [how to debug XState state machines with AI coding agents](/blog/debug-xstate-with-ai-coding-agents). To connect your client to your agent, see [Run the server, connect your agent](/agent/connect).
