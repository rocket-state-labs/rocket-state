---
title: Several Legend-State observables, labels and history
description: How the MCP server shows several observables, one reported twice under a label, a report that ends, and the observables of Legend-State's history helpers, trackHistory() and undoRedo().
---

# Observables, labels and history

<p class="lede">A label is the name the agent asks for, and it always shows one observable: the one your app is using. Report as many as you like, each under its own; an observable reported twice hands its label to the one that changes; a report that ends says so; and Legend-State's history helpers are observables like any other.</p>

## Several observables {#several}

Give each observable you want read a report of its own, under a label of its own. They all report to the one session, beside the stores of any other library and Rocket State's pods, and `status` lists them, the most recently changed first:

<HubResult tool="status" open="labels" result='{"running":true,"url":"http://127.0.0.1:49936","appsReportTo":"http://127.0.0.1:49936/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:24:27.719Z","lastReportReceived":"2026-12-11T18:24:28.500Z","cursor":"14156791812-14156791811029","eventsHeld":29,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Order","source":"legend","events":2,"msSinceLastChange":34,"ended":"at event 14156791811029: its report was stopped, and get_state no longer shows it"},{"label":"Session","source":"legend","events":2,"msSinceLastChange":70},{"label":"Shop","source":"legend","events":10,"msSinceLastChange":191},{"label":"Shop history","source":"legend","events":3,"msSinceLastChange":191},{"label":"Undos","source":"legend","events":3,"msSinceLastChange":191},{"label":"Redos","source":"legend","events":2,"msSinceLastChange":191},{"label":"Priced","source":"legend","events":3,"msSinceLastChange":327},{"label":"ItemCount","source":"legend","events":2,"msSinceLastChange":450},{"label":"Cart","source":"legend","events":2,"msSinceLastChange":450}],"labelledPods":["Shop","ItemCount","Cart","Priced","Shop history","Undos","Redos","Session"]}'>
<template #labels>Every label, with its source, how many events it has, how long since it changed, and when it ended.</template>
</HubResult>

- **What to report**: the observables the agent works on. A root observable reports everything inside it; a child (`shop$.cart`) or a `computed()` under a label of its own is a narrower view, beside it. [Computeds, and a child under its own label](/libraries/legend-state/what-the-agent-reads#computed).
- **One write, every label it touched**, in the order Legend-State told their listeners: a child's before its parent's.
- **`only` and `except`**, options of the session, keep a whole label in or out, matched whole: `rocketStateMcp.enable({ except: ['Shop history'] })`.

## One label, reported twice {#made-again}

The server keeps one value per label. When two observables report under one label, the label shows the one that was **connected or changed last**, and the other goes quiet until it changes. That is what an observable made again needs, whichever of the two your app goes on using:

| What makes it again | What the label shows |
| :-- | :-- |
| Hot reload runs the observable's module again | The new observable, from the moment it is reported |
| Two mounted instances of one component, each reporting its `useObservable()` under one label | The one that changed last. Give each its own: [`QuantityPicker ${productId}`](/libraries/legend-state/setup#in-a-component) |
| An observable made for each request, on a server | Each request's, in turn. Turn the session on in the browser only |

Two observables, one label, the first changed after the second was connected:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="legend/Cart" changes='Cart.items[0] → "fuel-cell", Cart.items[1] → "antenna"' />
</HubRows>

The label showed the second observable, which held nothing; the first changed, took the label back, and the event compares the two. In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Cart" (legend, then legend); the server shows the one
that changed last. Give each its own label, or stop reporting the one not in use. (Under
React's StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then. Nothing piles up: the adapter holds only the report a label shows, and an observable your app throws away goes with its listener.

## Ending a report {#ending}

`reportLegendObservable()` returns the function that ends the report. It removes the adapter's listeners, and, while a session is on, tells the agent the label ended, and `<identify> sync` with it:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="legend/Todos" flag="ended" />
<HubRow type="legend/Todos sync" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with `ended` rather than "nothing at"; `status` says when:

<HubResult tool="status" open="labels.0" result='{"running":true,"url":"http://127.0.0.1:50387","appsReportTo":"http://127.0.0.1:50387/events","connected":true,"app":"Orbit Tasks","sessionStarted":"2026-12-11T18:30:18.843Z","lastReportReceived":"2026-12-11T18:30:19.353Z","cursor":"41008408471-41008408470019","eventsHeld":18,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":1,"errorEvents":0,"labels":[{"label":"Todos","source":"legend","events":6,"msSinceLastChange":32,"ended":"at event 41008408470018: its report was stopped, and get_state no longer shows it"},{"label":"Todos sync","source":"legend","events":12,"msSinceLastChange":32,"ended":"at event 41008408470019: its report was stopped, and get_state no longer shows it"}],"labelledPods":[]}'>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **The observable goes on working**, and a lazy one the report kept active is free to sleep again.
- **Calling it twice does nothing more.** An observable reported again afterwards is reported afresh: the label is live again.
- **When to call it**: when an observable is thrown away while the program goes on (a component's, one made per request on a server, one test's), so that the agent is not shown what nobody uses. In a component, return it from the effect: [An observable made in a component](/libraries/legend-state/setup#in-a-component).

## History: `trackHistory()` {#history}

`trackHistory()` returns an observable of its own: an object with an entry for each change of the observable it tracks, keyed by time, holding the values before the change. Report it as it is:

::: code-group

```typescript [Legend-State 3]
import { observable } from '@legendapp/state';
import { trackHistory } from '@legendapp/state/helpers/trackHistory';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ user: 'Ada', total: 12 });

reportLegendObservable(trackHistory(shop$), { identify: 'Shop history' });
```

```ts [Legend-State 1 and 2]
import { observable } from '@legendapp/state';
import { trackHistory } from '@legendapp/state/history';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ user: 'Ada', total: 12 });

reportLegendObservable(trackHistory(shop$), { identify: 'Shop history' });
```

:::

<HubRows tool="wait_for_event" call='detail: "changes"' caption="shop$.user.set('Grace'): the change, and the history's new entry with the value before it.">
<HubRow type="legend/Shop" changes='Shop.user "Ada" → "Grace"' />
<HubRow type="legend/Shop history" changes='Shop history { __type: "Undefined" } → { "1797013917457": { user: "Ada" } }' />
</HubRows>

It holds nothing until the first change, and an entry for every change after. It keeps every entry, so its report grows with it: report it while you work on undo, and leave it out otherwise.

## Undo and redo: `undoRedo()` {#undo-redo}

Version 3's `undoRedo()` returns two counts as observables, `undos$` and `redos$`. Reported, they tell the agent how far back the app can go:

```typescript
import { observable } from '@legendapp/state';
import { undoRedo } from '@legendapp/state/helpers/undoRedo';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ user: 'Ada' });
export const { undo, redo, undos$, redos$ } = undoRedo(shop$);

reportLegendObservable(undos$, { identify: 'Undos' });
reportLegendObservable(redos$, { identify: 'Redos' });
```

<HubRows tool="wait_for_event" call='detail: "changes"' caption="shop$.user.set('Grace'), then undo().">
<HubRow type="legend/Shop" changes='Shop.user "Ada" → "Grace"' />
<HubRow type="legend/Undos" changes="Undos 0 → 1" />
<HubRow type="legend/Shop" changes='Shop.user "Grace" → "Ada"' />
<HubRow type="legend/Undos" changes="Undos 1 → 0" />
<HubRow type="legend/Redos" changes="Redos 0 → 1" />
</HubRows>

The undo is a change of `Shop` like any other, with no action: the counts beside it say it was an undo.

<p class="next">Next <a href="/libraries/legend-state/privacy-and-cost">What never leaves, and what it costs</a></p>
