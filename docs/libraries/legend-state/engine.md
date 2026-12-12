---
title: What Rocket State's engine adds for a Legend-State app
description: Rocket State's own state engine, for someone who uses Legend-State - the same get, peek and set, an origin on each write you name and a cause on every reaction, reporting to the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the Legend-State you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. The two are close relatives: use it for one new screen, or move an observable over when you want to. Both run in one app, and report to one agent.</p>

<HubDoor library="legend-state" guide="/from/legend-state" guide-name="Legend-State" title="The same get, peek and set, with a name on each write you give one">

A pod is a reactive value with a node for every key, read with `.get()` and `.peek()` and written with `.set()`, as an observable is. What the engine adds is what the agent reads: a write says where it came from once you name it, and every reaction says which change woke it.

</HubDoor>

```ts
import { origin, pod, satellite } from 'rocket-state';

export const cart$ = pod({ items: [] as string[], total: 0 }, { identify: 'Cart' });

// A reaction with a label: the agent reads what woke it
satellite(
  () => {
    document.title = `${cart$.items.get().length} in the cart`;
  },
  { identify: 'CartTitle' },
);

// A write with a name: the agent reads where it came from
cart$.items.push('fuel-cell', origin('AddButton'));
```

## What you get {#what-you-get}

- **The agent reads who wrote.** Every write of a pod can carry an `origin()`, and every labelled reaction reports what triggered it: what `origin` and `triggeredBy` add to the events you read on these pages, where Legend-State names no action. [What the agent reads back](/agent/events#origin).
- **Values that are copy-on-write by guarantee.** A pod never changes a value it handed out: a changed value has a new reference and an unchanged one keeps its reference, so `React.memo` and history stacks compare values directly. [Reach into objects](/learn/state/objects#child-pods).
- **Requests that cannot arrive out of order.** `asyncPod()` remembers its arguments, and only the newest request writes. [Fetch data](/learn/async/fetch-data).
- **Measured against Legend-State 2 and 3**, in the same harness, row by row. [The measurements](/why/speed).

## One app, both {#both}

Observables and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the report of each observable:

```ts
import { observable } from '@legendapp/state';
import { pod } from 'rocket-state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const settings$ = observable({ theme: 'dark' });
reportLegendObservable(settings$, { identify: 'Settings' });

export const cart$ = pod({ items: [] as string[] }, { identify: 'Cart' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

The guide for moving over, one observable at a time, with each of Legend-State's pieces and what it becomes, and what you keep Legend-State for: [Coming from Legend-State](/from/legend-state). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/legend-state/">Your Legend-State observables, read by your coding agent</a></p>
