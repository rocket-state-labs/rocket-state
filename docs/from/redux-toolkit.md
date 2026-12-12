---
title: Coming from Redux Toolkit
description: The same slice written in Redux Toolkit and in Rocket State, what maps to what, and how to move one slice at a time.
---

# Coming from Redux Toolkit

<FromGlance name="Redux Toolkit" logo="reduxToolkit">
<template #gain>

Your reducers and actions, with no store around them: a component hears of the field it read, where every `useSelector()` runs after every dispatch. And where a slice wants no actions, a change is a plain call.

</template>
<template #trade>

One store in which every change is an action. Each reducer pod dispatches on its own, and a recipe keeps one log of everything.

</template>
<template #move>

One slice at a time, under the `<Provider>` you have. A slice's reducer runs unchanged in a `reducerPod()`, with the action creators you already wrote.

</template>
</FromGlance>

The samples use Redux Toolkit 2 with React Redux 9 and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Redux Toolkit" right="Rocket State">
<template #left>

```ts
import {
  configureStore,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

const appSlice = createSlice({
  name: 'app',
  initialState: {
    user: { name: 'Ada' },
    todos: [] as Todo[],
  },
  reducers: {
    renamed(state, action: PayloadAction<string>) {
      state.user.name = action.payload;
    },
    todoAdded(state, action: PayloadAction<Todo>) {
      state.todos.push(action.payload);
    },
  },
});

export const { renamed, todoAdded } =
  appSlice.actions;
export const store = configureStore({
  reducer: { app: appSlice.reducer },
});
export type RootState = ReturnType<
  typeof store.getState
>;

store.dispatch(renamed('Grace'));
```

</template>
<template #right>

```ts
import { reducerPod } from 'rocket-state/reducer';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

type AppState = {
  user: { name: string };
  todos: Todo[];
};

type AppAction =
  | { type: 'renamed'; name: string }
  | { type: 'todoAdded'; todo: Todo };

function appReducer(
  state: AppState,
  action: AppAction,
): AppState {
  switch (action.type) {
    case 'renamed':
      return {
        ...state,
        user: { ...state.user, name: action.name },
      };
    case 'todoAdded':
      return {
        ...state,
        todos: [...state.todos, action.todo],
      };
  }
}

export const app$ = reducerPod(
  appReducer,
  { user: { name: 'Ada' }, todos: [] },
  { identify: 'App' },
);

app$.dispatch((type) => ({
  type: type.renamed,
  name: 'Grace',
}));
```

</template>
</CodeCompare>

A reducer pod is a pod (a reactive value) that changes only through `dispatch()`. Its reducer is a plain Redux reducer: it returns the next state, where a `createSlice()` case changes a draft that Immer turns into one. `type.` completes every action of `AppAction`: no action-type constants and no action creators to write, and the action you return is checked field by field. Every key of the state is its own read-only child pod, so `app$.user.name` can be read and subscribed to on its own, and there is no `.set()` on any of them.

Each dispatch is diffed against the state leaf by leaf, so a reducer that rebuilds objects still wakes only the readers of what differs: after `renamed`, a reader of `app$.todos` is not told, and nothing runs for it.

The slice you have runs the same way, unchanged: `reducerPod(appSlice.reducer, appSlice.getInitialState())`, dispatched with the action creators you wrote. See [Where to start](#start).

### Read it in a component

<CodeCompare left="Redux Toolkit" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import {
  useDispatch,
  useSelector,
} from 'react-redux';
import { renamed, type RootState } from './store';

// Rendered inside <Provider store={store}>
export function UserName() {
  // Runs after every dispatch;
  // re-renders when the result differs
  const name = useSelector(
    (state: RootState) => state.app.user.name,
  );
  return <span>{name}</span>;
}

export function RenameButton() {
  const dispatch = useDispatch();
  return (
    <button onClick={() => dispatch(renamed('Grace'))}>
      Rename
    </button>
  );
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { usePodValue } from 'rocket-state/react';
import { app$ } from './state';

// No provider
export function UserName() {
  // Subscribes to user.name and nothing else
  const name = usePodValue(app$.user.name);
  return <span>{name}</span>;
}

export function RenameButton() {
  // No hook: dispatch is a method of the pod
  return (
    <button
      onClick={() =>
        app$.dispatch((type) => ({
          type: type.renamed,
          name: 'Grace',
        }))
      }
    >
      Rename
    </button>
  );
}
```

</template>
</CodeCompare>

`dispatch` is reached through the pod, from a component, an event handler or a test alike, and it may be passed around detached.

### Derive state

<CodeCompare left="Redux Toolkit" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { createSelector } from '@reduxjs/toolkit';
import { useSelector } from 'react-redux';
import type { RootState } from './store';

const selectRemaining = createSelector(
  [(state: RootState) => state.app.todos],
  (todos) =>
    todos.filter((todo) => !todo.done).length,
);

export function Remaining() {
  const remaining = useSelector(selectRemaining);
  return <span>{remaining} left</span>;
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';
import { app$ } from './state';

const remaining$ = pod(
  () =>
    app$.todos.get().filter((todo) => !todo.done)
      .length,
);

export function Remaining() {
  const remaining = usePodValue(remaining$);
  return <span>{remaining} left</span>;
}
```

</template>
</CodeCompare>

`pod(() => ...)` creates a computed pod, and it reads a reducer pod like any other. It does the work of `createSelector` without listing input selectors: it records the pods it reads and recalculates only when one of them changed and something reads it.

### Load data

<CodeCompare left="Redux Toolkit" right="Rocket State" stack>
<template #left>

```ts
import {
  createAsyncThunk,
  createSlice,
} from '@reduxjs/toolkit';
import { store, type Todo } from './store';

export const fetchTodos = createAsyncThunk(
  'todos/fetch',
  async (userId: string, { signal }) => {
    const response = await fetch(
      `/api/users/${userId}/todos`,
      { signal },
    );
    return (await response.json()) as Todo[];
  },
);

export const todosSlice = createSlice({
  name: 'todos',
  initialState: {
    items: [] as Todo[],
    isLoading: false,
    error: undefined as string | undefined,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTodos.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(
        fetchTodos.fulfilled,
        (state, action) => {
          state.items = action.payload;
          state.isLoading = false;
          state.error = undefined;
        },
      )
      .addCase(
        fetchTodos.rejected,
        (state, action) => {
          state.isLoading = false;
          state.error = action.error.message;
        },
      );
  },
});

// with todosSlice.reducer added to the store
const request = store.dispatch(fetchTodos('ada'));
request.abort();
```

</template>
<template #right>

```ts
import { reducerPod } from 'rocket-state/reducer';
import type { Todo } from './state';

type TodosState = {
  items: Todo[];
  isLoading: boolean;
  error: string | undefined;
};

type TodosAction =
  | { type: 'pending' }
  | { type: 'fulfilled'; items: Todo[] }
  | { type: 'rejected'; error: string };

export const todos$ = reducerPod(
  (state: TodosState, action: TodosAction): TodosState => {
    switch (action.type) {
      case 'pending':
        return { ...state, isLoading: true };
      case 'fulfilled':
        return { items: action.items, isLoading: false, error: undefined };
      case 'rejected':
        return { ...state, isLoading: false, error: action.error };
    }
  },
  { items: [], isLoading: false, error: undefined },
  { identify: 'Todos' },
);

let latest: AbortController | undefined;

export async function fetchTodos(userId: string) {
  latest?.abort();
  const request = new AbortController();
  latest = request;
  todos$.dispatch((type) => ({ type: type.pending }));
  try {
    const response = await fetch(`/api/users/${userId}/todos`, {
      signal: request.signal,
    });
    const items = (await response.json()) as Todo[];
    if (request !== latest) return; // replaced meanwhile
    todos$.dispatch((type) => ({ type: type.fulfilled, items }));
  } catch (error) {
    if (request !== latest) return;
    todos$.dispatch((type) => ({
      type: type.rejected,
      error: String(error),
    }));
  }
}

fetchTodos('ada');
latest?.abort();
```

</template>
</CodeCompare>

The reducer keeps the three cases of `extraReducers`, and the function that loads dispatches them as the work starts and ends ([actions that wait](/learn/actions/reducers#async-actions)). The `request !== latest` check covers what the thunk leaves to you: two overlapping `fetchTodos` thunks both dispatch `fulfilled`, so the response that arrives last wins unless you check `requestId` or use `condition`. Here a replaced request writes nothing, and a cancelled one dispatches `rejected`, as the thunk's does.

### Less ceremony, where a slice wants it {#less-ceremony}

Actions earn their keep where a change must be named and logged. Where they do not, the same state can drop the reducer: a plain pod is written by calls, and every key is still its own child pod.

```ts
import { pod } from 'rocket-state';
import type { Todo } from './state';

export const app$ = pod({
  user: { name: 'Ada' },
  todos: [] as Todo[],
});

export function rename(name: string) {
  app$.user.name.set(name);
}

export function addTodo(todo: Todo) {
  app$.todos.push(todo);
}

rename('Grace');
```

Like Immer, a write produces new objects along the changed path and shares the rest, so the old value is never mutated. The components above read it as they are; only the code that dispatched calls `rename()` instead.

A request whose answer is simply shown needs no actions either. An async pod keeps the loading flag, the data and the error, and does the `latest` bookkeeping itself:

```ts
import { asyncPod, onCancel } from 'rocket-state/async';
import type { Todo } from './state';

export const todos$ = asyncPod((userId: string) => {
  const controller = new AbortController();
  onCancel(() => controller.abort());
  return fetch(`/api/users/${userId}/todos`, { signal: controller.signal }).then(
    (response) => response.json() as Promise<Todo[]>,
  );
});

// todos$.data, .error, .isLoading and .isReady are pods
todos$.fetch('ada');
todos$.cancel();
```

A newer `.fetch()` replaces the request in flight: the old response is discarded, and its `onCancel` function runs with `reason.replaced` set.

## What changes {#what-changes}

| Redux Toolkit | Rocket State |
| :-- | :-- |
| One store from `configureStore()` | Pods in ordinary modules, as many as you like |
| `<Provider store={store}>` | Nothing: components import the pods they read |
| A slice | `reducerPod(reducer, initialState)`, with the slice's own reducer or one you write. Each key of its state is a read-only child pod |
| An action creator | `type.` in `.dispatch((type) => ({ type: type.renamed, name }))`: the action types come with the callback, with nothing to import. The creators you have work too: `.dispatch(() => renamed(name))` |
| `dispatch(action)`, `useDispatch()` | `app$.dispatch(...)`, a plain function, with no hook to reach it |
| `useSelector(selector)` | `usePodValue(app$.user.name)` for a field, `usePodValue(() => ...)` for a computed result |
| `createSelector()` | A computed pod, `pod(() => ...)` |
| `createAsyncThunk()` plus `extraReducers` | The same reducer cases, dispatched by an async function as the work starts and ends; or `asyncPod()`, which needs no actions |
| A slice that needs no actions | A [plain pod](#less-ceremony), and functions that call `.set()`, `.push()` or `.remove()` |
| `createListenerMiddleware()` | `satellite()` (a function that re-runs when the pods it read change) or `.onChange()` |
| `store.getState()` | `.peek()` on any pod |
| Redux DevTools, built into `configureStore()` | An `identify` label plus `rocketStateReduxDevTools.enable()` |
| An action no reducer handles, dispatched to describe an event in the DevTools log | `broadcast('checkout started', payload)` from `rocket-state/devtools` |
| Custom middleware | The `middleware` option of `reducerPod()`, which observes each action after it is applied. Its shape is `(action, previousState, nextState) => void`: a Redux middleware passed there is refused with an error that says so |

## What you gain {#what-you-gain}

- **Your reducers, read one field at a time.** [`reducerPod()`](/learn/actions/reducers#reducerpod) runs the reducer you have and compares its result with the state leaf by leaf, so a reducer that returns all-new objects still wakes only the readers of what differs. See [Structural leaf diffing](/learn/actions/reducers#dispatch).
- **No selector work per dispatch.** React Redux runs every mounted `useSelector()` after each dispatch to see whether its result changed. A component that calls `usePodValue(app$.user.name)` is told when `user.name` changes, and nothing runs for it otherwise.
- **Actions with nothing to import.** `type.` in `dispatch((type) => ...)` completes every action of the pod, and the action you return is checked field by field: no action-type constants and no action creators to write, while the creators you have keep working.
- **No store and no provider.** Each reducer pod lives in a module of its own and, given an `identify` label, reports to Redux DevTools under it. Components import the one they read.
- **Derived values without input selectors.** A computed pod tracks what it reads, recalculates only when read after a change, and works a value derived from two others out once. See [Derive state](/learn/state/derive#computed).
- **Less ceremony where you want it.** State that needs no actions is a [plain pod](#less-ceremony), and a change is a call: `app$.user.name.set('Grace')`.

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **One log of every change.** In Redux every change is a serializable action in one store, which is what makes an audit trail and replay possible. Here every *labelled* change is reported, with the origin you give it and what it woke; for one list of all of them there is a recipe: [one log of every change](/recipes/structure#change-log).
- **Middleware that intercepts.** Redux middleware can transform, delay or stop an action, and sagas, observables and offline queues are built on it. A `reducerPod()`'s middleware sees each action after it is applied, in order, which is what logging needs. Recipe: [middleware that intercepts](/recipes/structure#intercepting-middleware).
- **RTK Query.** It is a data layer with a cache, deduplication, tag invalidation and polling. An async pod is deliberately [one request](/learn/async/fetch-data#one-request), and RTK Query itself keeps working beside pods. Recipes: [a cache of requests by key](/recipes/data#keyed-async-cache), [polling and retry](/recipes/data#polling-and-retry).
- **Entity helpers and a style guide.** `createEntityAdapter()`, the serializability checks and the Redux style guide give a large team one agreed way to write state. Rocket State asks a team to agree on fewer concepts: a pod, how it is written (a reducer or plain calls), and what reacts to it.
- **Time travel that rewrites the app.** Rocket State's tools [read your state and never write it](/why/trade-offs#read-only-tools), so a tool cannot leave the app in a state no code produced. Recipe: [undo, redo and time travel](/recipes/state#time-travel).
- **Years in production.** Redux has them, and Rocket State is new. What stands in for age is [checked on every change](/from/#instead-of-age), and the two run in one app, so trying it costs one screen.

**When Redux Toolkit is still the better choice:** you rely on an action log for auditing or replay, on middleware that intercepts actions, or on RTK Query's cache, and you want one convention shared across a large team.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to Redux Toolkit:

### Where to start {#start}

Pick a small slice that few others depend on, and hand its reducer to `reducerPod()` exactly as it is. `createSlice()` stays, and so do the action creators:

```ts
import { reducerPod } from 'rocket-state/reducer';
import { appSlice, renamed, todoAdded } from './appSlice'; // the slice you have

export const app$ = reducerPod(appSlice.reducer, appSlice.getInitialState(), { identify: 'App' });

app$.dispatch(() => renamed('Grace')); // your action creators
app$.dispatch(() => todoAdded({ id: 1, title: 'Move one slice', done: false }));
```

Its components move from `useSelector()` to `usePodValue()` on the fields they show, and from `useDispatch()` to `app$.dispatch`. Keep the Redux `<Provider>` while other slices are still in the store. Later, the reducer can be written without `createSlice()`, as [above](#side-by-side), or the slice can drop its actions and become a [plain pod](#less-ceremony).

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from './store';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export function Greeting() {
  const name = useSelector((state: RootState) => state.app.user.name); // still Redux
  const name$ = useSyncedPod(name); // a read-only pod, current in this render
  return <Banner name$={name$} />;
}

const Banner = React.memo(function Banner({ name$ }: { name$: ReadonlyPod<string> }) {
  // Renders once: name$ is the same pod on every render of Greeting.
  // Only the <Satellite> updates when the name changes.
  return (
    <h1>
      Hello, <Satellite>{name$}</Satellite>
    </h1>
  );
});
```

### Bridge back {#bridge-back}

A satellite dispatches when a pod changes. For a `user$` pod and a `renamed` action:

```ts
import { satellite } from 'rocket-state';
import { renamed, store } from './store'; // still Redux
import { user$ } from './state';

satellite(() => {
  store.dispatch(renamed(user$.name.get()));
});
```

### The rest, and the end {#rest}

| In Redux Toolkit | Becomes |
| :-- | :-- |
| `createSelector()` selectors | Computed pods, once their inputs are pods |
| Thunks and `createAsyncThunk()` | A function that dispatches [as the work starts and ends](/learn/actions/reducers#async-actions), or `asyncPod()` |
| Listener middleware | `satellite()` or `.onChange()` |

When no component calls `useSelector()` or `useDispatch()`, remove `<Provider>`, the store and the packages.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
