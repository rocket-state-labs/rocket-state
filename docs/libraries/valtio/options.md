---
title: Choose what a Valtio proxy reports
description: The options of reportValtioProxy() - identify and select - with why you would use select, for an undo history, a DOM node in a ref(), a class getter or one part of a large state, and what the agent reads before and after.
---

# Choose what is reported

<p class="lede">By default the agent reads the whole snapshot of your proxy. One option, <code>select</code>, makes it read what you choose instead: less, so that an undo history or a DOM node stays in the app, or more, so that what a class getter computes is there too. Each use below, with what the agent reads without it and with it.</p>

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const editor = proxy({ text: '', selection: [0, 0], fontSize: 14 });

reportValtioProxy(editor, {
  identify: 'Editor', // the only one you must give
  select: (snapshot) => ({ text: snapshot.text, selection: snapshot.selection }),
});
```

## `identify` {#identify}

The label: the proxy's name in the session, in every event's type (`valtio/Editor`), in every path (`Editor.text`), and what the session's `only` and `except` match. It is the one option you must give. Pick the name you would say out loud, and give each proxy its own: [Proxies, labels and components](/libraries/valtio/proxies).

## `select` {#select}

`(snapshot) => unknown`: what of the state is reported, made from its snapshot. Without it, the whole snapshot.

- **It is handed Valtio's snapshot**, the read-only copy of the state's shape your components get from `useSnapshot()`, so it is typed as your state is. It reads; it never writes.
- **It runs only while a session is on**: as the proxy is reported, as a session starts, and after every turn that changed the proxy.
- **It reads the state wherever it is now.** A part that a write replaces (`state.value = { ... }`) is read from its new place at the next turn, which a report of the part itself would miss.
- **What it returns is reported as the state is**: plain data, with getters as their values and tags for what JSON cannot hold. A turn that leaves what it returns the same is not stored.
- **A report it throws for is not made**, and nothing is thrown into your app. The next turn is read again.

### An undo history {#history}

An undo history keeps every earlier state, and `valtio-history` keeps it in the state itself, in a `ref()`. Every turn then writes the whole history down and sends it. The agent wants the present value, and perhaps whether there is anything to undo:

```ts
import { proxy, ref } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

// The shape valtio-history gives: the value, and every earlier one in a ref()
export const draft = proxy({
  value: { text: '' },
  history: ref({ snapshots: [{ text: '' }], index: 0 }),
});

reportValtioProxy(draft, {
  identify: 'Draft',
  select: (snapshot) => ({ text: snapshot.value.text, canUndo: snapshot.history.index > 0 }),
});
```

<HubCompare before="Without it" after="select: the text, and canUndo">
<template #before>
<HubRow type="valtio/Editor" changes='Editor.value.text "Fuel" → "Fuel cell", Editor.history.snapshots[2] → { text: "Fuel cell" }, Editor.history.index 1 → 2' />
</template>
<template #after>
<HubRow type="valtio/Draft" changes='Draft.text "Fuel" → "Fuel cell"' />
</template>
</HubCompare>

The two are the same state, typed into the same way. Without `select`, each turn also adds a whole earlier state to the history and sends the history again; with it, the turn is the one path that changed. An undo, which puts another object in `value`, is read from its new place: `Draft.text "Fuel cell" → "Fuel"`.

### A class getter {#class-getters}

A getter written in a class lives on its prototype, and Valtio's snapshot leaves it out. `select` can read it, and report what it gives:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

class Order {
  lines = [40, 120];
  get sum(): number {
    return this.lines.reduce((total, line) => total + line, 0);
  }
}

export const checkout = proxy({ order: new Order() });

reportValtioProxy(checkout, {
  identify: 'Checkout',
  select: (snapshot) => ({ order: { lines: snapshot.order.lines, sum: snapshot.order.sum } }),
});
```

<HubCompare before="Without it" after="select: the lines, and the sum">
<template #before>
<HubRow type="valtio/Checkout" changes="Checkout.order.lines[2] → 60" />
</template>
<template #after>
<HubRow type="valtio/Checkout" changes="Checkout.order.lines[2] → 60, Checkout.order.sum 160 → 220" />
</template>
</HubCompare>

A derived value is often what the screen shows, and what the agent should compare it with. A getter written on the state's object needs nothing: it is reported as its value already.

### A DOM node, or a large object {#leave-out}

A `ref()` keeps a value out of the proxy, often because it is large or is not data: a DOM node, a canvas, a map widget, a cache. The adapter writes it whole at every report. Leave it out by its key:

```ts
import { proxy, ref } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const board = proxy({
  zoom: 1,
  selectedId: null as string | null,
  canvas: ref({ width: 1920, height: 1080, pixels: new Uint8ClampedArray(1920 * 1080 * 4) }),
});

reportValtioProxy(board, {
  identify: 'Board',
  // Everything but the canvas
  select: ({ canvas, ...rest }) => rest,
});
```

The same holds for one large part of the state you are not working on: report the part you are, and the agent reads less and finds it faster. A whole proxy can also stay out by its label, with the session's `except`.

<p class="next">Next <a href="/libraries/valtio/privacy-and-cost">What never leaves, and what it costs</a></p>
