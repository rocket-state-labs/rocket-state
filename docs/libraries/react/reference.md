---
title: rocket-state/adapters/react reference
description: Every export of rocket-state/adapters/react - useState, useReducer, useMemo, useActionState, useOptimistic, useReport, Report, reportRootErrors and their types - with signatures, what each reports, and every event field, exactly.
---

# `rocket-state/adapters/react`

```ts
import {
  Report,
  reportRootErrors,
  useActionState,
  useMemo,
  useOptimistic,
  useReducer,
  useReport,
  useState,
} from 'rocket-state/adapters/react';
import type {
  CaughtErrorInfo,
  ReducerActionArguments,
  ReportedHookOptions,
  ReportProps,
  RootErrorCallbacks,
  RootErrorHandlers,
  RootErrorInfo,
} from 'rocket-state/adapters/react';
```

React's own hooks, which also report the value they hold to [the MCP server](/reference/mcp), where a coding agent reads it, when they are given a label as one more, last argument; without it each is React's hook and reports nothing. `useReport()` reports any value a component has committed, and `reportRootErrors()` what React catches. It imports React and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/reference/adapters#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your hooks](/libraries/react/setup).

## What every hook does {#every-hook}

- **Without a label**, it is React's hook, and returns what React's returns, React's very setter included.
- **With a label**, it returns React's values and, in place of React's setter or dispatch function, a stable function of the adapter's (the same for the life of the component, as React's is, with React's own fields copied onto it), which notes what it is given and calls React's once, at once, in render too.
- **It reports as React commits**: when the component mounts, then after every commit that changed the value (`Object.is`), from effects, never from a render React may throw away. Unmounting ends the label; so does hiding it in an `<Activity>` (React 19.2 and later), and showing it connects it again, with the value shown then and no action.
- **The label is given on every render of a component or on none.** Several mounted components under one label are reported apart: the first under the label, the next as `Label#2` (then `#3`, the lowest number free), and the bare label is free again once the first unmounts.
- **It calls nothing of yours more often than React does**: a reducer, a factory, an `init`, an action function, an optimistic reducer.
- **On a server** it renders as React's hook does, reporting nothing and throwing nothing.

## `useState()` {#usestate}

```ts
import type * as React from 'react';
import type { ReportedHookOptions } from 'rocket-state/adapters/react';

declare function useState<State>(
  initialState: State | (() => State),
  options?: ReportedHookOptions,
): [State, React.Dispatch<React.SetStateAction<State>>];
declare function useState<State = undefined>(): [
  State | undefined,
  React.Dispatch<React.SetStateAction<State | undefined>>,
];
```

Reported as the state, `useState/<identify>`, with no action: React names no cause for a change. Its origin names the components that made the calls since the last commit ([Origin](#origin)).

## `useReducer()` {#usereducer}

```ts
import type { ReducerActionArguments, ReportedHookOptions } from 'rocket-state/adapters/react';

declare function useReducer<State, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialState: State,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];
declare function useReducer<State, Initial, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialArgument: Initial,
  init: (initialArgument: Initial) => State,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];
declare function useReducer<State, Arguments extends ReducerActionArguments>(
  reducer: (previousState: State, ...actionArguments: Arguments) => State,
  initialState: State,
  init: undefined,
  options?: ReportedHookOptions,
): [State, (...actionArguments: Arguments) => void];
```

Reported as the state, `useReducer/<identify>`, with the actions React applied in the render it committed:

| The render applied | `action` |
| :-- | :-- |
| One action that changed the state | The action, as it was dispatched |
| Several | `{ batched: [first, second, …] }`, in the order React applied them |
| More than a hundred | `{ batched: [the first hundred], actionsNotListed: 20 }` |
| An action that changed nothing, or changed the state in place and returned it | Left out of the list; a commit whose actions changed nothing together reports nothing |
| A dispatch made during that render | Listed with it; when the actions before it changed nothing together, they are left out |
| A transition held back, then applied with the updates after it | Every action it applied: an action is listed with every commit that applied it |
| A reducer that takes no action | None |

With an `init` function the label is the fourth argument, also after an `init` of `undefined`. The reducer is called exactly as often as React calls it; a new reducer on every render (written inline) works as React's does.

## `useMemo()` {#usememo}

```ts
import type { ReportedHookOptions } from 'rocket-state/adapters/react';

declare function useMemo<Value>(
  factory: () => Value,
  dependencies: ReadonlyArray<unknown> | undefined,
  options?: ReportedHookOptions,
): Value;
```

Reported as the value, `useMemo/<identify>`, when it is first committed and whenever a new one is, with no action and no origin. `factory` is called exactly when React calls it. `dependencies` may be `undefined`, as React 16.8 to 18 allow: the value is then made again on every render.

## `useActionState()` {#useactionstate}

```ts
import type { ReportedHookOptions } from 'rocket-state/adapters/react';

declare function useActionState<State>(
  action: (state: Awaited<State>) => State | Promise<State>,
  initialState: Awaited<State>,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: () => void, isPending: boolean];
declare function useActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean];
declare function useActionState<State>(
  action: (state: Awaited<State>) => State | Promise<State>,
  initialState: Awaited<State>,
  permalink: string | undefined,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: () => void, isPending: boolean];
declare function useActionState<State, Payload>(
  action: (state: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  permalink: string | undefined,
  options?: ReportedHookOptions,
): [state: Awaited<State>, dispatch: (payload: Payload) => void, isPending: boolean];
```

React 19's `useActionState`. Reported as `{ state, isPending }`, `useActionState/<identify>`, after every commit that changed either.

- **`action`**: a commit that is pending lists the payloads dispatched since the last commit (the request in flight); the commit that is no longer pending lists every payload dispatched since the last commit that was not pending, which React has then applied, in order: one, or `{ batched }`, a hundred at most and `actionsNotListed`.
- **A `FormData` is written as its entries**: a name sent more than once with the list of its values, a file as a tag of its `name`, `size` and `type`, a field named like a secret redacted, React's own `$ACTION_` fields left out.
- **The action function is handed to React as it is**, and called only by React, once per dispatch, in StrictMode too: a Server Function reaches React untouched, and a form a server renders posts before the JavaScript loads. Arguments bound to it reach it before the previous state, never through the dispatch function: they are not shown.
- **An async action's state is reported when React commits it**, not when its promise settles. An action that throws or rejects makes React throw to the nearest error boundary, which unmounts the component, and the payloads noted with it.
- With a `permalink`, the label is the fourth argument, also after a `permalink` of `undefined`.
- **React 19 only**: on React 16.8 to 18 the entry still loads, and calling it throws what calling React's missing hook throws, a `TypeError`.

## `useOptimistic()` {#useoptimistic}

```ts
import type { ReportedHookOptions } from 'rocket-state/adapters/react';

declare function useOptimistic<State>(
  passthrough: State,
  options?: ReportedHookOptions,
): [State, (action: State | ((pendingState: State) => State)) => void];
declare function useOptimistic<State, Action>(
  passthrough: State,
  reducer: (state: State, action: Action) => State,
  options?: ReportedHookOptions,
): [State, (action: Action) => void];
```

React 19's `useOptimistic`. Reported as `{ state, isOptimistic }`, `useOptimistic/<identify>`: `state` is what the component shows, and `isOptimistic` is `true` while that is not the value passed in (`Object.is`).

- **With a reducer**, the action lists what the setter was given since the last commit of the component: one action, or `{ batched }`. Every commit forgets them, also one that changed nothing; an update after which React leaves the state as it was, and commits nothing of the component, is listed with its next commit. **Without one**, no action is listed: the change shows the state.
- **`settled`**: when the Action the update was made in finishes (or throws), React drops the optimistic state. The commit that shows the value passed in again, with no setter call, has the origin `settled`, and its `state` says whether the screen converged or rolled back.
- **A value passed in that changes while an update is still pending** (set after an `await` outside a transition) is reported with the update on top of it, as React shows it, with no action.
- **The reducer is handed to React as it is**: React calls it again for every update still pending at every render, and the adapter never calls it.
- **React 19 only**, as `useActionState`.

## `useReport()` and `<Report>` {#usereport}

```ts
import type { ReportedHookOptions } from 'rocket-state/adapters/react';

declare function useReport<Value>(value: Value, options: ReportedHookOptions): Value;
declare function Report(props: ReportProps): null;

interface ReportProps extends ReportedHookOptions {
  value: unknown;
}
```

Reports any value a component has committed, `useReport/<identify>`, and returns it. After every commit whose value is another one than the last (`Object.is`), with no action and no origin. A value made anew in every render is reported after every commit; the server stores it when its content changed, and counts the others as `unchangedRepeats`. The label is required. `<Report value={...} identify="..." />` does the same in a class component, and renders nothing. It holds no state, never makes the component render, and calls nothing of the app's. React 16.8 or later.

## `reportRootErrors()` {#reportrooterrors}

```ts
import type { RootErrorCallbacks, RootErrorHandlers } from 'rocket-state/adapters/react';

declare function reportRootErrors(handlers?: RootErrorHandlers): RootErrorCallbacks;
```

The three error callbacks of a root, for `createRoot` and `hydrateRoot`. Each reports an event of its own, of the source `error`, while a session is on, then calls the handler of the same name you gave, or does what React does by default for that kind (as React 19.0 to 19.3 do).

| Callback | Event | Called by |
| :-- | :-- | :-- |
| `onCaughtError` | `error/react caught` | React 19 and later, for an error a boundary caught |
| `onUncaughtError` | `error/react uncaught` | React 19 and later, for an error no boundary caught |
| `onRecoverableError` | `error/react recoverable` | React 18 and later, for an error React recovered from: a hydration mismatch |

Each event has `error` (`"TypeError: user is undefined"`) and the action `{ message, name, components }`: the names of the first five components of React's component stack, the one that threw first, React's own elements left out. Never the stack, nor the error. React 18.0 and 18.1 hand over no component stack: `components` is empty there. React 16.8 and 17 call none of them. It never throws, and keeps nothing. [Errors React catches](/libraries/react/errors).

## Types {#types}

```ts
import type { Component } from 'react';

/** The last, optional argument of every hook; required by `useReport`. */
interface ReportedHookOptions {
  identify: string;
}

/** What `dispatch` takes: one action, or none for a reducer that takes no action. */
type ReducerActionArguments = [] | [action: unknown];

/** What React hands an error callback of a root. */
interface RootErrorInfo {
  componentStack?: string | null | undefined;
}

/** What React hands `onCaughtError`: also the class component that caught the error. */
interface CaughtErrorInfo extends RootErrorInfo {
  errorBoundary?: Component<unknown> | null | undefined;
}

/** The handlers of your own that `reportRootErrors()` calls after it reports. */
interface RootErrorHandlers {
  onCaughtError?: ((error: unknown, errorInfo: CaughtErrorInfo) => void) | undefined;
  onUncaughtError?: ((error: unknown, errorInfo: RootErrorInfo) => void) | undefined;
  onRecoverableError?: ((error: unknown, errorInfo: RootErrorInfo) => void) | undefined;
}

/** What it returns: the three callbacks, for a root's options. */
interface RootErrorCallbacks {
  onCaughtError: (error: unknown, errorInfo: CaughtErrorInfo) => void;
  onUncaughtError: (error: unknown, errorInfo: RootErrorInfo) => void;
  onRecoverableError: (error: unknown, errorInfo: RootErrorInfo) => void;
}
```

- **The hooks' types are React's own**, in every form, with and without a label; the label is never taken in place of `init`, a `permalink`, a reducer or the list of dependencies.
- **They read the same with React 16.8 to 19's types**: `ReducerActionArguments` is declared here because React 19's types call it `AnyActionArg` and earlier ones have no such name, and the React 19 hooks are typed here, so a project on React 18's types still compiles.
- **A handler typed as React types it** is taken by `RootErrorHandlers`, whichever way a React release writes `componentStack`.

## Origin {#origin}

The origin of a change of `useState`, `useReducer`, `useActionState` and `useOptimistic` is the component that created the element whose handler made the call, as React's owner stack names it (`captureOwnerStack()`), read at the call: in development, on React 19.1 and later, while a session is on. When calls from several components land in one commit, each is named once, in the order of their first call (`AddButton, Sidebar`). There is none after an `await`, in a timer, in a form's `action`, during a render, or in an effect. `useOptimistic` names `settled` for the commit React makes as it drops the optimistic state. `useMemo` and `useReport` have none.

## What the agent reads {#events}

| Hook | Event | Value | `action` | `origin` |
| :-- | :-- | :-- | :-- | :-- |
| `useState` | `useState/<identify>` | The state | none | The calling component |
| `useReducer` | `useReducer/<identify>` | The state | The actions applied | The calling component |
| `useMemo` | `useMemo/<identify>` | The value | none | none |
| `useReport`, `<Report>` | `useReport/<identify>` | The value | none | none |
| `useActionState` | `useActionState/<identify>` | `{ state, isPending }` | The payloads | The calling component; none for a form's `action` |
| `useOptimistic` | `useOptimistic/<identify>` | `{ state, isOptimistic }` | What the setter was given, with a reducer | The calling component, or `settled` |
| `reportRootErrors()` | `error/react caught`, `uncaught`, `recoverable` | none: it changes no state | `{ message, name, components }` | none |

An event's `changes` and `changed` are worked out by the server; `ended` marks a label whose component unmounted. How the server shows every field: [What an event says](/reference/mcp#events). The session's options (`port`, `only`, `except`, `redact`, ...): [`rocketStateMcp`](/reference/adapters#rocketstatemcp).

<p class="next">Next <a href="/libraries/react/releases">Tested releases</a></p>
