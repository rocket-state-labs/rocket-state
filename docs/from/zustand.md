---
title: Coming from Zustand
description: The same store written in Zustand and in Rocket State, what maps to what, and how to move one store at a time.
---

# Coming from Zustand

<FromGlance name="Zustand" logo="zustand">
<template #gain>

No selector to write for a field, and none that runs after every store update. A derived value is worked out when its inputs change and something reads it.

</template>
<template #trade>

A few kilobytes, and middleware that wraps `set`. Recipes cover what that middleware is used for.

</template>
<template #move>

One store at a time. Neither library needs a provider, and a store's actions become functions next to its pod.

</template>
</FromGlance>

The samples use Zustand 5 and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Zustand" right="Rocket State">
<template #left>

```ts
import { create } from 'zustand';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

export type AppState = {
  user: { name: string };
  todos: Todo[];
  rename: (name: string) => void;
  addTodo: (todo: Todo) => void;
};

export const useAppStore = create<AppState>()(
  (set) => ({
    user: { name: 'Ada' },
    todos: [],
    rename: (name) =>
      set((state) => ({
        user: { ...state.user, name },
      })),
    addTodo: (todo) =>
      set((state) => ({
        todos: [...state.todos, todo],
      })),
  }),
);

useAppStore.getState().rename('Grace');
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

rename('Grace');
```

</template>
</CodeCompare>

Every key of a pod is its own child pod: `app$.user.name` can be read, written and subscribed to on its own. A write copies only the objects on the path to the changed key, so you never spread the parent yourself.

### Read it in a component

<CodeCompare left="Zustand" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { useAppStore } from './store';

export function UserName() {
  // Runs after every change to the store;
  // re-renders when the result differs
  const name = useAppStore(
    (state) => state.user.name,
  );
  return <span>{name}</span>;
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { usePodValue } from 'rocket-state/react';
import { app$ } from './state';

export function UserName() {
  // Subscribes to user.name and nothing else
  const name = usePodValue(app$.user.name);
  return <span>{name}</span>;
}
```

</template>
</CodeCompare>

### Derive state

<CodeCompare left="Zustand" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import {
  useAppStore,
  type AppState,
} from './store';

const selectRemaining = (state: AppState) =>
  state.todos.filter((todo) => !todo.done).length;

export function Remaining() {
  const remaining = useAppStore(selectRemaining);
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

`pod(() => ...)` creates a computed pod. It recalculates only when `todos` changed and something reads it; a rename does not run it.

### Load data

<CodeCompare left="Zustand" right="Rocket State" stack>
<template #left>

```ts
import { create } from 'zustand';
import type { Todo } from './store';

type TodosState = {
  todos: Todo[];
  isLoading: boolean;
  error: unknown;
  load: (userId: string) => Promise<void>;
};

export const useTodosStore = create<TodosState>()(
  (set) => ({
    todos: [],
    isLoading: false,
    error: undefined,
    load: async (userId) => {
      set({ isLoading: true });
      try {
        const response = await fetch(
          `/api/users/${userId}/todos`,
        );
        set({
          todos: await response.json(),
          error: undefined,
          isLoading: false,
        });
      } catch (error) {
        set({ error, isLoading: false });
      }
    },
  }),
);

useTodosStore.getState().load('ada');
```

</template>
<template #right>

```ts
import { asyncPod } from 'rocket-state/async';
import type { Todo } from './state';

export const todos$ = asyncPod((userId: string) =>
  fetch(`/api/users/${userId}/todos`).then(
    (response) =>
      response.json() as Promise<Todo[]>,
  ),
);

// todos$.data, .error, .isLoading and .isReady are pods
todos$.fetch('ada');
todos$.refetch(); // again, for 'ada'
```

</template>
</CodeCompare>

One difference in behavior: when two loads overlap, the Zustand version commits whichever response arrives last. `asyncPod` lets only the newest request write, so a slow, older response is discarded.

## What changes {#what-changes}

| Zustand | Rocket State |
| :-- | :-- |
| A store from `create()` | A pod from `pod()`. Use one pod or several; each key is a child pod |
| Actions inside the store | Plain functions that call `.set()`, `.push()` or `.remove()` |
| `useStore((state) => state.user.name)` | `usePodValue(app$.user.name)` |
| A selector that computes a result | `usePodValue(() => ...)` in one component, or a computed pod `pod(() => ...)` to share it |
| `useShallow` | Not needed to read fields. For a computed object, pass an equality function: [`usePodValue(selector, isEqual)`](/learn/react/use-pod-value#isequal) |
| `getState()` / `setState()` | `.peek()` / `.set()` |
| `subscribe(listener)`, `subscribeWithSelector` | `satellite()` (a function that re-runs when the pods it read change) or `.onChange()` |
| `persist` middleware | The `persist` option of `pod()`: `pod(value, { persist: persist('key') })` |
| `devtools` middleware | An `identify` label plus `rocketStateReduxDevTools.enable()` |
| `immer` middleware | Not needed: write the child pod you mean |
| A store per component (`createStore` in context) | `usePod()` |

## What you gain {#what-you-gain}

- **No selectors for fields.** A component that calls `usePodValue(app$.user.name)` subscribes to that one field. Nothing runs for it when `todos` changes.
- **Derived values run when their inputs change.** A Zustand selector runs after every store update. A computed pod is lazy: it recalculates only when a pod it read changed and something reads it, and a value derived from two others that change together is worked out once. See [Derive state](/learn/state/derive#computed).
- **Async state included.** `asyncPod()` holds `data`, `error` and `isLoading` for you, remembers its arguments so `.refetch()` takes none, and lets only the newest request write: the overlap the store version above commits in arrival order cannot happen. See [Fetch data](/learn/async/fetch-data#asyncpod).
- **React 16.8 through 19.** Zustand 5 lists React 18 or later as its peer dependency.

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **Middleware.** Zustand's `combine`, `redux`, `immer` and third-party middleware wrap a store's `set`. Pods have no layer to wrap, because most of what it was for is built in (`persist()`, DevTools labels, writes to one field without `immer`). Recipes for the rest: [write to a draft](/recipes/state#draft-writes), [a reducer pod that persists](/recipes/structure#persisted-reducer), [middleware that intercepts](/recipes/structure#intercepting-middleware).
- **One object for state and actions.** A Zustand store keeps both in one object you can pass around. Here actions are module functions next to the pods, which is what lets a bundler drop the ones a page never calls. Recipe: [a store as a class](/recipes/state#class-store).
- **Bytes.** Zustand's core is smaller: Rocket State adds <AddedSize /> of gzip to an app. [What those bytes buy](/why/trade-offs#bytes) is measured on every interaction after the page has loaded.
- **Time travel that rewrites the app.** Rocket State's tools [read your state and never write it](/why/trade-offs#read-only-tools), so a tool cannot leave the app in a state no code produced. Recipe: [undo, redo and time travel](/recipes/state#time-travel).
- **Years in production.** Zustand has them, and Rocket State is new. What stands in for age is [checked on every change](/from/#instead-of-age), and the two run in one app, so trying it costs one screen.

**When Zustand is still the better choice:** your stores are small, re-renders are not a problem you have, and a smaller bundle or an existing middleware stack matters more to you than field-level subscriptions.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to Zustand:

### Where to start {#start}

Pick a small, self-contained store. It becomes a pod, with module functions for its actions; components that read it switch from `useStore(selector)` to `usePodValue()`, or to a `<Satellite>` around the one element that changes.

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { useAppStore } from './store';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export function Greeting() {
  const name = useAppStore((state) => state.user.name); // still Zustand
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

A satellite copies a pod into the store. For a `user$` pod that has moved, and a store that still has `user`:

```ts
import { satellite } from 'rocket-state';
import { useAppStore } from './store'; // still Zustand
import { user$ } from './state';

satellite(() => {
  useAppStore.setState({ user: { name: user$.name.get() } });
});
```

### The rest, and the end {#rest}

| In Zustand | Becomes |
| :-- | :-- |
| Selectors that compute a value | Computed pods, `pod(() => ...)` |
| `subscribe()` listeners | `satellite()` or `.onChange()` |
| Async actions that set loading flags | `asyncPod()` |

When no component imports a store, delete the stores and uninstall the package.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
