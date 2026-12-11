---
title: Choose what a TanStack Query client reports
description: The options of reportQueryClient() - identify, serializeData, shouldReportQuery, shouldReportMutation and trackCalls - each with why you would use it and what the agent reads before and after.
---

# Choose what is reported

<p class="lede">By default the agent reads every query and every mutation, with all their data. The options trim large data to what matters, leave out a query or a mutation that should stay in the app, and add the client's calls. Each one below, with what the agent reads without it and with it.</p>

```ts
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

const isInfinite = (data: unknown): data is InfiniteData<unknown> =>
  typeof data === 'object' && data !== null && 'pages' in data;

if (process.env.NODE_ENV !== 'production') {
  reportQueryClient(queryClient, {
    identify: 'Queries', // the only one you must give
    serializeData: (data) =>
      isInfinite(data) ? { pageCount: data.pages.length, lastPage: data.pages[data.pages.length - 1] } : data,
    shouldReportQuery: (query) => query.queryKey[0] !== 'session',
    shouldReportMutation: (mutation) =>
      !(Array.isArray(mutation.options.mutationKey) && mutation.options.mutationKey[0] === 'login'),
    trackCalls: true,
  });
}
```

Three rules hold for every option that takes a function:

- **It runs only while a session is on.** With none, the adapter calls none of your code.
- **One that throws costs one report, never the app**: a predicate that throws leaves its query or mutation out, and a `serializeData` that throws leaves the data out of that report. Nothing is thrown into TanStack Query, whose listeners run inside its own dispatch.
- **The predicates are asked once** per query and per mutation, as a session first sees each. A query they refuse is never read again.

## `identify` {#identify}

The first word of every label: `Queries` gives `Queries ["orders"]`, `Queries mutations` and `Queries calls`. It is the one option you must give. Two clients reported at once need two: [Clients, labels and sessions](/libraries/tanstack-query/clients#several).

## `serializeData` {#serializedata}

`(data, owner) => unknown`: what of a query's or a mutation's data is reported, in place of the data itself. `owner` is the `Query` or the `Mutation`. Return a summary, a part, or `undefined` to leave the data out.

For data that is large or that repeats: every report of a query sends its data again, and an infinite query's `pages` grow with every page. Three pages of a catalogue, without it and with the summary above:

<HubResult tool="get_state" call='path: "[\"Plain [\\\"catalogue\\\"]\"].data"' caption="Without serializeData: every page, each item summed up by the result's depth." result='{"cursor":"25190260508-25190260507009","path":"[\"Plain [\\\"catalogue\\\"]\"].data","state":{"pages":[{"page":0,"items":["{object with 2 keys}","{object with 2 keys}","{object with 2 keys}"]},{"page":1,"items":["{object with 2 keys}","{object with 2 keys}","{object with 2 keys}"]},{"page":2,"items":["{object with 2 keys}","{object with 2 keys}","{object with 2 keys}"]}],"pageParams":[0,1,2]}}' />

<HubResult tool="get_state" call='path: "[\"Queries [\\\"catalogue\\\"]\"].data"' caption="With it: how many pages, and the last one whole." result='{"cursor":"25190260508-25190260507018","path":"[\"Queries [\\\"catalogue\\\"]\"].data","state":{"pageCount":3,"lastPage":{"page":2,"items":[{"id":7,"name":"part 7"},{"id":8,"name":"part 8"},{"id":9,"name":"part 9"}]}}}' />

- **It is called at each report** of a query or of the mutations that has data, while a session is on. Keep it cheap: a count, a slice, the fields the agent needs.
- **`undefined` leaves the data out** and keeps the rest: status, error, times. A mutation whose answer should not leave the app:

```ts
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

const queryClient = new QueryClient();

reportQueryClient(queryClient, {
  identify: 'Queries',
  // A mutation's answer is left out; a query's data is sent as it is
  serializeData: (data, owner) => ('mutationId' in owner ? undefined : data),
});
```

```json
{
  "cursor": "33508431284-33508431283004",
  "path": "Queries mutations",
  "state": {
    "1": {
      "mutationKey": ["uploadPhoto"],
      "status": "success",
      "isPaused": false,
      "failureCount": 0,
      "failureReason": null,
      "error": null,
      "submittedAt": 1797013507798,
      "variables": { "name": "p.jpg" }
    }
  }
}
```

`variables` are not data, and stay: leave a whole mutation out with `shouldReportMutation`.

## `shouldReportQuery` {#shouldreportquery}

`(query) => boolean`: whether a query is reported. For a query whose data should never leave the app (a session, a profile), or a family of queries that would only be noise.

<HubCompare before="Without it" after="shouldReportQuery: (query) => query.queryKey[0] !== 'session'">
<template #before>
<HubRow type='tanstackQuery/Queries ["session"]' action="added" changes="…" />
<HubRow type='tanstackQuery/Queries ["session"]' action="success" note='origin "setQueryData"' changes="….status, ….isStale, ….dataUpdatedAt, ….data" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="added" changes="…" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" note='origin "setQueryData"' changes="….status, ….isStale, ….dataUpdatedAt, ….data" />
</template>
<template #after>
<HubRow type='tanstackQuery/Queries ["orders"]' action="added" changes="…" />
<HubRow type='tanstackQuery/Queries ["orders"]' action="success" note='origin "setQueryData"' changes="….status, ….isStale, ….dataUpdatedAt, ….data" />
</template>
</HubCompare>

A query left out has no label at all: `status` does not list it, and no tool can read it. It is asked once, as a session first sees the query, with the `Query` (`queryKey`, `queryHash`, `meta`, `state`), so a rule may read the key or the query's `meta`.

## `shouldReportMutation` {#shouldreportmutation}

`(mutation) => boolean`: whether a mutation is reported. For a mutation whose `variables` are credentials, a payment, a file: they are what your code passed to `mutate`, and are sent as they are, but for the keys the session redacts by name.

<HubCompare before="Without it" after="shouldReportMutation leaves ['login'] out">
<template #before>
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "added", mutationId: 1, mutationKey: ["login"] }' changes='Queries mutations["1"]' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 1, mutationKey: ["login"] }' changes='….variables → { email: "ada@orbit.supply", password: { __type: "Redacted" } }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "success", mutationId: 1, mutationKey: ["login"] }' changes='….data → { user: "ada" }' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "added", mutationId: 2, mutationKey: ["addTodo"] }' changes='Queries mutations["2"]' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 2, mutationKey: ["addTodo"] }' changes='….variables → "Check the seals"' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "success", mutationId: 2, mutationKey: ["addTodo"] }' changes='….data → "Check the seals"' />
</template>
<template #after>
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "added", mutationId: 2, mutationKey: ["addTodo"] }' changes='Queries mutations["2"]' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "pending", mutationId: 2, mutationKey: ["addTodo"] }' changes='….variables → "Check the seals"' />
<HubRow type="tanstackQuery/Queries mutations" action='{ type: "success", mutationId: 2, mutationKey: ["addTodo"] }' changes='….data → "Check the seals"' />
</template>
</HubCompare>

A mutation left out is in no event and not in the list. It is asked once per mutation, with the `Mutation` (`mutationId`, `options.mutationKey`, `state`).

## `trackCalls` {#trackcalls}

`true` adds the label `<identify> calls`: every `invalidateQueries`, `refetchQueries`, `resetQueries`, `removeQueries`, `cancelQueries`, `setQueryData` and `setQueriesData`, with how many queries it matched, and the call as the origin of what it caused. It is the one option that changes something of the client: [Calls of the client](/libraries/tanstack-query/calls).

<p class="next">Next <a href="/libraries/tanstack-query/privacy-and-cost">What never leaves, and what it costs</a></p>
