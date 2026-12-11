---
title: The sync state of a Legend-State observable, read by your agent
description: Report syncState() of Legend-State 3, or the persist state of versions 1 and 2, beside the observable - its flags, the error of a failed save, and pendingChanges, the changes still queued for the server.
---

# The sync state

<p class="lede">Where a local-first app gets stuck is rarely in the data on screen. It is in whether the data loaded, whether a save went out, what it threw, and which changes are still waiting for the server. Hand the adapter the observable's sync state, and the agent reads all of it, with each flip as an event.</p>

## `syncState` {#syncstate}

The option takes the observable's sync state, and reports it beside the observable under a second label, `<identify> sync`:

```typescript
import { observable, syncState } from '@legendapp/state';
import { synced } from '@legendapp/state/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

declare function loadTodos(): Promise<string[]>;
declare function saveTodos(items: string[]): Promise<void>;

export const todos$ = observable(
  synced({
    initial: { items: [] as string[] },
    get: async () => ({ items: await loadTodos() }),
    set: ({ value }) => saveTodos(value.items),
  }),
);

reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState(todos$) });
```

<HubCompare before="Without it" after="syncState: syncState(todos$)">
<template #before>
<HubRow type="legend/Todos" changes='Todos.items[1] → "Pack the antenna"' />
</template>
<template #after>
<HubRow type="legend/Todos" changes='Todos.items[1] → "Pack the antenna"' />
<HubRow type="legend/Todos sync" changes='Todos sync.numPendingSets 0 → 1, Todos sync.pendingChanges["items/1"] → { previous: null, value: "Pack the antenna" }' />
<HubRow type="legend/Todos sync" changes="Todos sync.isSetting false → true" />
<HubRow type="legend/Todos sync" changes='Todos sync.numPendingSets 1 → 0, Todos sync.pendingChanges["items/1"] removed' />
<HubRow type="legend/Todos sync" changes="Todos sync.isSetting true → false" />
</template>
</HubCompare>

One todo added and saved, as `wait_for_event` returned it with `settleMs: 300`. Without the sync state, the agent sees the todo and nothing of its save. With it, the save is four more events: queued, sent, answered, done.

| Version | What to hand over |
| :-- | :-- |
| 3 | `syncState(todos$)`, for an observable made with `synced()` or given to `syncObservable()` |
| 2 | `todos$.state`, once `persistObservable()` has run. In 2.0.0 alone, the second item of the pair `persistObservable()` returns |
| 1 | What `persistObservable()` returns |

`<identify> sync` is a label like any other: `get_state` reads it, `only` and `except` match it whole, and it ends when the report ends.

## The flags {#flags}

Each flag the sync state has is reported as Legend-State sets it, and each flip is an event. In version 3, once the data loaded:

<HubResult tool="get_state" call='path: "Todos sync"' open="state" result='{"cursor":"1286215142-1286215141008","path":"Todos sync","state":{"isPersistLoaded":true,"isLoaded":true,"isPersistEnabled":true,"isSyncEnabled":true,"isGetting":false,"isSetting":false,"numPendingGets":0,"numPendingSets":0,"pendingChanges":{}}}'>
<template #isPersistLoaded>The device's copy has loaded.</template>
<template #isLoaded>The server's data has loaded.</template>
<template #isGetting>A load is in flight; <code>numPendingGets</code> counts them.</template>
<template #isSetting>A save is in flight; <code>numPendingSets</code> counts them.</template>
<template #pendingChanges>The changes queued for the server: below.</template>
</HubResult>

| Version 3 | Versions 1 and 2 |
| :-- | :-- |
| `isPersistLoaded`, `isLoaded` | `isLoadedLocal`, `isLoaded`, `isLoadedRemote` |
| `isPersistEnabled`, `isSyncEnabled` | `isEnabledLocal`, `isEnabledRemote` |
| `isGetting`, `numPendingGets` | |
| `isSetting`, `numPendingSets` | |
| `lastSync`, `error` | `error`, `remoteError`, `dateModified` |

A flag the sync state does not have is not shown (`lastSync` appears once Legend-State sets it). In versions 1 and 2, after a device plugin and a remote plugin loaded:

<HubResult tool="get_state" call='path: "Todos sync"' result='{"cursor":"11101252004-11101252003006","path":"Todos sync","state":{"isLoaded":true,"isLoadedLocal":true,"isEnabledLocal":true,"isEnabledRemote":true,"pendingChanges":{}}}' />

**Versions 1 and 2 change no flag as a save starts or ends**: the agent follows a save by the pending list alone, and `error` there is the one a remote plugin sets.

## The changes still queued: `pendingChanges` {#pending-changes}

Legend-State keeps a list of the changes it has not yet sent, or sent and not seen answered, behind a function (`getPendingChanges()`). The adapter reads it and reports it beside the flags:

- **By Legend-State's path**, `"items/1"`: `pendingChanges["items/1"]`.
- **Each entry as `{ previous, value }`**: the value before the change (`null` where there was none) and after. A write of the whole observable has the whole value.
- **`{}` when nothing is queued.**

### When it is read {#when}

Legend-State fills the list a moment after a change, and tells no listener. So while a session is on, the adapter reads it again one task after every change of the observable (several changes in one task share one look), and reports it if it is another than the one last reported, and also at every flip of a flag. With `debounceSet`, a change waits in the list before its save starts, and no flag flips; the agent still sees it:

<HubRows tool="list_events" call='since: "…", detail: "changes"' caption="debounceSet: 200. The change, and the list a moment later: no save has started yet.">
<HubRow type="legend/Todos" changes='Todos.items[2] → "Pack the antenna"' />
<HubRow type="legend/Todos sync" changes='Todos sync.pendingChanges["items/2"] → { previous: null, value: "Pack the antenna" }' />
</HubRows>

### What it is, in each version {#what-it-is}

It is Legend-State's list of the changes queued for the server, which is not always the list of changes not yet saved:

| Version | A change leaves the list |
| :-- | :-- |
| 3, from 3.0.0-beta.0 | After a save that does not fail, unless the path was written again meanwhile, or the plugin lists it in `failedChanges` |
| 3, the 3.0.0-alpha releases | The same, only for an observable also persisted on the device |
| 1 and 2 | Only after the remote plugin's save resolves to an object. A plugin of `{ get, set }` functions, and the fetch and query plugins, resolve to nothing, and even then a saved change can stay listed |

## A save that failed: `error` {#error}

A save that throws leaves the change in the list and its error on the sync state. The screen shows the change, as Legend-State intends; the agent reads that the server refused it:

<HubResult tool="get_state" call='path: "Todos sync"' open="state" result='{"cursor":"16820175604-16820175603009","path":"Todos sync","state":{"isPersistLoaded":true,"isLoaded":true,"isPersistEnabled":true,"isSyncEnabled":true,"isGetting":false,"isSetting":true,"numPendingGets":0,"numPendingSets":1,"error":{"__type":"Error","value":"Error: 401 Unauthorized"},"pendingChanges":{"items/1":{"previous":null,"value":"Pack the antenna"}}}}'>
<template #isSetting>As Legend-State 3.0.0-beta.48 left it after the failed save: read <code>error</code> and the list, not this flag alone.</template>
<template #error>What the save threw, as <code>"Error: 401 Unauthorized"</code>: the name and message, never the stack.</template>
<template #pendingChanges>The change the server never took.</template>
</HubResult>

- **The error is Legend-State's**, reported as it holds it, until Legend-State clears it. In 3.0.0-beta.48 a later save that succeeds leaves it there, and the next load clears it.
- **In 3.0.0-alpha.35 to 3.0.0-beta.0**, a failed save sets `error` only when the observable asks for retries (`retry`). From 3.0.0-beta.1 it always does.
- **A save that fails is not an error event** (an event with `error` of its own): nothing threw into your app. The agent finds it by the path `Todos sync.error`, `wait_for_event` with `path: "Todos sync.error"`.

The whole story, from the screen to the fix: the replay on [the first page](/libraries/legend-state/#what-it-reads).

## What is not shown {#not-shown}

- **The sync state's functions**: `sync`, `reset`, `getPendingChanges` and the others. They are what the app calls, not what it holds.
- **Its counters of loads under way**, `numPendingLocalLoads` and `numPendingRemoteLoads`, and every other field not in the table above.

What it costs: a listener on the sync state from the moment it is connected, and, while a session is on, one timer a task after each change of the observable, which reads the list. The function `reportLegendObservable()` returned ends both, and the label `<identify> sync` with them. [What it costs](/libraries/legend-state/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/legend-state/observables">Observables, labels and history</a></p>
