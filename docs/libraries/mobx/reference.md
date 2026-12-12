---
title: rocket-state/adapters/mobx reference
description: Every export of rocket-state/adapters/mobx - reportMobxObservable() and ReportMobxObservableOptions - with its signature, every option, and what it reads, watches and reports, exactly.
---

# `rocket-state/adapters/mobx`

```ts
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import type { ReportMobxObservableOptions } from 'rocket-state/adapters/mobx';
```

Reports a MobX store to [the MCP server](/agent/), where a coding agent reads it. It imports a few functions of MobX (6.0.0 and later, an optional peer dependency of the package) and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/agent/session#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your store](/libraries/mobx/setup).

## `reportMobxObservable()` {#reportmobxobservable}

```ts
import type { ReportMobxObservableOptions } from 'rocket-state/adapters/mobx';

declare function reportMobxObservable(
  observable: object,
  options: ReportMobxObservableOptions,
): () => void;
```

Reports what a store holds, and every change of it, as the event `mobx/<identify>`. Returns the function that ends the report: while a session is on, the server is told the label ended. Calling it again does nothing.

**What it takes**

| Given | Read as |
| :-- | :-- |
| An observable object, or a class instance made observable (`makeObservable`, `makeAutoObservable`, decorators) | `toJS(store)`: its observable data, nested observables included; computed values only with `computeds`. With `omit`, member by member (below) |
| An observable array, `Map`, `Set` or box | `toJS(store)`. `computeds` and `omit` are ignored |
| An object that is not observable (a root store, `{ cart, user }`) | Member by member: each own enumerable member with `toJS`, the plain arrays and objects inside copied through, functions left out, a reference back to the store from inside a member that is not observable written `Circular`. In development, if it holds no observable at all, one warning on the console |

**Options:** `identify` (the label, required), [`computeds`](#types) and [`omit`](#types). [Each, with what the agent reads before and after](/libraries/mobx/options).

**What it reports**

| What happened | Reported |
| :-- | :-- |
| The store is connected, or a session starts | What it holds, as one event that changes the whole label |
| The writes of an action, `runInAction` or a step of a `flow` | One event when the outermost action ends, with that action (below) |
| The writes of a `transaction`, or a write outside any action | One event, with no action |
| What a reaction of the app wrote as the action ended | In the action's event, or in one right after it with the same action, each naming the reaction in `via` |
| An action that changed nothing, or changed only a field that is not observable | Nothing |
| An action that threw | What it wrote before it threw, with the action. The error reaches the caller untouched |
| A `reaction`, `autorun` or `when` that threw (MobX catches it and only prints it) | An event of its own, `error/mobx reaction`, with `{ reaction: <its name> }` and the error, `"<name>: <message>"`. Not for a reaction with `onError` |
| The function it returned is called | While a session is on, the label ends: one event with `ended: true` |

**When it reads.** It starts to watch the store when a session asks what the store holds: as the store is connected, if one is on, or as the next one starts. While a session is on it reads the whole store (all but what `omit` names) inside a `Reaction` of its own after every change, and listens to MobX's `spy` (one listener for every store watched) and `onReactionError`. At the first change of the store after the session ended it stops both: it reads nothing, and once no store is watched, listens to nothing, until a session asks again.

- **It never writes to the store, and never throws into it.** A read that throws costs that one report.
- **Reading observes.** MobX calls the `onBecomeObserved` handlers of what it reads; they stop (`onBecomeUnobserved`) as the watching ends. A member named in `omit` is not read.
- **Two stores under one label**: the label shows the one connected or changed last. A store watched for a session goes on being watched while that session is on after another takes its label, so that its next change takes the label back; a session that starts later is told of the label's holder alone. In development, while a session is on, a warning names the label, once per label, for the first three labels of a program.
- **The action names come from MobX's `spy`**, a no-op in a production build of MobX. An action already running when the watching began is not seen.

## Types {#types}

```ts
/** How `reportMobxObservable()` reports a store. */
interface ReportMobxObservableOptions {
  /** The label: the name the MCP server shows the store under. */
  identify: string;
  /** Computed values reported beside the data: `true` for all of them, or their names. */
  computeds?: true | readonly string[] | undefined;
  /** Members of the store left out, by their exact names: never read. */
  omit?: readonly string[] | undefined;
}
```

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The label: the store's name in the session, in its events' type and in every path |
| `computeds` | `true \| readonly string[]` | none | Reports computed values beside the data (`Cart.total`): `true` for every computed value of the store, own or inherited, however declared, or a list of names; a listed name that is not a computed value is not read. For an observable object or class instance; ignored for anything else. The computed values of the objects the store holds are not reported. Each is read on its own: one that throws is shown as its error, `{ "__type": "Error", "value": "Error: ..." }`. What one returns is copied as plain data, observables inside a plain array or object included, functions in a plain object left out. While a session is on, MobX keeps each one observed and computes it again after every change of what it reads |
| `omit` | `readonly string[]` | none | The store's own members left out, by their exact names: not read, so nothing of them is sent, a change of them alone is not reported, and they are not observed. Not a field of an object the store holds; the same object reached through another member is not left out, nor what `toJS` reaches inside a member through a reference back to an observable store. For an observable object, a class instance and an object that is not observable; ignored for an array, `Map`, `Set` or box. With it, the store is copied member by member: methods and other function members are left out, and `@observable accessor` fields are copied |

`undefined` for an option is the same as leaving it out, under `exactOptionalPropertyTypes` too. `reportMobxObservable()` takes any object: it is typed `object`, so a store of any MobX 6 or 7 fits.

## What the agent reads {#events}

The `action` of a change, when MobX's spy named one:

| Field | What it holds |
| :-- | :-- |
| `type` | The outermost action's MobX name: `addItem`, `ObservableObject@2.setCode`, `<unnamed action>`. For a step of a `flow`, the flow's name |
| `args` | Its arguments, where every one is plain data (an observable one is copied with `toJS`); absent when it had none, or one that is not (a class instance, an event, a node of the page). For a step of a `flow`, the arguments of the call, kept for the latest hundred calls |
| `flow` | For a step of a `flow`: `{ run, step }`. `run` is MobX's run id, the same for every step of one call; `step` is `0` up to the first `yield`, `1` to the next, and so on, or `"cancel"` |
| `via` | The reactions of the app (`reaction`, `autorun`, `when`) that wrote observable state as the action ended, in the order they first wrote, by name: the `name` option, else the function given to `autorun`, else MobX's `Reaction@12` |

| Field of an event | When |
| :-- | :-- |
| `type` | `mobx/<identify>`, or `error/mobx reaction` |
| `action` | Above; absent for a change no action made. For `error/mobx reaction`, `{ reaction: <its name> }` |
| `changes`, `changed` | What the event changed, worked out by the server |
| `error` | `error/mobx reaction` only: what the reaction threw, `"<name>: <message>"` |
| `ended` | The report was ended |

No event of the MobX adapter has an `origin` or `changedInPlace`. How the server shows every field: [What the agent reads back](/agent/events). The session's options (`port`, `only`, `except`, `redact`, ...): [Turn a session on](/agent/session#mcp-option).

<p class="next">Next <a href="/libraries/mobx/releases">Tested releases</a></p>
