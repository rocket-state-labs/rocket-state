---
title: Mounting, stores and labels of reported Jotai atoms
description: Reporting a Jotai atom mounts it - what onMount does then, what it writes, an onMount that throws - one subscription per atom, several stores and Providers under labels, and the end of a report.
---

# Mounting, stores and labels

<p class="lede">The adapter watches an atom the way a component does: it subscribes to it in the store, which mounts it. This page is what that means for your atoms, how several stores and providers share the labels, and what the agent reads when a report ends.</p>

## Reporting an atom mounts it {#on-mount}

Each atom you report is subscribed to in the store, as `useAtomValue` would, so Jotai mounts it: its `onMount` runs now, not when a component first uses it, and it stays mounted until the report ends. A derived atom keeps what it reads mounted too.

- **An atom that does something as it mounts does it now**: a query atom starts fetching, an atom that opens a socket or starts a machine opens or starts it. This holds whether or not a session is on, so put the call behind your development check, where the session is.
- **What `onMount` writes is a change**, reported after the value the atom was connected with, with no action: no write of yours made it. An atom whose `onMount` opens its socket:

<HubRows tool="list_events" call='since: "0-0", detail: "changes"'>
<HubRow type="jotai/Socket" changes='Socket → "closed"' note="as connected" />
<HubRow type="jotai/Socket" changes='Socket "closed" → "open"' note="its onMount" />
</HubRows>

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const socketAtom = atom('closed');
socketAtom.onMount = (setSocket) => {
  setSocket('open');
};

reportJotaiAtoms(getDefaultStore(), { Socket: socketAtom });
```

- **The same for what an atom it reads writes as it mounts**: a derived atom whose dependency's `onMount` sets it is reported with its first value, then the new one.
- **When the report ends, what it mounted is unmounted**, unless your app uses it: each `onUnmount` runs as it does when the last component that uses the atom unmounts.

## An `onMount` that throws {#mount-throws}

An atom whose `onMount` throws makes `reportJotaiAtoms()` throw, as mounting it in a component would:

| Jotai | What the call throws |
| :-- | :-- |
| 2.0.0 to 2.12.1 | The error itself (the first, if several threw) |
| 2.12.2 and later 2.x | An `AggregateError`, whose `errors` hold it |
| 3 | An `Error` with those `errors` (Jotai 3's runtime has no `AggregateError`) |

The call then ends every atom it had connected, that one included: none of them reports anything more, each label ends, and each is unmounted, so that the atom whose `onMount` threw mounts again, and runs `onMount` again, when your app next uses it. An error an `onUnmount` throws as this is undone is not the one handed on: the `onMount`'s is.

## One subscription per atom, ended once {#one-subscription}

Each atom you report is one `store.sub` of the store, and each held atom a report finds is one more. The function `reportJotaiAtoms()` returns ends each of them exactly once:

- **Calling it twice does nothing more.** (Jotai 2.7.2 to 2.8.4 run an atom's `onUnmount` again for every call of the same unsubscribe; the adapter never calls one twice.)
- **An `onUnmount` that throws does not stop it**: every atom after it is ended all the same, and the first error is thrown once all are.
- **A store that is thrown away** goes with its atoms: the adapter holds no list of stores, only the store's own subscriptions hold the reports.

## Several stores {#stores}

Atoms of two stores are reported by two calls, under labels of their own:

```ts
import { atom, createStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const cartAtom = atom<string[]>([]);
export const shopStore = createStore();
export const previewStore = createStore();

reportJotaiAtoms(shopStore, { Cart: cartAtom });
reportJotaiAtoms(previewStore, { PreviewCart: cartAtom });
```

The same atom in two stores holds two values, so it needs two labels: the label names the pair of store and atom.

### The same labels, twice {#same-labels}

The server keeps one value per label. Two calls under the same labels, a `<Provider>` per row each reported by the component on the [setup page](/libraries/jotai/setup#provider), show **the store that changed last**, and the other goes quiet until it changes. Two stores, the second written first:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 50'>
<HubRow type="jotai/Cart" action='{ type: "Cart" }' changes='Cart[0] → "heat-shield"' note="the second store" />
<HubRow type="jotai/Cart" action='{ type: "Cart" }' changes='Cart[0] "heat-shield" → "fuel-cell"' note="the first store" />
</HubRows>

In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Cart" (jotai, then jotai); the server shows the one
that changed last. Give each its own label, or stop reporting the one not in use. (Under
React's StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then. When the label is for one store your app made twice (hot reload, StrictMode), that is what you want: the label follows the store in use. When the stores are meant to live side by side, give each its own labels, or report only the one you are working on.

## Ending a report {#ending}

The function `reportJotaiAtoms()` returned ends the report of every atom of that call. The atoms go on working; while a session is on, the agent is told each label ended:

<HubRows tool="wait_for_event" call='settleMs: 50'>
<HubRow type="jotai/Editor" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with `ended` rather than "nothing at"; `status` says when:

<HubResult tool="status" open="labels.0" result='{"running":true,"url":"http://127.0.0.1:49990","appsReportTo":"http://127.0.0.1:49990/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:24:49.362Z","lastReportReceived":"2026-12-11T18:24:49.509Z","cursor":"190382844-190382843006","eventsHeld":5,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":1,"errorEvents":0,"labels":[{"label":"Editor","source":"jotai","events":2,"msSinceLastChange":51,"ended":"at event 190382843006: its report was stopped, and get_state no longer shows it"},{"label":"Cart","source":"jotai","events":3,"msSinceLastChange":138}],"labelledPods":["Cart"]}'>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **A promise that settles after the end** reports nothing.
- **A report that does not hold its label** (the quiet one of two stores) ends without telling the server anything: the label still shows the other store.
- **Atoms reported again** after the end are reported afresh: the label is live again.
- **When to call it**: when a store goes while the program goes on (a `<Provider>` that unmounts, the store of one test), so that the agent is not shown a store nobody uses, and its atoms are unmounted.

<p class="next">Next <a href="/libraries/jotai/privacy-and-cost">What never leaves, and what it costs</a></p>
