---
title: rocket-state/adapters/xstate reference
description: Every export of rocket-state/adapters/xstate - xstateInspector(), reportXStateActor(), reportXStateStore() and their types - with signatures, every option, and what each reports, exactly.
---

# `rocket-state/adapters/xstate`

```ts
import { reportXStateActor, reportXStateStore, xstateInspector } from 'rocket-state/adapters/xstate';
import type {
  XStateInspector,
  ReportXStateOptions,
  ReportXStateActorOptions,
  ReportXStateStoreOptions,
  ReportXStateAtomOptions,
  XStateActor,
  XStateActorState,
  XStateSystem,
  XStateEvent,
  XStateInspectionEvent,
  XStateInspectionObserver,
  XStateStore,
  XStateAtom,
  XStateStoreState,
  XStateSubscribable,
  XStateSubscription,
} from 'rocket-state/adapters/xstate';
```

Reports an XState 5 actor and its children, or a store or an atom of XState Store (`@xstate/store`), to [the MCP server](/reference/mcp), where a coding agent reads it. It imports nothing of either library and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/reference/adapters#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your actors](/libraries/xstate/setup).

## `xstateInspector()` {#xstateinspector}

```ts
import type { ReportXStateActorOptions, XStateInspectionEvent } from 'rocket-state/adapters/xstate';

declare function xstateInspector(options: ReportXStateActorOptions): XStateInspector;

interface XStateInspector {
  next(inspectionEvent: XStateInspectionEvent): void;
  stopReporting(): void;
}
```

An inspection observer for XState's own `inspect` option (`createActor()`, `useMachine()`, `useActorRef()`, a provider of `createActorContext()`). It reports the actor it is handed to, from its first event, and every event of its system, as the event `xstate/<identify>`.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The label: the actor's name in the session, in its events' type and in every path |
| `select` | `(state: XStateActorState) => unknown` | the actor as plain data | What is shown in place of the actor. A report it throws for is not made |
| `ignoreEvent` | `(event: XStateEvent) => boolean` | none | `true` for an event not to be named: a change it made is reported without it (its sender still named), and one that changed nothing is not reported. An event it throws for is named |

- **It reports one actor.** It takes as its root the actor whose session id is the `rootId` of the first snapshot it is shown. Handed to a second actor (one made again, by StrictMode or for a new machine), it follows the root it last saw process an event, and leaves out the events of the other's system.
- **`stopReporting()`** ends the label: while a session is on, the label is told ended. XState keeps the observer for the actor's life; what it is told from then on is not read.
- **The report lives until `stopReporting()`**, also after the actor stopped or is done.
- It never throws: XState 5 calls an inspector inside `send()`, unguarded.

## `reportXStateActor()` {#reportxstateactor}

```ts
import type { ReportXStateActorOptions, XStateSystem } from 'rocket-state/adapters/xstate';

declare function reportXStateActor(actor: XStateActor, options: ReportXStateActorOptions): () => void;

interface XStateActor {
  readonly id: string;
  readonly sessionId: string;
  readonly system: XStateSystem;
}
```

Reports an actor that is already made, and every event of its system: the same report, with the same options, as `xstateInspector()`. Hand it the root actor, the one `createActor()` made; its children are shown inside it.

- **It attaches an inspection observer** to the actor's system (`actor.system.inspect()`) as it is called, and sees what happens from then on.
- **It reads the actor's snapshot and its children's** as a session first reads it (as it is called, if one is on) and as every session starts, since a system announces none of the actors it already has. An actor whose system cannot be inspected is shown at those times only.
- **The function it returns** ends the label and removes the observer. On XState 5.0.0 to 5.13.x an observer cannot be removed: it stays attached, doing nothing. Calling it twice is the same as once.
- **The report does not end when the actor stops or is done.** In a component, the effect's cleanup ends it.

## What an actor's report holds {#actor-report}

The label holds the root as plain data, `XStateActorState`, each field only where the snapshot has it:

| Field | What it holds |
| :-- | :-- |
| `value` | The state value |
| `status` | `active`, `done`, `error` or `stopped` |
| `context` | The context. An actor kept in it is written `{ xstate$$type: 1, id }` |
| `tags` | The tags of the active states, as a list, while there is one |
| `handles` | The event types the active states have transitions for, guards not asked, internal ones included; read from the snapshot's `_nodes` (`nodes` in XState 6) and left out where that is not there |
| `output`, `error` | What the actor produced, or what put it in `error` |
| `input` | The input of an actor that is not a machine |
| `src` | A child's source, when a string names it |
| `children` | Each child by its id, shown the same way: five levels below the root, fifty per actor |
| `childrenNotShown` | How many children are left out past those bounds |

Never shown: the machine, the state nodes, the history value, the timers, a live actor.

| What happened | What is reported |
| :-- | :-- |
| An actor of the system processed an event (the root, or a child) | The label, with the event as XState gave it as its action, and the id of the actor that sent it as its origin (none for an event the app sent) |
| A chain of `always` transitions and raised events | One report, of the event that started it |
| An event that changed nothing (no state handles it, or a guard refused it) | Reported, the state unchanged |
| An event sent to an actor that is `stopped`, `done` or in `error` | Reported as it arrives, with `notProcessed: "<id> is <status>"` added to the action |
| An action or a guard of the root threw | The event that caused it, with the root in `error`, once the events sent with it are processed (a promise later) |
| `xstate.snapshot.<id>` | Reported without the snapshot it carries |
| An emitted event, an action, a guard asked, a microstep | Nothing of its own |

## `reportXStateStore()` {#reportxstatestore}

```ts
import type {
  ReportXStateAtomOptions,
  ReportXStateStoreOptions,
  XStateAtom,
  XStateStore,
} from 'rocket-state/adapters/xstate';

declare function reportXStateStore(store: XStateStore, options: ReportXStateStoreOptions): () => void;
declare function reportXStateStore<Value>(
  atom: XStateAtom<Value>,
  options: ReportXStateAtomOptions<Value>,
): () => void;
```

Reports a store of XState Store, or one of its atoms (`createAtom()`, a computed atom, `createAsyncAtom()`, `store.select(...)`), as the event `xstateStore/<identify>`. Returns the function that ends it. A store is told from an atom by its `send`.

| Option | Store | Atom | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | required | required | The label |
| `select` | `(snapshot: Readonly<Record<string, unknown>>) => unknown` | `(value: Value) => unknown` | What is shown. A store's is given its whole snapshot as plain data, every field a string names; an atom's, what `get()` returns. A report it throws for is not made |
| `ignoreEvent` | `(event: XStateEvent) => boolean` | not taken | As for an actor |

| | A store, XState Store 2.2.0 and later | A store before 2.2.0, or an atom |
| :-- | :-- | :-- |
| How it is watched | `store.inspect()`, attached as it is called | `subscribe()`, as a session first reads it, until the report ends |
| A change's action | The event it was sent | None |
| A send that changed nothing, or whose type no transition handles | Reported | Not listed: with no action and no change, the server counts it and keeps no event |
| Shown | `{ status, context }`, with `output` and `error` when it has them, and `hydrated` for a store `persist` made | A store: the same. An atom: its value |

- **A hydration of `persist`** is `{ type: "__persist.rehydrate" }`, origin `persist`, without the stored text.
- **Left out of a store**: what extensions add beside the context (the histories of `undoRedo`, the event lists and symbols of `persist`), the events it emits, its effects, the events a transition triggers (one report, of the event that started them), and a send a transition or a schema refused by throwing.
- **`store.with(extension)` makes a new store**: report that one.
- It never throws into the store, and does nothing while no session is on.

## Types {#types}

```ts
/** An event, as XState and XState Store hand it over. */
interface XStateEvent {
  readonly type: string;
  readonly [field: string]: unknown;
}

/** What XState and XState Store tell an inspector: every field is optional. */
interface XStateInspectionEvent {
  readonly type: string;
  readonly actorRef?: unknown;
  readonly sourceRef?: unknown;
  readonly event?: unknown;
  readonly snapshot?: unknown;
  readonly rootId?: unknown;
}

interface XStateInspectionObserver {
  next(inspectionEvent: XStateInspectionEvent): void;
}

/** The actor system of an XState actor: `actor.system`. */
interface XStateSystem {
  inspect(observer: XStateInspectionObserver): unknown;
}

/** The options of an actor's report, of a store's, of an atom's. */
interface ReportXStateOptions<State> {
  identify: string;
  select?: ((state: State) => unknown) | undefined;
  ignoreEvent?: ((event: XStateEvent) => boolean) | undefined;
}
type ReportXStateActorOptions = ReportXStateOptions<XStateActorState>;
type ReportXStateStoreOptions = ReportXStateOptions<Readonly<Record<string, unknown>>>;
type ReportXStateAtomOptions<Value> = Omit<ReportXStateOptions<Value>, 'ignoreEvent'>;

/** What the agent is shown of an actor. */
interface XStateActorState {
  readonly value?: unknown;
  readonly status?: string;
  readonly context?: unknown;
  readonly tags?: readonly string[];
  readonly handles?: readonly string[];
  readonly output?: unknown;
  readonly error?: unknown;
  readonly input?: unknown;
  readonly src?: string;
  readonly children?: Readonly<Record<string, XStateActorState>>;
  readonly childrenNotShown?: number;
}

/** What the agent is shown of a store, by default. */
interface XStateStoreState {
  readonly status?: unknown;
  readonly context?: unknown;
  readonly output?: unknown;
  readonly error?: unknown;
  readonly hydrated?: unknown;
}

interface XStateSubscription {
  unsubscribe(): void;
}

interface XStateSubscribable {
  subscribe(observer: { next: () => void }): XStateSubscription;
}

/** A store of XState Store, of any major: `send` tells it from an atom. */
interface XStateStore extends XStateSubscribable {
  send(event: never): void;
  inspect?: ((observer: XStateInspectionObserver) => XStateSubscription) | undefined;
}

/** An atom of XState Store. */
interface XStateAtom<Value> extends XStateSubscribable {
  get(): Value;
}
```

- **The types are structural.** They describe the part of an actor, a store or an atom the adapter uses, so they need neither XState nor XState Store installed to type-check, and every actor of XState 5 and every store and atom of XState Store fits them. An actor's and a store's `getSnapshot` is read too, and is not named in these types: the published build shortens a property of that name.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `xstate/<identify>` for an actor, `xstateStore/<identify>` for a store or an atom |
| `action` | The event, as XState gave it; with `notProcessed` for an event an actor did not process. Absent for the label's first event, for a change of an atom or of a store before 2.2.0, and for an event `ignoreEvent` left out |
| `origin` | The id of the actor that sent the event; `persist` for a hydration of XState Store |
| `changes`, `changed` | What the event changed, worked out by the server |
| `ended` | The report was stopped |

An actor's error is state (`status: "error"` and `error`), not an `error` field of the event. How the server shows every field: [What the agent reads back](/agent/events). The session's options (`port`, `only`, `except`, `redact`, ...): [`rocketStateMcp`](/reference/adapters#rocketstatemcp).

<p class="next">Next <a href="/libraries/xstate/releases">Tested releases</a></p>
