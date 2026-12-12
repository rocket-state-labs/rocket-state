---
title: What a TanStack Query client never sends, and what reporting costs
description: How secrets in query data, mutation variables and errors are kept in the app, what never leaves, and what the adapter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in every query's data and every mutation's variables; an error leaves as its name and message, never the request it holds. With no session on, the adapter reads nothing and runs none of your code; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as a report is written down, in the app. The server never holds it, so no tool can return it. A sign-in, as the mutations' label reads it:

```json
{
  "cursor": "64757248001-64757248000025",
  "path": "Queries mutations",
  "state": {
    "4": {
      "mutationKey": ["login"],
      "status": "success",
      "isPaused": false,
      "failureCount": 0,
      "failureReason": null,
      "error": null,
      "submittedAt": 1797013128692,
      "variables": { "email": "ada@orbit.supply", "password": { "__type": "Redacted" } },
      "data": { "user": "ada", "accessToken": { "__type": "Redacted" } }
    }
  }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none. [The list, and how to change it](/agent/redaction#defaultredactedkeys).
- **It covers everything the adapter sends**: each query's data and `meta`, each mutation's `variables` and `data`, the calls' filters, and the whole state sent again after a lost request.
- **An error leaves as `"<name>: <message>"`.** An `AxiosError` holds the request, with its `Authorization` header, and the response: neither is sent, only the name and the message.
- **Never sent at all**: the `Query` and `Mutation` objects, their options and observers, a query's `fetchMeta` (which can hold a copy of its options), and a mutation's `context`, the value `onMutate` returned.

**It is a guard by the name of a key.** A secret under another name, or inside a string (a signed URL, a body), is sent as it is. A value passed on its own has no key at all: [a secret with no key of its own](/agent/redaction#no-key). For those:

| To keep out | Use |
| :-- | :-- |
| A query's data | [`serializeData`](/libraries/tanstack-query/options#serializedata): return a part, or `undefined` |
| A whole query | [`shouldReportQuery`](/libraries/tanstack-query/options#shouldreportquery) |
| A mutation's variables | [`shouldReportMutation`](/libraries/tanstack-query/options#shouldreportmutation) |
| Every query of a client | Report it under its own `identify`, and leave its labels out with the session's `except` |
| Something thrown that is not an error | Throw `Error`s: an object without a `message` is sent as it is |

TanStack Query's own devtools are not told of anything the adapter reports, and show what they showed.

## What it costs {#cost}

| When | What the adapter does |
| :-- | :-- |
| **A production build**, with the call behind a `NODE_ENV` check ([Out of your production build](/libraries/tanstack-query/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the call left in | It ships, at most <HubSize entry="rocket-state/adapters/tanstack-query" /> gzipped, and runs as with no session: it never starts one |
| **Development, no session on** | Its two listeners, on the query cache and the mutation cache, ask whether a session is on, and return. It reads no query and calls none of your functions |
| **Development, a session on** | Each change of a query that shows is one report: the query's value, data and all, written down as JSON. The reports of one turn leave as one request to the server, in the background |

In development, the entry is at most <HubSize entry="rocket-state/adapters/tanstack-query" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine.

- **It subscribes to the two caches and to nothing else**: not TanStack Query's focus manager or online manager, which would add listeners to the window. Subscribing changes nothing the library does.
- **Large data costs at every report** while a session is on: every report of a query sends its data again, and an infinite query sends all its pages. Trim it with [`serializeData`](/libraries/tanstack-query/options#serializedata).
- **The events that change nothing shown are dropped in the app**: an observer's options set at every render, results worked out again to the same state. About half of what the cache emits never becomes a report.
- **Nothing is thrown into TanStack Query.** Its listeners run inside its own dispatch, at times inside a render: every listener of the adapter catches all it could throw. A query that cannot be read now is not reported now; a predicate or `serializeData` that throws costs one report.

## Plain facts {#limits}

What the adapter does not do, so that nothing surprises you:

- **It names no origin for a fetch.** The cache does not say why a fetch started: a mount, a focus, a reconnect, an interval and an invalidation look alike. The order of events says it, and `trackCalls` names the call a report happened inside. [No origin for a fetch](/libraries/tanstack-query/queries#no-origin).
- **It does not know your components.** An observer is counted, never named: `observers: 2` says two `useQuery` read the query, not which. Their `select`, `placeholderData` and `enabled` belong to them, not to the query in the cache.
- **A mutation's `context` is not shown**, nor any data `serializeData` left out.
- **The server keeps the latest hundred events** (the session's `lru`), and always the latest value of every label. A page that mounts fifty queries at once makes some three hundred events: read with a cursor as you go, or raise `lru`. [The options](/agent/session#mcp-option).
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/tanstack-query/worked-session">An optimistic update, found step by step</a></p>
