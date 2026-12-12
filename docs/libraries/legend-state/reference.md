---
title: rocket-state/adapters/legend-state reference
description: Every export of rocket-state/adapters/legend-state - reportLegendObservable() and its types - with its signature, every option, and what it reports, exactly.
---

# `rocket-state/adapters/legend-state`

```ts
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import type {
  LegendObservable,
  LegendChange,
  LegendLoadingState,
  ReportLegendObservableOptions,
} from 'rocket-state/adapters/legend-state';
```

Reports a Legend-State observable to [the MCP server](/reference/mcp), where a coding agent reads it: Legend-State 1.2.0 and later, and the pre-releases of version 3 from 3.0.0-alpha.35 on. It imports nothing of Legend-State and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/agent/session#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your observables](/libraries/legend-state/setup).

## `reportLegendObservable()` {#reportlegendobservable}

```ts
import type { LegendObservable, ReportLegendObservableOptions } from 'rocket-state/adapters/legend-state';

declare function reportLegendObservable(
  observable: LegendObservable,
  options: ReportLegendObservableOptions,
): () => void;
```

Reports what the observable holds as it is connected, and after every change, as the event `legend/<identify>`. Returns the function that ends it.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The label: the observable's name in the session, in its events' type and in every path |
| `syncState` | `LegendObservable \| undefined` | none | The observable's sync state, reported beside it under `<identify> sync`: `syncState(todos$)` in version 3, `todos$.state` after `persistObservable()` in version 2 (in 2.0.0, the second item of the pair it returns), what `persistObservable()` returns in version 1 |
| `loadingState` | `LegendLoadingState \| undefined` | none | For versions 1.10.0 to 2.x: `internal.globalState` of `@legendapp/state`. A change made while it says data is loading has the origin `persist` (from the device) or `sync` (from the remote), as version 3 says by itself. Read as each change is reported |

**What it reports**

| What happens | Reported |
| :-- | :-- |
| The observable is connected | What it holds, read with `peek()`, as the first event of its label |
| A `set()`, an array method, a `delete()` anywhere inside it | What it holds after, once per change |
| A `batch()`, or the writes between `beginBatch()` and `endBatch()` | What it holds after the batch, once |
| A write that leaves the value as it was | Nothing: Legend-State tells no listener |
| A change Legend-State 3 marks as coming from its sync layer (remote data, the answer to a save, a revert after a failed save, a `reset()`) | The same, with `origin: "sync"` |
| A change Legend-State 3 marks as loaded by a persistence plugin | The same, with `origin: "persist"`. A plugin that reads synchronously (`localStorage`, MMKV) makes no such change |
| In 1.10.0 to 2.x, a change while `loadingState` says local or remote data is loading | The same, with `persist` or `sync` |
| A write Legend-State throws for | Nothing: the error reaches the app as before |

**The sync state**, given `syncState`, is reported under `<identify> sync`, as it is connected and at every change of it:

- The flags it has of `isPersistLoaded`, `isLoaded`, `isPersistEnabled`, `isSyncEnabled`, `isGetting`, `isSetting`, `numPendingGets`, `numPendingSets`, `lastSync` and `error` (version 3), and of `isLoadedLocal`, `isLoaded`, `isLoadedRemote`, `isEnabledLocal`, `isEnabledRemote`, `error`, `remoteError` and `dateModified` (versions 1 and 2), as Legend-State gives them. Not its functions, nor `numPendingLocalLoads` and `numPendingRemoteLoads`.
- `pendingChanges`: what `getPendingChanges()` returns, by Legend-State's path (`'items/1'`), each entry as `{ previous, value }` (`previous` is `null` where there was none; `value` is the whole value for a write of the observable itself), and `{}` when it is empty or the sync state has no `getPendingChanges`. While a session is on, it is read again a task after every change of the observable (several changes in one task share one look) and reported if it is another, compared as JSON; a list JSON cannot write is taken to be another.
- Versions 1 and 2 change no flag as a save starts or ends. The pending list is the changes queued for the remote, which is not the changes not yet saved: [what it is, in each version](/libraries/legend-state/sync-state#what-it-is).

**Behaviour**

- **Lazy observables are activated.** Listening runs or starts a `computed()`, and in version 3 an observable made of a function, `linked()` or `synced()`, as it is connected, also while no session is on, and keeps it active until reporting stops; a synced observable goes on syncing, its realtime subscription included.
- **A function inside a version 3 observable** (a computed child) is reported as a function until something reads it, and by its value from then on.
- **Versions 1 and 2 keep an observable placed inside another as the observable itself**, linked to nothing: while it is there, the outer observable is reported as `{ "__type": "Unserializable" }` (one of a primitive, as Legend-State's own object: its `_node`, and from 1.4.0 its bound methods). Before 1.9.0 the same is true of a `computed()` placed inside. Version 3 links it, and reports its value.
- **A promise**: the observable's own is reported by its value once it settles. One inside it is reported by its value once something reads it (version 3), as soon as it settles (version 2), or as `{ "__type": "Promise" }` (version 1).
- **The returned function** removes the listeners on the observable and on its sync state and the pending timer. While a session is on, the label (and `<identify> sync`) is told ended. Calling it again does nothing.
- **One label shows one observable.** A second report under a live label takes it, and the first goes quiet until it changes. In development, while a session is on, a warning says so, once per label, for the first three labels of a program.
- It never writes to an observable, and never throws into one.

## Types {#types}

```ts
/** The part of an observable the adapter uses: every observable of versions 1, 2 and 3 has it. */
interface LegendObservable {
  /** The raw value, read without tracking. */
  peek(): unknown;
  onChange(listener: (change: LegendChange) => void): () => void;
}

/** What Legend-State hands a listener of onChange, as far as the adapter reads it. */
interface LegendChange {
  value: unknown;
  /** Version 3: the change came from the remote data of a sync plugin. */
  isFromSync?: boolean | undefined;
  /** Version 3: the change came from what a persistence plugin saved on the device. */
  isFromPersist?: boolean | undefined;
}

/** `internal.globalState` of Legend-State 1.10.0 to 2.x, as far as the adapter reads it. */
interface LegendLoadingState {
  readonly isLoadingLocal?: boolean;
  readonly isLoadingRemote?: boolean;
}

interface ReportLegendObservableOptions {
  identify: string;
  loadingState?: LegendLoadingState | undefined;
  syncState?: LegendObservable | undefined;
}
```

- **The adapter declares these instead of importing Legend-State's types**, so the observables of every version fit them as they are, without a cast: one made with `observable()`, a child, a primitive, a list, a `Map` or a `Set` inside, a `computed()`, a version 3 observable with a function child, the sync states of versions 2 and 3, and the observables `trackHistory()` and `undoRedo()` return. Something that is not an observable (a store of another library, an object with only `peek`) does not fit.
- **Before 1.0.0** a listener of `onChange` was handed the value itself, not an object that describes the change: those releases are not supported. 1.0.0 and 1.1.0 make no observable of a `Map` or a `Set`, and are not supported either.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `legend/<identify>`, or `legend/<identify> sync` |
| `origin` | `sync` or `persist`, where Legend-State says (version 3, or 1.10.0 to 2.x with `loadingState`); absent for a change the app made |
| `changes`, `changed` | What the event changed, worked out by the server |
| `ended` | The report was stopped |

No event of the Legend-State adapter has an `action`, an `error` of its own or `changedInPlace`: a failed save is a change of `<identify> sync`, at the path `<identify> sync.error`. How the server shows every field: [What an event says](/reference/mcp#events). The session's options (`port`, `only`, `except`, `redact`, ...): [`rocketStateMcp`](/agent/session#mcp-option).

<p class="next">Next <a href="/libraries/legend-state/releases">Tested releases</a></p>
