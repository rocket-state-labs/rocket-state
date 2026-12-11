---
title: Promises in a Valtio state, read by your agent
description: What a coding agent reads of a promise kept in a Valtio proxy - pending, fulfilled with a value, or rejected with a reason - on Valtio 2 and on each release of Valtio 1.
---

# Promises in the state

<p class="lede">Valtio lets a proxy hold a promise, and a component read it with <code>use()</code> under Suspense. Your agent reads it too: a promise while it is pending, then the very path holding what it settled to, or the reason it was rejected. Valtio announces nothing as a promise settles; the adapter does it for you.</p>

A search that keeps its request in the state:

```tsx
import React, { Suspense, use } from 'react';
import { proxy, useSnapshot } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

declare function fetchProducts(query: string): Promise<string[]>;

export const search = proxy({ query: 'fuel', results: fetchProducts('fuel') });

reportValtioProxy(search, { identify: 'Search' });

export function runSearch(query: string) {
  search.query = query;
  search.results = fetchProducts(query);
}

function Results() {
  const results = use(useSnapshot(search).results);
  return <ul>{results.map((name) => <li key={name}>{name}</li>)}</ul>;
}

export function SearchResults() {
  return (
    <Suspense fallback={<p>Searching…</p>}>
      <Results />
    </Suspense>
  );
}
```

## Pending, then settled {#settled}

While the request runs, the path holds a promise, written as one:

<HubResult tool="get_state" open="state.Search" result='{"cursor":"7079890524-7079890523001","state":{"Search":{"query":"fuel","results":{"__type":"Promise"}}}}'>
<template #results>A pending promise: <code>{ "__type": "Promise" }</code>, so that it never reads as an empty value.</template>
</HubResult>

As it settles, the state is reported again, with the value in its place. Then a second search, whose request fails:

<HubRows tool="list_events" call='detail: "changes"'>
<HubRow type="valtio/Search" changes='Search.results { __type: "Promise" } → ["fuel cell", "fuel line"]' note="fulfilled" />
<HubRow type="valtio/Search" changes='Search.query "fuel" → "fuse", Search.results ["fuel cell", "fuel line"] → { __type: "Promise" }' note="runSearch('fuse')" />
<HubRow type="valtio/Search" changes='Search.results { __type: "Promise" } → { promiseRejectedWith: { __type: "Error", value: "Error: 503 Service Unavailable" } }' note="rejected" />
</HubRows>

- **The settling is an event of its own**, with no write of yours: Valtio 2 keeps the promise in the snapshot as it is and tells no subscriber that it settled, so the adapter waits on each promise it reports, once, and reports the state again when it settles.
- **The value stays in place** in every later report, as long as the state holds that promise: a write elsewhere does not bring the promise back.
- **A promise replaced before it settled** is reported as what holds the path now. Its own settling still reports the state, which then changes nothing that is stored.

## Rejected {#rejected}

A rejected promise is written `{ "promiseRejectedWith": <the reason> }`. An `Error` is its name and message, never its stack:

<HubResult tool="get_state" call='path: "Search.results"' result='{"cursor":"7079890524-7079890523004","path":"Search.results","state":{"promiseRejectedWith":{"__type":"Error","value":"Error: 503 Service Unavailable"}}}'>
<template #state>The reason, under a key that tells it from a value that happens to be an error.</template>
</HubResult>

- **The rejection is handled** by the handler the adapter attached, for as long as a session watches the promise: the browser or Node does not also report it as an unhandled rejection. Your component's `use()` still throws it to your error boundary, as before.
- **Nothing is attached while no session is on.** A promise the adapter never reported is never waited on.

## On Valtio 1 {#valtio-1}

Valtio 1 reads a promise itself as it makes a snapshot: it suspends on a pending one and puts the value of a fulfilled one in its place, and announces a change as it settles. The adapter reports that snapshot, so what the agent reads depends on the release:

| Valtio | Pending | Fulfilled | Rejected |
| :-- | :-- | :-- | :-- |
| 2.x | `{ "__type": "Promise" }` | The value | `{ "promiseRejectedWith": reason }` |
| 1.10.1 to 1.13.2 | Left out | The value | `{ "promiseRejectedWith": reason }` |
| 1.7.3 to 1.10.0 | Left out | Left out: Valtio's snapshot keeps it out of JSON | Left out |
| 1.0.0 to 1.7.2 | Left out | The value | Left out |

"Left out" is the property missing from the reported value, while the rest of the state is reported as usual. On every release, one promise never makes the rest of the state unreadable.

<p class="next">Next <a href="/libraries/valtio/proxies">Proxies, labels and components</a></p>
