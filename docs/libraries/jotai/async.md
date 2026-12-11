---
title: Async Jotai atoms, read by your agent
description: How an async atom is reported - a promise while it is pending, then the value it resolved to or the reason it was rejected - a request that replaces another, unwrap(), and what each looks like to a coding agent.
---

# Async atoms

<p class="lede">An async atom holds a promise, and Jotai's store says nothing when it settles. The adapter waits for it: the agent reads the atom as pending, then as what it resolved to, or the reason it was rejected, each as an event of its own. A request that a newer one replaced never shows.</p>

## Pending: a promise {#pending}

While its promise is pending, the atom is reported as the promise: `{ "__type": "Promise" }`. Two async atoms, a rate that is still loading and a stock count whose request will fail, as `get_state` shows them:

<HubResult tool="get_state" open="state" result='{"cursor":"22226806053-22226806052002","state":{"Rates":{"__type":"Promise"},"Stock":{"__type":"Promise"}}}'>
<template #Rates>Pending: the tag a promise is written as.</template>
<template #Stock>Pending too. Nothing tells the two apart until they settle.</template>
</HubResult>

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

declare function fetchRates(): Promise<Record<string, number>>;
declare function fetchStock(): Promise<number>;

const ratesAtom = atom(() => fetchRates());
const stockAtom = atom(async () => fetchStock());

reportJotaiAtoms(getDefaultStore(), { Rates: ratesAtom, Stock: stockAtom });
```

- **Jotai 2.0.0 to 2.8.4 write a `status` on the promise**, which is shown beside the tag: `{ "__type": "Promise", "value": { "status": "pending" } }`. From 2.9.0 the tag stands alone.
- **An atom that resolved to `undefined`** is shown as `{ "__type": "Undefined" }`, never as a pending promise.
- **A derived atom that hands on another's promise** (`atom((get) => get(ratesAtom))`) is pending with it; one that awaits it (`atom(async (get) => (await get(ratesAtom)).EUR)`) is pending, then its own value.

## Resolved, and rejected {#rejected}

When the promise settles, the atom is reported again, as the value it resolved to, or as `{ "promiseRejectedWith": reason }`:

<HubResult tool="wait_for_event" call='detail: "changes", settleMs: 80' open="events.1" result='{"events":[{"id":22226806052003,"msSinceSessionStart":63,"type":"jotai/Rates","changes":[{"path":"Rates","before":{"__type":"Promise"},"after":{"EUR":0.92}}]},{"id":22226806052004,"msSinceSessionStart":63,"type":"jotai/Stock","changes":[{"path":"Stock","before":{"__type":"Promise"},"after":{"promiseRejectedWith":{"__type":"Error","value":"Error: The stock service is offline"}}}]}],"cursor":"22226806053-22226806052004","timedOut":false}'>
<template #type>The atom whose promise was rejected. <code>Rates</code>, the event before it, resolved to <code>{ EUR: 0.92 }</code>.</template>
<template #changes>From the promise to the reason it was rejected, under <code>promiseRejectedWith</code>: an error is written as its name and message, never its stack.</template>
</HubResult>

- **No action**: a promise that settles is not a write of yours. The event before, the write that started the request, carries one.
- **`promiseRejectedWith` tells a failure from a value.** An atom whose value is an `Error` is shown as the error; one whose promise was rejected with it is shown under this key, so the agent never takes one for the other.
- **No rejection is left unhandled.** The adapter handles the rejection it reads, so your app's own handling, a Suspense boundary or an error boundary, is what decides what the screen shows.

## A request that replaces another {#replaced}

When what an async atom reads changes while its promise is pending, the store holds a new promise, and the old one is no longer the atom's state. The adapter reports the new one, and never the value of the one it replaced, whenever that settles. A user's id changes from 1 to 2 while Ada is still loading:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 300'>
<HubRow type="jotai/UserId" action='{ type: "UserId" }' changes="UserId 1 → 2" />
<HubRow type="jotai/User" action='{ type: "UserId" }' note="a new promise" />
<HubRow type="jotai/User" changes='User { __type: "Promise" } → { id: 2, name: "Grace" }' note="40 ms later" />
</HubRows>

- **The second event changes no path**: a promise replaced a promise, and both are written the same. It is listed because it names a write, `UserId`: the request for user 2 started there.
- **The request for Ada settled later, and left no event.** That is how Jotai keeps a slow answer from overwriting a fast one, and why an async derived atom is often the fix for a race: [A race, found step by step](/libraries/jotai/worked-session).
- **On Jotai 2.9.0 to 2.9.3** the store hands an async atom one promise for all its requests, which settles as the newest does: there the atom keeps the same promise when the request is replaced, so the second event is not there, and the value is reported when it settles.

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

declare function fetchUser(id: number): Promise<{ id: number; name: string }>;

export const userIdAtom = atom(1);
export const userAtom = atom(async (get) => fetchUser(get(userIdAtom)));

reportJotaiAtoms(getDefaultStore(), { UserId: userIdAtom, User: userAtom });
```

## `unwrap()` {#unwrap}

`unwrap(asyncAtom, fallback)` of `jotai/utils` is a plain atom: the fallback while the promise is pending, then the value. Reported beside the async atom, as `UserShown`, when the id changes once Ada is shown:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 250'>
<HubRow type="jotai/UserShown" action='{ type: "UserId" }' changes='UserShown { id: 1, name: "Ada" } → null' />
<HubRow type="jotai/UserShown" changes='UserShown null → { id: 2, name: "Grace" }' note="42 ms later" />
</HubRows>

`null` comes with the write that started the request; Grace comes with no action, since `unwrap()` writes the value itself as the promise settles, through an atom of its own that has no name.

```ts
import { atom, getDefaultStore } from 'jotai';
import { unwrap } from 'jotai/utils';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

declare function fetchUser(id: number): Promise<{ id: number; name: string }>;

const userIdAtom = atom(1);
const userAtom = atom(async (get) => fetchUser(get(userIdAtom)));
const userShownAtom = unwrap(userAtom, () => null);

reportJotaiAtoms(getDefaultStore(), { UserId: userIdAtom, User: userAtom, UserShown: userShownAtom });
```

Report the atom your component reads: the async one if it suspends, the unwrapped one if it shows a fallback. Both is fine, and shows both moments. In Jotai 2, `loadable()` is the same kind of atom, holding `{ state: "loading" }`, then `{ state: "hasData", data }` or `{ state: "hasError", error }`.

## A write function that awaits {#async-writes}

`atom(null, async (get, set) => { ... })` is a write, not an async atom: what it sets before its first `await` carries its action, and what it sets after is reported with none. [Changes no write is named for](/libraries/jotai/actions#no-action).

## What it costs {#cost}

With no session on, no promise is read and nothing waits on one: the atom resolves as it would without the adapter. With a session on, the adapter attaches one handler to each pending promise it reads, and reports once when that promise settles, if the atom still holds it.

<p class="next">Next <a href="/libraries/jotai/held-atoms">Atoms in atoms</a></p>
