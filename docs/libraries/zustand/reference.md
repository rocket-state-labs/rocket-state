---
title: rocket-state/adapters/zustand reference
description: Every export of rocket-state/adapters/zustand - zustandReporter(), reportZustandStore() and their types - with signatures, every option, and what each reports, exactly.
---

# `rocket-state/adapters/zustand`

```ts
import { reportZustandStore, zustandReporter } from 'rocket-state/adapters/zustand';
import type {
  ReportZustandStoreOptions,
  ZustandReporter,
  ZustandReporterOptions,
  ZustandStore,
} from 'rocket-state/adapters/zustand';
```

Reports a Zustand store, made with `create()` or `createStore()`, to [the MCP server](/reference/mcp), where a coding agent reads it. It imports nothing of Zustand and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/agent/session#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your store](/libraries/zustand/setup).

## `zustandReporter()` {#zustandreporter}

```ts
import type { ZustandReporterOptions } from 'rocket-state/adapters/zustand';

declare function zustandReporter(options: ZustandReporterOptions): ZustandReporter;

interface ZustandReporter {
  <Creator>(
    initializer: unknown extends Creator ? never : [Creator][Creator extends unknown ? 0 : never],
  ): Creator;
  <Creator>(initializer: Creator): Creator;
  stopReporting(): void;
}
```

A Zustand middleware: it takes the function that makes the state and returns it with the same type, so the middlewares outside it and inside it keep theirs, with no cast. (The first signature takes its type from where the reporter is used, so that Zustand 4's middlewares, which read the state's type from the function they are handed, are not handed `never[]` for an empty list.) It reports the store's state as the store is made, and after every change, the state then, as the event `zustand/<identify>`.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The label: the store's name in the session, in its events' type and in every path |

**Where it goes.** Around the function that makes the state, inside every other middleware: `devtools(persist(zustandReporter({ identify })(createState), options))`. Put `combine(...)` and `redux(...)` inside it, whole; `immer` and `subscribeWithSelector` may go on either side. [Each place, with what it gives](/libraries/zustand/middlewares).

**What it reports**

| The store | Reported |
| :-- | :-- |
| Is made | Its state, as the function made it (with `combine`'s part, for `combine` inside it) |
| Takes a write through the `set` its function was handed, or `store.setState` | The state, with the action: a string third argument as `{ type: name }`, an object as it was given, none if none was given |
| Takes a write that leaves the very object it was given, `Object.is` | Nothing: Zustand tells no listener of it |
| Takes a write that makes a new object with the same values | The state, with its action. On the server, one with no action is counted, not stored |
| Changes with no write of the reporter's under way, while `persist` has not hydrated it (`hasHydrated()` is `false`) | The state, with the origin `persist`: the hydration, with synchronous storage too, `rehydrate()` included |
| Goes back to the very object `getInitialState()` returns | The state, with the origin `reset`, and the write's action where it had one |
| Changes with no write of the reporter's under way otherwise (`devtools` going back in time, a hydration that failed and was not tried again) | The state, with no action and no origin |

- **Order.** Listening from the moment the store is made, the reporter is told of each change first, and each state is reported once. A write a listener of the app makes as it hears of another is reported after it, with its own name.
- **A write the reporter passes on is never changed**: every argument reaches the next `set` as it was given, the name included, and what it returns is returned.
- **A write whose listener throws** leaves no name behind for the next change (`finally`), and the error reaches the app as before.
- **One reporter, one store.** Given to more than one store (a store made again, by hot reload, per request, or in a `useState` initializer under StrictMode), it reports each under its one label, and the label shows the one made or changed last; in development, while a session is on, a warning says so, once per label, for the first three labels of a program. It holds no list of the stores, only the one shown.
- **`stopReporting()`** ends the reports of every store the reporter made: while a session is on, the label is told ended. Each store goes on working: the `set` its functions were handed passes writes on as before, unread, and `store.setState` is put back (on a store the label did not show, at its next change; and only while no middleware has put a `setState` of its own over it). A store it makes afterwards is reported afresh.
- **Before Zustand 0.2.1** a middleware is handed no store: it hands the function on, and reports nothing.
- It does nothing until a session is on, never changes a write, and never throws into the store. What it costs: one listener of the store, and one more call and one small object in every write.

## `reportZustandStore()` {#reportzustandstore}

```ts
import type { ReportZustandStoreOptions, ZustandStore } from 'rocket-state/adapters/zustand';

declare function reportZustandStore(
  store: ZustandStore,
  options: ReportZustandStoreOptions,
): () => void;
```

Reports what a store holds as it is connected, and every change of it, from the store's own `subscribe`: for a store the app cannot change where it is made (one a library made). A hook made by `create()` is a store, from Zustand 3 on; before, `create()` returns `[useStore, api]`, and `api` is. Returns the function that ends it, and tells the session the label ended.

| | `zustandReporter()` | `reportZustandStore()` |
| :-- | :-- | :-- |
| The action of a change | The write's name | No: a store tells its listeners that it changed, never who changed it |
| A named write that changed nothing | Reported | Reported as a change with no action, which the server counts and does not store |
| The hydration, synchronous storage | `origin: "persist"`, after the state the function made | Already in the first report: the store was hydrated before it was handed over |
| The hydration, asynchronous storage | `origin: "persist"`; the app's writes while storage answers keep their names | The first change between `onHydrate` and `onFinishHydration` is `persist`: an app's write in that time is taken for it |
| A hydration that failed | Never `persist`: the app's writes keep their names | The first change after it is `persist`, and no later one |
| `persist`'s hydrations are read from | Zustand 3.6.3 | Zustand 3.6.5 |
| A reset (`getInitialState()`, 4.5.0 on) | `origin: "reset"`, with the write's name | `origin: "reset"` |
| A listener of the app, subscribed before, that writes | Reported after the change it reacted to | The later state only, once |
| Works with | Zustand 0.2.1 and later | Zustand 0.0.1 and later |

It also skips a state already reported (`Object.is`, as Zustand compares), listens to the hydrations of `persist` until it is ended, and does nothing until a session is on. Give a store one of the two, not both, or every change is reported twice. A store that lost its label to another under it stays quiet until it changes, and its end then tells the server nothing.

## Types {#types}

```ts
/** What both ways of connecting a store take. */
interface ZustandReporterOptions {
  identify: string;
}

interface ReportZustandStoreOptions {
  identify: string;
}

/** The part of a Zustand store `reportZustandStore()` uses. */
interface ZustandStore {
  getState(): unknown;
  subscribe(listener: () => void): () => void;
}
```

- **`ZustandStore`'s listener takes no argument.** What Zustand hands a listener changed between versions (the state, a slice of it, the state before), and a listener that asks for more than a version hands over is refused by that version's types. The adapter reads the store instead. Every store from Zustand 0.0.1 fits it, a store with any middleware included, as it is typed.
- **`ZustandReporter` is generic in the function it is handed**, not in Zustand's types: the package needs no Zustand to be typed, and fits the types of Zustand 3.7, 4.5 and 5.
- **The name of a write is typed by Zustand**, which takes a third argument to `set` where `devtools` is in the chain.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `zustand/<identify>` |
| `action` | The write's name as `{ type }`, or the object it was given; absent for a write given none and for every report of `reportZustandStore()` |
| `origin` | `persist` for a hydration, `reset` for the store back at its first state; absent otherwise |
| `changes`, `changed` | What the event changed, worked out by the server |
| `ended` | The report was stopped |

No event of the Zustand adapter has `error` or `changedInPlace`. How the server shows every field: [What the agent reads back](/agent/events#reading-events). The session's options (`port`, `only`, `except`, `redact`, ...): [Turn a session on](/agent/session#mcp-option).

<p class="next">Next <a href="/libraries/zustand/releases">Tested releases</a></p>
