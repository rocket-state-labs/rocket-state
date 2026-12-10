---
title: Coming from Context and useState
description: The same state written with React Context, useState and useReducer, and with Rocket State, and how to move one provider at a time.
---

# Coming from Context and `useState`

<FromGlance name="Context and useState">
<template #gain>

Only what reads a value renders for it. No provider that re-renders every consumer, and no `React.memo` and `useCallback` to hold the rest of the tree still.

</template>
<template #trade>

A dependency, where Context has none: the core is held under a size limit, and you ship only the entry points you import.

</template>
<template #move>

One provider at a time, starting with the one whose changes re-render the most. A provider built on `useReducer` keeps its reducer, and everything else in the app stays as it is.

</template>
</FromGlance>

The samples use one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Context" right="Rocket State">
<template #left>

```tsx
import React, {
  createContext,
  useContext,
  useMemo,
  useState,
} from 'react';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

type AppValue = {
  user: { name: string };
  todos: Todo[];
  rename: (name: string) => void;
  addTodo: (todo: Todo) => void;
};

const AppContext = createContext<AppValue | null>(
  null,
);

export function AppProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState({ name: 'Ada' });
  const [todos, setTodos] = useState<Todo[]>([]);
  const value = useMemo(
    () => ({
      user,
      todos,
      rename: (name: string) =>
        setUser((previous) => ({
          ...previous,
          name,
        })),
      addTodo: (todo: Todo) =>
        setTodos((previous) => [...previous, todo]),
    }),
    [user, todos],
  );
  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const value = useContext(AppContext);
  if (value === null)
    throw new Error('useApp() needs <AppProvider>');
  return value;
}
```

</template>
<template #right>

```ts
import { pod } from 'rocket-state';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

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
```

</template>
</CodeCompare>

A pod lives in a module, so there is no provider and no hook to reach it: any component or function imports `app$`. Every key of a pod is its own child pod, and a write copies only the objects on the path to the changed key, the same way you would with `useState` updaters. For state that belongs to one component instance, `usePod()` takes the place of `useState`.

### When the provider holds `useReducer` {#use-reducer}

A provider built on `useReducer` keeps its reducer. Both sides below use this one, as it is:

```ts
import type { Todo } from './app-context';

export type TodosAction = { type: 'added'; todo: Todo } | { type: 'toggled'; id: number };

export function todosReducer(todos: Todo[], action: TodosAction): Todo[] {
  switch (action.type) {
    case 'added':
      return [...todos, action.todo];
    case 'toggled':
      return todos.map((todo) => (todo.id === action.id ? { ...todo, done: !todo.done } : todo));
  }
}
```

<CodeCompare left="Context and useReducer" right="Rocket State">
<template #left>

```tsx
import React, {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type Dispatch,
} from 'react';
import type { Todo } from './app-context';
import {
  todosReducer,
  type TodosAction,
} from './todos-reducer';

type TodosValue = {
  todos: Todo[];
  dispatch: Dispatch<TodosAction>;
};

const TodosContext =
  createContext<TodosValue | null>(null);

export function TodosProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [todos, dispatch] = useReducer(
    todosReducer,
    [],
  );
  const value = useMemo(
    () => ({ todos, dispatch }),
    [todos],
  );
  return (
    <TodosContext.Provider value={value}>
      {children}
    </TodosContext.Provider>
  );
}

export function TodoList() {
  // Re-renders, every row with it, on every change
  const value = useContext(TodosContext);
  if (value === null)
    throw new Error('Needs <TodosProvider>');
  const { todos, dispatch } = value;
  return (
    <ul>
      {todos.map((todo) => (
        <li key={todo.id}>
          <input
            type="checkbox"
            checked={todo.done}
            onChange={() =>
              dispatch({
                type: 'toggled',
                id: todo.id,
              })
            }
          />
          {todo.title}
        </li>
      ))}
    </ul>
  );
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { reducerPod } from 'rocket-state/reducer';
import { Satellite } from 'rocket-state/react';
import type { Todo } from './state';
import { todosReducer } from './todos-reducer';

export const todos$ = reducerPod(
  todosReducer,
  [] as Todo[],
  { identify: 'Todos' },
);

// No provider
export function TodoList() {
  // Renders once: a toggle renders one row
  return (
    <ul>
      <Satellite.Each
        pod={todos$}
        keyExtractor={(todo) => todo.id}
      >
        {(todo$) => (
          <li>
            <input
              type="checkbox"
              checked={todo$.done.get()}
              onChange={() =>
                todos$.dispatch((type) => ({
                  type: type.toggled,
                  id: todo$.id.peek(),
                }))
              }
            />
            <Satellite>{todo$.title}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

</template>
</CodeCompare>

A reducer pod is a pod that changes only through `dispatch()`, with your reducer. Each dispatch is compared with the state leaf by leaf: `toggled` returns a new list in which one todo is a new object, so the row of that todo renders and every other row stays still. `type.` completes every action of `TodosAction`, and the action you return is checked field by field. The state is read-only: its pods have no `.set()`, and the reducer is the only way in.

For a `useReducer` that belongs to one component, `useReducerPod()` gives each mounted component a reducer pod of its own, read the same way:

```tsx
import React from 'react';
import { Satellite, useReducerPod } from 'rocket-state/react';
import type { Todo } from './state';
import { todosReducer } from './todos-reducer';

export function Checklist({ initialTodos }: { initialTodos: Todo[] }) {
  const todos$ = useReducerPod(todosReducer, initialTodos); // like useReducer(todosReducer, initialTodos)
  const toggle = (id: number) => todos$.dispatch((type) => ({ type: type.toggled, id }));
  return (
    <ul>
      <Satellite.Each pod={todos$} keyExtractor={(todo) => todo.id}>
        {(todo$) => (
          <li>
            <button onClick={() => toggle(todo$.id.peek())}>
              <Satellite>{todo$.title}</Satellite>
            </button>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

### Read it in a component

<CodeCompare left="Context" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { useApp } from './app-context';

export function UserName() {
  // Re-renders whenever the context value changes,
  // including when only todos changed
  const { user } = useApp();
  return <span>{user.name}</span>;
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { usePodValue } from 'rocket-state/react';
import { app$ } from './state';

export function UserName() {
  // Re-renders only when user.name changes
  const name = usePodValue(app$.user.name);
  return <span>{name}</span>;
}
```

</template>
</CodeCompare>

With Context, the usual fix is to split the value into several contexts. With pods, each field is already its own subscription.

### Derive state

<CodeCompare left="Context" right="Rocket State">
<template #left>

```tsx
import React, { useMemo } from 'react';
import { useApp } from './app-context';

export function Remaining() {
  const { todos } = useApp();
  const remaining = useMemo(
    () => todos.filter((todo) => !todo.done).length,
    [todos],
  );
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

`useMemo` caches the result per component instance, and the component still re-renders for every context change. A computed pod is calculated once and shared by every reader, needs no dependency array, and `Remaining` re-renders only when the count changes.

### Load data

<CodeCompare left="useEffect" right="Rocket State" stack>
<template #left>

```tsx
import React, { useEffect, useState } from 'react';
import type { Todo } from './app-context';

export function Todos({
  userId,
}: {
  userId: string;
}) {
  const [todos, setTodos] = useState<Todo[]>();
  const [error, setError] = useState<unknown>();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/users/${userId}/todos`, {
      signal: controller.signal,
    })
      .then(
        (response) =>
          response.json() as Promise<Todo[]>,
      )
      .then(
        (loaded) => {
          setTodos(loaded);
          setError(undefined); // or the last failure stays on screen
        },
        (reason: unknown) => {
          if (!controller.signal.aborted)
            setError(reason);
        },
      );
    return () => controller.abort();
  }, [userId]);

  if (error !== undefined)
    return <p>Could not load todos.</p>;
  if (todos === undefined) return <p>Loading…</p>;
  return (
    <ul>
      {todos.map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  );
}
```

</template>
<template #right>

```tsx
import React, { useEffect } from 'react';
import { onCancel } from 'rocket-state/async';
import {
  usePodValue,
  useAsyncPod,
} from 'rocket-state/react';
import type { Todo } from './state';

function fetchTodos(userId: string) {
  const controller = new AbortController();
  onCancel(() => controller.abort());
  return fetch(`/api/users/${userId}/todos`, {
    signal: controller.signal,
  }).then(
    (response) =>
      response.json() as Promise<Todo[]>,
  );
}

export function Todos({
  userId,
}: {
  userId: string;
}) {
  const todos$ = useAsyncPod(fetchTodos);
  useEffect(() => {
    todos$.fetch(userId);
  }, [userId]);

  const todos = usePodValue(todos$.data);
  const error = usePodValue(todos$.error);
  if (error !== undefined)
    return <p>Could not load todos.</p>;
  if (todos === undefined) return <p>Loading…</p>;
  return (
    <ul>
      {todos.map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  );
}
```

</template>
</CodeCompare>

`useAsyncPod()` creates an async pod owned by this component. A newer `.fetch()` replaces the request in flight and calls its `onCancel` function; so does unmounting. A response that arrives after it was replaced is never written. To share the data between components, create it with `asyncPod()` in a module instead.

## What changes {#what-changes}

| React | Rocket State |
| :-- | :-- |
| `createContext()` plus a provider holding `useState` | A pod in a module, `pod(value)` |
| `createContext()` plus a provider holding `useReducer` | A reducer pod in a module, `reducerPod(reducer, initialState)`, with the same reducer |
| `<SomeContext.Provider value={...}>` | Nothing: components import the pods they read |
| `useContext(SomeContext)` | `usePodValue(app$.user.name)` for a field, `usePodValue(() => ...)` for a computed result |
| `useState()` in one component | `usePod()` |
| `useReducer(reducer, initialState)` | `useReducerPod(reducer, initialState)`, or `reducerPod()` for shared state |
| `dispatch(action)`, handed down through context | `todos$.dispatch((type) => ({ type: type.toggled, id }))`, reached through the pod |
| `setState(updater)` | `.set(updater)` on the pod or the child pod that changes |
| `useMemo()` for derived values | A computed pod, `pod(() => ...)`, or `usePod(() => ...)` inside a component |
| `useEffect()` that reacts to state | `useSatellite()`: a satellite (a function that re-runs when the pods it read change) that lives as long as the component |
| `useEffect()` that fetches | `useAsyncPod()`, or `asyncPod()` for shared data. You still call `.fetch()` yourself when a prop changes |
| `React.memo` to stop re-renders | Usually not needed: only components that read a changed pod re-render |

## What you gain {#what-you-gain}

- **Only readers re-render.** Every component that calls `useContext()` re-renders when the context value changes. A component that calls `usePodValue(app$.user.name)` re-renders only when that field changes, and one that reads nothing does not re-render at all.
- **Your reducer, one row at a time.** A [reducer pod](#use-reducer) runs the reducer you have and compares its result with the state leaf by leaf, so a toggle renders the one row whose todo changed, where every consumer of the context rendered the whole list. See [Redux-style reducers](/learn/actions/reducers#reducerpod).
- **No providers.** Shared state needs no provider in the tree, no hook to reach it and no check for a missing provider. Event handlers, modules and tests read and write pods directly.
- **Derived values without dependency arrays.** A computed pod records what it reads, and so does a satellite: there is no array to keep right. In a component it is one line, `usePod(() => form$.email.get().includes('@'))`. See [Derive state](/learn/state/derive#computed).
- **Requests that clean up after themselves.** `useAsyncPod()` remembers its arguments, discards a replaced response and tells `onCancel()` why a request stopped: the effect, the abort and the three `useState` calls of the sample above, in one hook. See [Fetch data](/learn/async/fetch-data#useasyncpod).

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **No dependency.** Context and `useState` ship with React. Rocket State is a package: its core is held under a size limit on every change, and it has no dependency of its own. See [what you ship](/learn/install#what-you-ship).
- **State tied to the tree.** A provider gives each subtree its own copy of the state. The same is a pod made with `usePod()` and handed down through context, which never re-renders its consumers: [state for one part of the tree](/recipes/structure#scoped-state).
- **Transitions.** A `useState` update can be marked as a transition and rendered in the background. A pod is an outside store, which React always renders at once. Recipe: [keep typing smooth while a slow reader follows](/recipes/structure#deferred-reads).
- **Familiarity.** Every React developer knows Context and `useState`. Rocket State is four words (pod, satellite, launch, liftoff), each a few minutes: [How it works, in one picture](/learn/how-it-works).

**When Context and `useState` are still the better choice:** your state is small, changes rarely (a theme, the signed-in user), or belongs to one component, and re-renders are not a problem you have.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to React's own tools:

### Where to start {#start}

Pick a context whose changes re-render many components. If it holds `useReducer`, its state becomes a [reducer pod](#use-reducer) with the same reducer, and its consumers dispatch through the pod. If it holds `useState`, its state becomes a pod and its updater functions module functions. Components switch from `useContext()` to `usePodValue()` on the fields they show, or to a `<Satellite>` around the element that shows one.

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { useApp } from './app-context';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export function Greeting() {
  const { user } = useApp(); // still Context
  const name$ = useSyncedPod(user.name); // a read-only pod, current in this render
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

A component that still reads a context can be fed from a pod: read the pod where the provider is, and hand its value down.

```tsx
import React, { type ReactNode } from 'react';
import { usePodValue } from 'rocket-state/react';
import { ThemeContext } from './theme-context'; // still Context
import { theme$ } from './state';

export function ThemeFromPod({ children }: { children: ReactNode }) {
  const theme = usePodValue(theme$);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
```

### The rest, and the end {#rest}

| With React's own tools | Becomes |
| :-- | :-- |
| `useMemo()` over context values | Computed pods |
| `useEffect()` code that reacts to state | `useSatellite()` |
| Fetching effects | `useAsyncPod()` or `asyncPod()` |

When no component calls `useContext()` for it, delete the context and its provider.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
