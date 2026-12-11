---
title: Report any committed value with useReport
description: useReport() and <Report> report a context's value, useTransition's isPending, useDeferredValue, useSyncExternalStore, a data-fetching hook's result or a class component's state to the MCP server, as React commits it.
---

# Any value with `useReport`

<p class="lede">Not every state lives in a <code>useState</code>. A context, a transition's <code>isPending</code>, the result of a data-fetching hook, a value worked out in render: wrap the expression in <code>useReport()</code>, and the agent reads it as React commits it, under a label.</p>

## `useReport()` {#usereport}

`useReport(value, { identify })` reports the value and returns it, so it wraps the expression where it is read:

```tsx
import React from 'react';
import { useReport } from 'rocket-state/adapters/react';

const ThemeContext = React.createContext<'light' | 'dark'>('light');

export function Toolbar({ query }: { query: string }) {
  const theme = useReport(React.useContext(ThemeContext), { identify: 'Theme' });
  const [isPending] = React.useTransition();
  useReport(isPending, { identify: 'Search pending' });
  const shownQuery = useReport(React.useDeferredValue(query), { identify: 'Shown query' });
  return <p className={theme}>{shownQuery}</p>;
}
```

A provider that gives a new theme, and what the agent reads:

<HubRows tool="list_events" call='detail: "changes"'>
<HubRow type="useReport/Theme" changes='Theme "light" → "dark"' />
</HubRows>

- **What it is for**: the data React's own hooks hold that no drop-in of this entry covers. A context's value (also one a provider of another library owns), the `isPending` of `useTransition`, what `useDeferredValue` hands back as it catches up, the snapshot `useSyncExternalStore` handed over, what a data-fetching or a router hook returned, a value worked out in render.
- **Reported as the other hooks report**: when the component mounts, then after every commit whose value is another one than the last (`Object.is`), from effects. No cause is named: the server shows what changed. Unmounting ends the label.
- **The label is required**, so it is called on every render or on none.
- **It holds no state, never makes the component render, and calls nothing of the app's.** It works on React 16.8 and later.

## What another library's hook returned {#other-hooks}

A hook of a data-fetching library or a router hands back a result made of its own state. Report the part the agent should compare with the screen:

```tsx
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useReport } from 'rocket-state/adapters/react';

async function fetchUser(id: number): Promise<{ name: string }> {
  const response = await fetch(`/api/users/${id}`);
  return (await response.json()) as { name: string };
}

export function Profile({ id }: { id: number }) {
  const { data, status } = useQuery({ queryKey: ['user', id], queryFn: () => fetchUser(id) });
  useReport(status, { identify: `User ${id} status` });
  return <p>{data?.name}</p>;
}
```

An app that keeps a whole library's state (TanStack Query's cache, a Redux store) reports it with that library's own adapter, which also names its actions: [every library](/libraries/).

## A value made anew in every render {#unchanged-repeats}

An object literal, `{ ...props }`, an array from `.filter()`: a value made in render is a new object every time, and so another one by `Object.is` after every commit, though it holds the same. Each is reported; the server stores it only when its content changed, and counts the others:

<HubResult tool="status" open="labels.1" result='{"running":true,"url":"http://127.0.0.1:52858","appsReportTo":"http://127.0.0.1:52858/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:38:26.301Z","lastReportReceived":"2026-12-11T18:38:26.337Z","cursor":"12970837029-12970837028006","eventsHeld":4,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":2,"errorEvents":0,"labels":[{"label":"Theme","source":"useReport","events":2,"msSinceLastChange":32},{"label":"Filters","source":"useReport","events":2,"msSinceLastChange":32,"unchangedRepeats":"Reported 2 more times with the same content since its last change, the last 0 s ago (not stored as events): a value made anew on every render, an unstable memo or dependency, reads like this"}],"labelledPods":["Theme","Filters"]}'>
<template #unchangedRepeats>Two more commits reported the same content. No event was stored for them; the agent is told they happened, and what it usually means.</template>
</HubResult>

That is worth knowing in itself: a value that is new on every render is also what makes a `React.memo` child render again, or an effect run again. To report it only when it changes, wrap it in `useMemo` (the React Compiler does that itself):

```tsx
import React from 'react';
import { useReport } from 'rocket-state/adapters/react';

export function Filters({ theme, sort }: { theme: string; sort: string }) {
  const filters = React.useMemo(() => ({ theme, sort }), [theme, sort]);
  useReport(filters, { identify: 'Filters' });
  return <p>{filters.sort}</p>;
}
```

## `<Report>` for a class component {#report-component}

A class component cannot call a hook. `<Report>` is `useReport()` as a component: it reports `value` under `identify`, and renders nothing.

```tsx
import React from 'react';
import { Report } from 'rocket-state/adapters/react';

export class Filters extends React.Component<{ sort: string }, { query: string }> {
  override state = { query: '' };

  override render() {
    return (
      <>
        <Report value={{ sort: this.props.sort, query: this.state.query }} identify="Filters" />
        <input value={this.state.query} onChange={(event) => this.setState({ query: event.target.value })} />
      </>
    );
  }
}
```

It reports through a function component of its own, so the class renders no more than before. A state set in `componentDidMount` is reported too: the first commit, then the one it led to.

## Beside React's own `useState` {#beside-react}

`useReport()` reads a value; it does not replace the hook that holds it. Keep React's own `useState` and report what it holds, and React's hook is untouched, every check of React's tools included:

```tsx
import React, { useState } from 'react';
import { useReport } from 'rocket-state/adapters/react';

export function Quantity() {
  const [quantity, setQuantity] = useState(1);
  useReport(quantity, { identify: 'Quantity' });
  return <button onClick={() => setQuantity((value) => value + 1)}>{quantity}</button>;
}
```

The agent reads the value and every change of it. What the drop-in `useState` adds is the `origin` of each change; what `useReducer` adds is its actions. Choose per hook.

## What to hand it {#data}

Hand it data: what JSON and the wire's tags can write. A React element or a DOM node is written as a tag (`{ "__type": "ReactElement", "value": "<Badge />" }`), never as the tree behind it, but it says little an agent can use. A value worth reading is the one the element was made from.

<p class="next">Next <a href="/libraries/react/forms">Forms and optimistic updates</a></p>
