---
title: rocket-state/adapters/redux reference
description: Every export of rocket-state/adapters/redux - reduxReporter(), reportReduxStore() and their types - with signatures, every option, and what each reports, exactly.
---

# `rocket-state/adapters/redux`

```ts
import { reduxReporter, reportReduxStore } from 'rocket-state/adapters/redux';
import type {
  ReduxReporter,
  ReduxMiddlewareApi,
  ReduxReporterOptions,
  ReduxStateOptions,
  ReduxAction,
  ReduxStore,
  ReportReduxStoreOptions,
} from 'rocket-state/adapters/redux';
```

Reports a Redux store, plain Redux or Redux Toolkit, to [the MCP server](/reference/mcp), where a coding agent reads it. It imports nothing of Redux and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/reference/adapters#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your store](/libraries/redux/setup).

## `reduxReporter()` {#reduxreporter}

```ts
import type { ReduxReporterOptions } from 'rocket-state/adapters/redux';

declare function reduxReporter<State = unknown>(
  options: ReduxReporterOptions<State>,
): ReduxReporter;

interface ReduxReporter {
  (api: ReduxMiddlewareApi): <Dispatched>(
    next: (action: Dispatched) => unknown,
  ) => (action: Dispatched) => unknown;
  stopReporting(): void;
}

interface ReduxMiddlewareApi {
  getState(): unknown;
}
```

A Redux middleware that reports the store's state as the store is created, and after every action, the state it left with that action, as the event `redux/<identify>`.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The label: the store's name in the session, in its events' type and in every path |
| `stateSanitizer` | `(state: State) => unknown` | the whole state | What of the state is reported. A change that leaves what it returns the same is not reported. A report it throws for is not made |
| `selectors` | `Readonly<Record<string, (state: State) => unknown>>` | none | Named selectors, or a slice's `selectors` as they are, whose results are reported under a second label, `<identify> selectors`. Run with the state when it is a new object; reported with the action when a result changed (`Object.is`). One that throws is reported as the error it threw |
| `actionsDenylist` | `string \| readonly string[]` | none | Actions left out: a pattern, or a list joined with `\|`, found anywhere in a string `type` |
| `actionsAllowlist` | `string \| readonly string[]` | none | The only actions reported, matched the same way. When it is given, the denylist is not read |
| `predicate` | `(state: State, action: ReduxAction) => boolean` | none | Given the state the action left: `false` leaves the action out |
| `actionSanitizer` | `(action: ReduxAction) => unknown` | the action | What is reported in place of an action. Not called for what is not an action |

Every option's function is called only while a session is on. One that throws keeps the action in (`actionsDenylist`, `actionsAllowlist` with a pattern that is not one, `predicate`), reports the action as it is (`actionSanitizer`), or skips that one report (`stateSanitizer`); a selector that throws is reported as its error. The names and meanings are those of the Redux DevTools options. [Each, with what the agent reads before and after](/libraries/redux/options).

**What it reports**

| Dispatched | Reported |
| :-- | :-- |
| An action, through the reducers | The state it left, with the action (or `actionSanitizer`'s). Also an action that changed nothing |
| An action the options leave out | What it changed of what is reported, at once, with no action; nothing if it changed nothing |
| An action after which the state is the very object it was, or holds the very same top-level values | The same, with `sameObject`: the server marks the event `changedInPlace` if the content changed |
| Something the rest of the chain throws for (a reducer, Redux refusing it, a store listener, a middleware after the reporter) | An event of the label with `error` (`"<name>: <message>"`) and what was dispatched, also for an action the options leave out; then the very error is thrown on. Once, for the innermost dispatch an error goes out of |
| A thunk, a promise, anything that is not an object with a `type` | Nothing: it is passed on, and what the rest of the chain returns is returned untouched. The actions it leads to are reported |
| What `replaceReducer()` changed | Without an action, as the next action arrives, before it |
| A slice injected with `combineSlices().inject()` or `injectInto()` | With the next action, whose reducers put it in the state |

- **Order.** Actions are reported in the order the reducers ran them, each with the state it left, also when one is dispatched while another is being dispatched (by a store listener, or a middleware after the reporter). An action that changed nothing is placed before the actions dispatched during its own dispatch. The reports leave as the outermost dispatch returns.
- **Placement.** Last in the chain, after the thunk middleware and every other one; with RTK Query, after the API's middleware. [Why](/libraries/redux/async#rtk-query).
- **Auto-batching.** Toolkit 2's `autoBatchEnhancer` delays listeners, not middleware: each action is reported on its own.
- **One reporter, one store.** Given to several, it reports each under its one label, and the label shows the one made or changed last; in development, while a session is on, a warning says so, once per label, for the first three labels of a program. It holds no list of the stores, only the one shown.
- **`stopReporting()`** ends the reports of every store the reporter was given: while a session is on, each label (and `<identify> selectors`) is told ended. Each store goes on working, and the reporter passes every action on as before; a store given to it afterwards is reported afresh.
- It never changes a state or an action, and never throws into the store.

## `reportReduxStore()` {#reportreduxstore}

```ts
import type { ReduxStateOptions } from 'rocket-state/adapters/redux';

declare function reportReduxStore<State>(
  store: ReduxStore<State>,
  options: ReportReduxStoreOptions<State>,
): () => void;

interface ReduxStore<State = unknown> {
  getState(): State;
  subscribe(listener: () => void): () => void;
}

type ReportReduxStoreOptions<State = unknown> = ReduxStateOptions<State>;
```

Reports what a store holds as it is connected, and every change of it, from the store's own `subscribe`: for a store the app cannot add a middleware to. Takes `identify`, `stateSanitizer` and `selectors`, as the reporter does. Returns the function that ends it, and tells the session the label (and `<identify> selectors`) ended.

| | `reduxReporter()` | `reportReduxStore()` |
| :-- | :-- | :-- |
| The action of a change | Yes | No: a store tells its listeners that something was dispatched, never what |
| An action that changed nothing | Reported | Not reported |
| A dispatch that threw | An event with `error` | Not reported: the error reaches the app as before |
| Auto-batched actions (`meta.RTK_autoBatch`, Toolkit 2's default) | Each on its own | One change for those its listeners hear at once, at the next animation frame by default |
| What `replaceReducer()` changed | With the next action | As it happens |
| A state changed in place | Marked `changedInPlace` | Marked `changedInPlace`: while a session is on, every dispatch writes the state down, so the server can compare |
| Options | Every option above | `identify`, `stateSanitizer`, `selectors` |

An action is also one report with those a listener subscribed before it dispatches as it hears of it. Give a store one of the two, not both, or every change is reported twice. It does nothing until a session is on, and never throws into the store.

## Types {#types}

```ts
/** An action, as the options are handed it: a Redux action, with its fields. */
interface ReduxAction {
  readonly type: unknown;
  readonly [field: string]: unknown;
}

/** What both ways of connecting a store take. */
interface ReduxStateOptions<State = unknown> {
  identify: string;
  stateSanitizer?(state: State): unknown;
  selectors?: Readonly<Record<string, (state: State) => unknown>>;
}

/** The options of `reduxReporter()`. */
interface ReduxReporterOptions<State = unknown> extends ReduxStateOptions<State> {
  actionsDenylist?: string | readonly string[];
  actionsAllowlist?: string | readonly string[];
  predicate?(state: State, action: ReduxAction): boolean;
  actionSanitizer?(action: ReduxAction): unknown;
}
```

- **`State`** is inferred from your options (`stateSanitizer: (state: RootState) => ...`), or given, `reduxReporter<RootState>({ ... })`. `reportReduxStore()` infers it from the store.
- **The middleware's types fit Redux 4 and 5 and Toolkit 1 and 2**: its `next` is generic, because Redux 5 hands a middleware a `next` that takes anything and Redux 4 one that takes actions. Toolkit's `concat` keeps the store's `dispatch` of a thunk typed. Redux 3's types refuse it (a middleware must return the action it was given): cast it to `Middleware`.
- `ReduxStore` and `ReduxMiddlewareApi` are the parts of Redux's own types the adapter reads, so a store of any Redux since 1.0.0 fits them.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `redux/<identify>`, or `redux/<identify> selectors` |
| `action` | The action, or `actionSanitizer`'s; absent for a change no action made and for every report of `reportReduxStore()` |
| `changes`, `changed` | What the event changed, worked out by the server |
| `error` | A dispatch the chain threw for; the event changes no state |
| `changedInPlace` | The state is the same object after the action, and its content changed |
| `ended` | The report was stopped |

No event of the Redux adapter has an `origin`. How the server shows every field: [What an event says](/reference/mcp#events). The session's options (`port`, `only`, `except`, `redact`, ...): [`rocketStateMcp`](/reference/adapters#rocketstatemcp).

<p class="next">Next <a href="/libraries/redux/releases">Tested releases</a></p>
