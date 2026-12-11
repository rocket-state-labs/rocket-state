---
title: What the agent reads of Recoil's selectors
description: With the selectors prop, each selector a component reads is reported by the value Recoil computed for the render, never run by the reporter - loading, failed, refreshed - and its label ends when nothing reads it.
---

# Selectors, read without running them

<p class="lede">Your selectors are where a Recoil app's answers are: the total, the user, the quote. With one prop, the agent reads each selector your components read, with the value they rendered with. The reporter never runs one: it looks up the value Recoil already computed, so none of your code runs and no request starts because of it.</p>

## `selectors` {#selectors}

A prop of `<ReportRecoilState />`, off by default:

```tsx
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

export function Root({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      {children}
    </RecoilRoot>
  );
}
```

Each selector is a label of its own, by its key, beside the atoms: `recoil/cartTotal`. It is read as the reporter mounts (to turn it on or off, mount the reporter again), and it is a prop of the component only, not an option of `useReportRecoilState()`: [why](/libraries/recoil/setup#hook).

## After the render {#after-the-render}

Recoil computes a selector when something reads it. After a transaction, a selector has no value for the new state until React renders a component that reads it. So the reporter reports the atoms as the transaction happens, and looks at the selectors once React has rendered and its effects have run:

<RecoilGraphDiagram />

- **The value is the one your component rendered with.** The reporter reads Recoil's cache, which holds a selector's value by the values of what it read: a value found is the one for the current state.
- **It looks at what the transaction could change**: the selectors downstream of every atom it modified, a selector of a selector included, and any selector read for the first time since the last look.
- **Once per change of its value.** `isLargeOrder` going from `true` to `true` is not an event.
- **A transaction made by an effect of that same render** is looked at after the render that follows it, so a selector is never taken for unread because its new value is one render away.

## Never run by the reporter {#never-runs}

The adapter's tests count every run of every selector in an app with the reporter and in the same app without it, and require the counts to be equal: a selector nothing reads runs zero times in both. That is the rule the reporter keeps, because a selector is your code, and running it where your app did not would run what it calls: a request, a log line, a cost.

## Loading {#loading}

An async selector a component reads is reported as a promise while it loads, then with its value as it settles: Recoil makes a transaction of that.

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="recoil/shippingQuote" changes='shippingQuote { __type: "Promise" } → { days: 3 }' />
</HubRows>

- **Read through another selector**: a loading selector that a component reads only through another one is reported loading too, and both settle together.
- **Loaded again**: after what it reads changes, it is a promise again, then its new value.
- **Known from Recoil 0.5.0.** Recoil keeps nothing of a selector that is loading, so the reporter knows one is loading because a mounted component reads it (or reads a selector that reads it), which Recoil tells rightly from 0.5.0. On 0.2.0 to 0.4.1, a selector is reported once it settles; before 0.2.0, Recoil kept it with its promise, and it is reported loading. [Tested releases](/libraries/recoil/releases#by-version).
- **A component that suspends on its first render** (`useRecoilValue` inside `<Suspense>`) has not subscribed yet: from Recoil 0.2.0 its selector is reported once it settles. Before 0.2.0 Recoil kept the selector with its promise, so it is reported loading.

## Failed {#errors}

A selector that threw holds its error, and is reported with it: the name and the message, never the stack.

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="recoil/price" changes="price 40 → -5" />
<HubRow type="recoil/unitPrice" changes='unitPrice 40 → { __type: "Error", value: "RangeError: A price cannot be negative" }' />
</HubRows>

The event is a change of value, not an `error` event: Recoil keeps the error as the selector's state, as `useRecoilValueLoadable` shows it, and so does the agent. `status` does not count it as an error.

## A selector nothing reads {#ended}

When the component that read a selector unmounts and then what the selector read changes, Recoil does not compute it again, and has no value for the new state. Whatever was reported would be stale, so **its label ends**: the agent is told, and `get_state` no longer shows it. The summary closed, then a coupon applied:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="recoil/coupon" changes='coupon null → "ORBIT10"' />
<HubRow type="recoil/cartTotal" flag="ended" />
</HubRows>

`status` says when, and a path of it is answered with the ending rather than "nothing at":

<HubResult tool="get_state" call='path: "cartTotal"' result='{"cursor":"11867514200-11867514199005","path":"cartTotal","ended":"\"cartTotal\" ended at event 11867514199005: its report was stopped (a store disconnected, a component unmounted), so it holds no state now. A new report under that label brings it back."}'>
<template #ended>Which event ended it, and that a new report brings it back.</template>
</HubResult>

- **The selectors that read it end with it**, when nothing reads any of them.
- **It comes back** as soon as a component reads it again, with its value and no "before": `cartTotal → 108`.
- **A selector nothing reads but that still has a value for the current state** stays: what is shown is true.

## Never read, never shown {#never-read}

A selector no component has read has no value, and is not shown: the reporter never runs one to find out. One first read by a component that mounted, with no transaction since, is reported after the next transaction.

## Refreshed {#refresh}

`useRecoilRefresher_UNSTABLE()` (Recoil 0.5.0) throws a selector's cached value away and computes it again. The new value is reported after the transaction Recoil makes of that: `fresh 1 → 2`.

## A selector that never runs again {#cached-selector}

Recoil caches a selector by the values of the atoms it read. A selector that reads no atom has one entry, kept for the life of the app, so it never runs again. A header that still says Ada after switching to Grace's account:

```ts
import { atom, selector } from 'recoil';

declare function readUserIdFromCookie(): string;
declare function fetchUser(userId: string): Promise<{ name: string }>;

export const sessionState = atom({ key: 'session', default: { userId: 'ada' } });

// Reads no atom: Recoil computes it once, and keeps that value
export const currentUser = selector({
  key: 'currentUser',
  get: () => fetchUser(readUserIdFromCookie()),
});
```

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 300' caption="The switch changed the session, and no event of currentUser followed.">
<HubRow type="recoil/session" changes='session → { userId: "grace" }' note="new" />
</HubRows>

The agent's reading: the atom changed, and no event of `currentUser` followed, so `currentUser` does not read `session`. `get_state` of `currentUser` still holds `{ name: "Ada Lovelace" }`. With the selector reading the atom, `get: ({ get }) => fetchUser(get(sessionState).userId)`:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 300'>
<HubRow type="recoil/session" changes='session.userId "ada" → "grace"' />
<HubRow type="recoil/currentUser" changes='currentUser { name: "Ada Lovelace" } → { __type: "Promise" }' />
<HubRow type="recoil/currentUser" changes='currentUser { __type: "Promise" } → { name: "Grace Hopper" }' />
</HubRows>

## Recoil's own nodes {#own-nodes}

Recoil makes selectors and atoms of its own, and the reporter leaves them out: an atom's fallback to its default (`__withFallback`, and a family's `__atomFamily/Default` before 0.3.0), `waitForAll()` and the other `waitFor` helpers, `noWait()`, `constSelector()`, `errorSelector()`, and recoil-relay's wrappers. The selectors they wrap, yours, are reported as any other.

## What it costs {#cost}

With `selectors`, the reporter renders again after every transaction (it renders nothing), and then walks the selectors downstream of what the transaction modified and the list of the nodes Recoil knows. That is in development only, session or not. [What it costs](/libraries/recoil/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/recoil/labels">Labels, families and roots</a></p>
