---
title: rocket-state/reducer
description: Reference for reducerPod - a Redux-style pod that changes only through dispatch, with structural leaf diffing and middleware.
---

# `rocket-state/reducer`

```ts
import { reducerPod } from 'rocket-state/reducer';
import type { Reducer, ReducerMiddleware, ReducerPodOptions, ReducerPod } from 'rocket-state/reducer';
```

Works without React. For a reducer pod owned by one component, see
[`useReducerPod()`](/reference/react#usereducerpod).

## `reducerPod()` {#reducerpod}

```ts
// First: a state with a field called `dispatch` (see `WhenFieldNamed`, which is `unknown` for
// such a state and `OnlyForFieldNamed` for every other). That field has no child pod, and
// `dispatch` is the method, as when the code runs
function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State & WhenFieldNamed<State, 'dispatch'>,
  options?: ReducerPodOptions<State, Action>,
): StrictReducerPod<State, Action>;
function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: State,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;
// When the first does not fit: a reducer that has a type decides what the state is,
// and an inline `{ theme: 'light' }` is read as that state
function reducerPod<State, Action>(
  reducer: Reducer<State, Action>,
  initialState: NotInferred<State>,
  options?: ReducerPodOptions<State, Action>,
): ReducerPod<State, Action>;

type Reducer<State, Action> = (state: State, action: Action) => State;

type ReducerMiddleware<State, Action> = (
  action: Action,
  previousState: State,
  nextState: State,
) => void;

// `Created` is the action the function returns: one member of `Action`, exactly
type ReducerPod<State, Action> = ReadonlyPod<State> & DispatchMethod<Action>;

type StrictReducerPod<State, Action> = ReadonlyPodMethods<State> &
  ReadonlyPodChildren<State, 'dispatch'> &
  DispatchMethod<Action>;

interface DispatchMethod<Action> {
  dispatch<Created extends Action>(
    createAction: ActionCreator<Action, Created> & ExactAction<Action, Created>,
    origin?: Origin,
  ): void;
}

type ActionCreator<Action, Created extends Action = Action> = (
  type: ActionTypes<Action>,
) => Created;

// Every action type under its own name: type.SET is 'SET'
type ActionTypes<Action> = {
  readonly [Name in ActionTypeName<Action>]: Name;
};
```

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | none | Reports each dispatch as `reducerPod/<identify>`, with the action as payload |
| `devtools` | `boolean` | `true` | `false` silences a labelled reducer pod. An opt-out only: without `identify` nothing is reported |
| `middleware` | `ReadonlyArray<ReducerMiddleware<State, Action>>` | `[]` | Called in order with `(action, previousState, nextState)` after the next state is applied |

### What you get {#what-you-get}

- A read-only pod of the state (`.get()`, `.peek()`, `.onChange()`, `.snapshot()`, child pods) plus
  `dispatch()`. There is no `.set()` and no `.readonly()`.
- `dispatch` is a plain function and may be passed around detached.
- `restorePods()` resets a changed reducer pod to `initialState` without dispatching and without
  running middleware. It can be listed in `only` and `except`.

### `dispatch()` {#dispatch}

- It takes a function that returns the action. The function receives `type`, on which every action
  type of the union is a property holding its own name: `type.SET` is `'SET'`.
- The returned action is checked against the union. A missing field, a field of the wrong type and
  a field the action does not declare are each a compile error.
- A type that is not a valid property name is read with brackets: `type['todos/add']`.
- An [`origin()`](/reference/core#origin) as the second argument names where the dispatch was made.
- Given anything but a function, it throws `Rocket State: dispatch() takes a function:
  dispatch((type) => ({ type: type.NAME }))`, and dispatches nothing.
- Called while this pod's reducer runs, it throws `Rocket State: a reducer may not dispatch`.

### What one dispatch does {#one-dispatch}

<LeafDiffDiagram />

- Each dispatch is one launch, under its `origin()`: the function that builds the action runs, then
  the reducer, its result is diffed against the current state, the changed leaves are written, then
  every middleware runs. A reader of several changed leaves, or of a pod the function wrote and the
  state, reacts once.
- The diff compares with `Object.is`, key by key and index by index. A plain object or array the
  reducer made that is equal in every part to what the state holds there is replaced by the
  state's object, so an unchanged branch keeps its reference and its readers are not woken. Any
  other one is stored as a copy, and so is a `Map` or `Set` the reducer made: the state never
  holds an object the reducer made. A `Date`, class
  instance or function is stored as returned. An instance of a class that extends `Map` or `Set`
  is a class instance (its private fields cannot be copied), and so is a `Map` or `Set` with fields
  of its own: it is stored as returned, and so is every record it holds, wherever else the reducer
  put it. Those records are the reducer's objects, so their readers are told. No getter of what is
  kept as it is gets called; a getter on a plain object or array the reducer made is read when the
  dispatch stores it, and the copy holds its value.
- One object of the result is one object of the state: a record the reducer puts in two places
  is shared in the state, and an object of the state it puts somewhere else is stored as it is.
  Two objects of the result are never one object of the state: of two records equal to what the
  state held, the second is another object, and so is a record equal to an object the result still
  holds elsewhere (inside a part it returned as it is). That holds inside a `Map` and a `Set` the reducer
  returns too: a record used as a key there is the record the state holds in its place.
- A function returned in the state is stored as a value, never called as an updater.

### Middleware {#middleware}

- Every middleware sees each committed change, in order: `(action, previousState, nextState)`,
  after the state is written. It cannot change or stop the action.
- `previousState` is the pod's own value: do not change it. `nextState` is what the reducer
  returned, with every part the store kept as it was replaced by the store's object: a kept part is
  the same object in `previousState` and `nextState`, and a part the reducer made is the reducer's
  object, not the state's, so changing it changes neither the state nor what DevTools shows. A
  result that keeps nothing of the state is handed on as the reducer returned it. (An object that
  leads back to itself is handed on as the state's copy of it.)
- A middleware that throws does not keep the others from being called; the first error is then
  thrown from `dispatch()`.
- One that returns a function (a Redux middleware) throws
  `Rocket State: middleware is called with (action, previousState, nextState)`.

Learn: [`reducerPod()`](/learn/actions/reducers#reducerpod), [`.dispatch()`](/learn/actions/reducers#dispatch),
[`middleware`](/learn/actions/reducers#middleware).

<p class="next">Next <a href="/reference/collections">rocket-state/collections</a></p>
