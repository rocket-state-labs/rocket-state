---
title: Where a change of a Legend-State observable came from
description: How the agent tells a change the app made from data loaded from the device (persist) or from the server (sync), in Legend-State 3 by itself and in 1.10.0 to 2.x with loadingState.
---

# Where a change came from

<p class="lede">In a local-first app, the value on screen may have been written by your code, loaded from the device, or loaded from the server, and the bug is often which one came last. Legend-State knows, and the agent is told: each event carries the origin Legend-State gives it.</p>

## Three kinds of change {#origin}

Every event of the observable, in order: connected, then loaded from the device, then from the server, then written by the app, then loaded from the server again.

<HubRows tool="list_events" call='since: "…", label: "Todos", detail: "changes"'>
<HubRow type="legend/Todos" changes="Todos → { items: [] }" note="connected" />
<HubRow type="legend/Todos" flag='origin: "persist"' changes='Todos.items[0] → "Check the fuel"' />
<HubRow type="legend/Todos" flag='origin: "sync"' changes='Todos.items[1] → "Fold the panels"' />
<HubRow type="legend/Todos" changes='Todos.items[2] → "Pack the antenna"' />
<HubRow type="legend/Todos" flag='origin: "sync"' changes='Todos.items[3] → "Check the seals"' />
</HubRows>

| `origin` | The change |
| :-- | :-- |
| none | Your app made it: a `set()`, an array method, a `delete()`, anything that is not loaded data |
| `persist` | A persistence plugin loaded what it had saved on the device |
| `sync` | Legend-State's sync layer wrote it: what the server returned |

The agent reads it in every list and in `get_event`, and the server keeps it with the event: an app change that loaded data overwrote shows as two events, the second marked. [A lost write, found step by step](/libraries/legend-state/worked-session).

## In version 3 {#version-3}

Version 3 tells a listener where each change came from, and the adapter passes it on. Nothing to configure:

```typescript
import { observable } from '@legendapp/state';
import { synced } from '@legendapp/state/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

declare function loadTodos(): Promise<string[]>;

export const todos$ = observable(
  synced({ initial: { items: [] as string[] }, get: async () => ({ items: await loadTodos() }) }),
);

reportLegendObservable(todos$, { identify: 'Todos' });
```

**`sync`** is every change Legend-State marks as coming from its sync layer:

- the data `get` returned, on the first load, on `sync()` and on a refresh;
- a realtime update, from `subscribe`;
- what the server answered to a save, when `set` returns data;
- a revert after a save failed, and a `reset()`.

**`persist`** is what a persistence plugin loaded from the device, when it loads after the observable was made: IndexedDB, AsyncStorage, Expo SQLite. A plugin that reads at once (`localStorage`, MMKV) changes nothing: its data is the observable's first value, which the first event shows.

## In versions 1.10.0 to 2.x: `loadingState` {#loadingstate}

Their listeners are not told where a change came from. Legend-State sets two flags while it applies loaded data, in `internal.globalState`: hand that object over as `loadingState`, and a change made while one of them is up carries the origin, as in version 3.

```ts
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
  loadingState: internal.globalState,
});
```

<HubCompare before="Without it" after="loadingState: internal.globalState">
<template #before>
<HubRow type="legend/Todos" changes="Todos → { items: [] }" note="connected" />
<HubRow type="legend/Todos" changes='Todos.items[0] → "saved"' />
<HubRow type="legend/Todos" changes='Todos.items[0] "saved" → "remote"' />
<HubRow type="legend/Todos" changes='Todos.items[1] → "cake"' />
</template>
<template #after>
<HubRow type="legend/Todos" changes="Todos → { items: [] }" note="connected" />
<HubRow type="legend/Todos" flag='origin: "persist"' changes='Todos.items[0] → "saved"' />
<HubRow type="legend/Todos" flag='origin: "sync"' changes='Todos.items[0] "saved" → "remote"' />
<HubRow type="legend/Todos" changes='Todos.items[1] → "cake"' />
</template>
</HubCompare>

Both runs are Legend-State 2.1.15, with a device plugin that loads `["saved"]` a moment after it is asked and a remote plugin that loads `["remote"]`; the app then pushes `"cake"`.

- **`isLoadingLocal`** is up while a change comes from the device's copy: `persist`. **`isLoadingRemote`** while it comes from the remote: `sync`. Each stays up until the listeners of that change have run, which is when the adapter reads it.
- **The adapter imports nothing of Legend-State**: it reads the two flags of the object you hand it, by name, as each change is reported.
- **Before 1.10.0**, `internal.globalState` has neither flag, and a change carries no origin.

## Read it with the sync state {#with-sync-state}

An origin says who wrote a value. The sync state says what Legend-State is doing about it: loaded or not, a save in flight, a change still queued. A `persist` event right before `isPersistLoaded` flips, after a change of the app's, is the app writing before the device's data arrived. [The sync state](/libraries/legend-state/sync-state).

<p class="next">Next <a href="/libraries/legend-state/sync-state">The sync state</a></p>
