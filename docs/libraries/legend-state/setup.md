---
title: Connect your Legend-State observables
description: Hand an observable to reportLegendObservable(), with its sync state for a synced one, turn the session on with rocketStateMcp, connect your coding agent, and try it on a live observable in the page.
---

# Connect your observables

<p class="lede">One call beside each observable you want the agent to read, and one line in your app's entry, both in development only. Below, the real Legend-State 3 runs in this page with the real adapter, synced with a server that lives in the page: press its buttons and read what your agent would.</p>

<LegendStateLiveStage />

The observables on the stage, as the stage runs them (the server's two functions answer after a moment, and the last button makes the next save fail):

::: code-group

```typescript [Legend-State 3]
import { batch, observable, syncState } from '@legendapp/state';
import { synced } from '@legendapp/state/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

interface Todo {
  id: number;
  title: string;
  done: boolean;
}

declare function loadTodos(): Promise<Todo[]>;
declare function saveTodos(todos: Todo[]): Promise<void>;

export const todos$ = observable(
  synced({
    initial: { items: [] as Todo[] },
    get: async () => ({ items: await loadTodos() }),
    set: ({ value }) => saveTodos(value.items),
  }),
);

export const session$ = observable({ user: null as string | null, accessToken: null as string | null });

reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState(todos$) });
reportLegendObservable(session$, { identify: 'Session' });

// The buttons
export function tickAll() {
  batch(() => {
    todos$.items.peek().forEach((_todo, index) => todos$.items[index].done.set(true));
  });
}

export function refresh() {
  return syncState(todos$).peek().sync();
}
```

:::

What to look for on the stage:

- **The first request carries every label**: `Todos`, `Todos sync` and `Session`, each shown as soon as it is connected, its first event naming the whole label as changed. Then the server's list arrives and `isLoaded` flips. Pick that event and open *What the app sent*: it carries `origin: "sync"`, the data is the server's.
- **Every change is one event**, with the paths it changed. `Tick them all` ticks every todo inside one `batch()`, and is one event.
- **A save is four.** The change, then `Todos sync` lists it in `pendingChanges`, `isSetting` goes up as the save starts, and both come down when the server answers.
- **A teammate's todo arrives with `origin: "sync"`** (open *What the app sent*): the server's list was loaded again, so the change is not the app's. While a change of yours is still queued, Legend-State keeps your list over the server's.
- **Sign in sends a token**, and the session never gets it: `accessToken` is written `{ "__type": "Redacted" }` before it leaves the app. Pick the event and open *What the app sent*.
- **Refuse the next save, then add a todo.** The screen shows the todo; `Todos sync` shows the `error` the save threw and the change still queued.

## `reportLegendObservable()` {#reportlegendobservable}

Hand it the observable and a label. It returns the function that ends the report:

```ts
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const shop$ = observable({ cart: { items: [{ id: 7, qty: 1 }], total: 12 }, user: 'Ada' });

export const stopReportingShop = reportLegendObservable(shop$, { identify: 'Shop' });
```

- **Any observable**: one made with `observable()`, a child of one (`shop$.cart`), one that holds a primitive or a list, a `computed()`, and the observables Legend-State's helpers return. The observables of versions 1, 2 and 3 all fit as they are, with no cast.
- **Beside the observable**, at module level, in the same file or in the one that turns the session on. Call it once per observable.
- **A change anywhere inside is a change of it.** `shop$.cart.items[0].qty.set(2)` is an event of `Shop`. [What the agent reads](/libraries/legend-state/what-the-agent-reads).
- **It reads with `peek()`**, so reporting never makes a component or an `observe()` depend on the observable.

### A synced or persisted observable {#syncstate}

Hand over its sync state as well, and the agent reads it under a second label, `<identify> sync`: whether the data is loaded, whether a save is in flight, the error it left, and the changes still queued for the server. Each version keeps the sync state in its own place:

::: code-group

```typescript [Legend-State 3]
import { observable, syncState } from '@legendapp/state';
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage';
import { synced } from '@legendapp/state/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

declare function loadTodos(): Promise<string[]>;
declare function saveTodos(items: string[]): Promise<void>;

const savedOnTheDevice = { name: 'todos', plugin: ObservablePersistLocalStorage };

export const todos$ = observable(
  synced({
    initial: { items: [] as string[] },
    persist: savedOnTheDevice,
    get: async () => ({ items: await loadTodos() }),
    set: ({ value }) => saveTodos(value.items),
  }),
);

reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState(todos$) });
```

```ts [Legend-State 2]
import { internal, observable } from '@legendapp/state';
import { persistObservable } from '@legendapp/state/persist';
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const todos$ = persistObservable(observable({ items: [] as string[] }), {
  local: 'todos',
  pluginLocal: ObservablePersistLocalStorage,
});

reportLegendObservable(todos$, {
  identify: 'Todos',
  syncState: todos$.state,
  // Names `persist` or `sync` as the origin of loaded data, as version 3 does by itself
  loadingState: internal.globalState,
});
```

:::

- **Version 3**: `syncState(todos$)`, for an observable made with `synced()` or given to `syncObservable()`.
- **Version 2**: `todos$.state` once `persistObservable()` has run (it returns the observable it was given). In 2.0.0 alone, `persistObservable()` returns a pair, and the sync state is its second item.
- **Version 1**: what `persistObservable()` returns is the sync state itself.
- **`loadingState`**, for versions 1.10.0 to 2.x: `internal.globalState` of `@legendapp/state`. Version 3 says where loaded data came from by itself, so it needs none. [Where a change came from](/libraries/legend-state/origins#loadingstate).

Every flag, the pending list, and what each version shows: [The sync state](/libraries/legend-state/sync-state).

## Turn the session on {#session}

The session is what your observables report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Tasks' });
}
```

- **Before or after the observables**, in any order. An observable connected before the session starts is told to it as it starts.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [Turn a session on](/agent/session#mcp-option).
- **Until it is on, the adapter sends nothing and reads nothing.**

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The observables report into that session, beside the pods: [Alongside pods](/agent/session#alongside-pods).

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a todo and tell me whether it reached the server." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [What the agent reads](/libraries/legend-state/what-the-agent-reads).

## An observable made in a component {#in-a-component}

`useObservable()` makes an observable for one component. Report it in an effect, which ends the report as the component unmounts, under a label no other instance shares:

```tsx
import React, { useEffect } from 'react';
import { useObservable, useSelector } from '@legendapp/state/react';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export function QuantityPicker({ productId }: { productId: string }) {
  const picker$ = useObservable({ quantity: 1 });
  useEffect(
    () => reportLegendObservable(picker$, { identify: `QuantityPicker ${productId}` }),
    [picker$, productId],
  );
  const quantity = useSelector(() => picker$.quantity.get());
  return <button onClick={() => picker$.quantity.set((count) => count + 1)}>Quantity {quantity}</button>;
}
```

Two instances under one label would share it: the label shows the one that changed last. [Observables, labels and history](/libraries/legend-state/observables#made-again).

## Where the observable is made {#where}

| The observable is made | What to do |
| :-- | :-- |
| Once, in a module | Report it beside it, as above |
| In a component, `useObservable()` | In an effect, under a label of its own: above |
| On a server, for each request (Next.js, Remix) | Report it, and turn the session on in the browser only: the server's observables then report nothing |
| In a test | Nothing: with no session on, nothing is sent. A lazy observable is still activated as it is connected: [Lazy observables](/libraries/legend-state/what-the-agent-reads#lazy) |

## Out of your production build {#production}

Put the reports behind the same check as the session. A production build then carries nothing of Rocket State: not the adapter, not the session, not the sender, and a lazy observable is not activated by a listener of the adapter's.

```ts
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const cart$ = observable({ items: [] as string[] });

if (process.env.NODE_ENV !== 'production') {
  reportLegendObservable(cart$, { identify: 'Cart' });
}
```

Vite and React Native write the check their own way: [Out of your production build](/agent/production#production). What the adapter costs while it is there: [What never leaves, and what it costs](/libraries/legend-state/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/legend-state/what-the-agent-reads">Changes, values and labels</a></p>
