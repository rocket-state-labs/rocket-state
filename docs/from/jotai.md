---
title: Coming from Jotai
description: The same atoms written in Jotai and in Rocket State, what maps to what, and how to move one atom at a time.
---

# Coming from Jotai

<FromGlance name="Jotai" logo="jotai">
<template #gain>

One pod holds an object and every key of it is subscribable: no atom per field. And a write is a call from anywhere, with no hook and no store to pass around.

</template>
<template #trade>

Suspense for data, and atom families. Each has a short recipe.

</template>
<template #move>

A group of related atoms at a time becomes one pod. Both libraries run under the `<Provider>` you have, or without one.

</template>
</FromGlance>

The samples use Jotai 3 and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server. Jotai and Rocket State share the main idea: small reactive units, with derived values that track what they read. The differences are in how objects, writes and async values are handled.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Jotai" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { atom, useSetAtom } from 'jotai';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

export const nameAtom = atom('Ada');
export const todosAtom = atom<Todo[]>([]);

export const addTodoAtom = atom(
  null,
  (get, set, todo: Todo) => {
    set(todosAtom, [...get(todosAtom), todo]);
  },
);

export function RenameButton() {
  const setName = useSetAtom(nameAtom);
  return (
    <button onClick={() => setName('Grace')}>
      Rename
    </button>
  );
}
```

</template>
<template #right>

```tsx
import React from 'react';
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

export function addTodo(todo: Todo) {
  app$.todos.push(todo);
}

export function RenameButton() {
  return (
    <button
      onClick={() => app$.user.name.set('Grace')}
    >
      Rename
    </button>
  );
}
```

</template>
</CodeCompare>

The two sides hold the same state in the shape each library is written in: an atom per value on the left, one object on the right, where every key is subscribable on its own.

In Jotai you split state into one atom per piece you want to subscribe to. In Rocket State one pod can hold the whole object: every key is its own child pod, so `app$.user.name` is already a separate unit. Writing needs no hook; call `.set()` from anywhere.

### Read it in a component

<CodeCompare left="Jotai" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { useAtomValue } from 'jotai';
import { nameAtom } from './atoms';

export function UserName() {
  const name = useAtomValue(nameAtom);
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
  const name = usePodValue(app$.user.name);
  return <span>{name}</span>;
}
```

</template>
</CodeCompare>

Both re-render `UserName` only when the name changes.

### Derive state

<CodeCompare left="Jotai" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { atom, useAtomValue } from 'jotai';
import { todosAtom } from './atoms';

const remainingAtom = atom(
  (get) =>
    get(todosAtom).filter((todo) => !todo.done)
      .length,
);

export function Remaining() {
  const remaining = useAtomValue(remainingAtom);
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

A computed pod reads its inputs with `.get()` instead of a `get` argument, and works outside React too: `remaining$.get()` in any module returns the current value.

### Load data

<CodeCompare left="Jotai" right="Rocket State" stack>
<template #left>

```tsx
import React, { Suspense } from 'react';
import { atom, useAtomValue } from 'jotai';
import type { Todo } from './atoms';

export const userIdAtom = atom('ada');

const todosRequestAtom = atom(
  async (get, { signal }) => {
    const userId = get(userIdAtom);
    const response = await fetch(
      `/api/users/${userId}/todos`,
      { signal },
    );
    return (await response.json()) as Todo[];
  },
);

function TodoList() {
  const todos = useAtomValue(todosRequestAtom); // suspends while loading
  return (
    <ul>
      {todos.map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  );
}

export function Todos() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <TodoList />
    </Suspense>
  );
}
```

</template>
<template #right>

```tsx
import React from 'react';
import {
  asyncPod,
  onCancel,
} from 'rocket-state/async';
import { usePodValue } from 'rocket-state/react';
import type { Todo } from './state';

export const todos$ = asyncPod(
  (userId: string) => {
    const controller = new AbortController();
    onCancel(() => controller.abort());
    return fetch(`/api/users/${userId}/todos`, {
      signal: controller.signal,
    }).then(
      (response) =>
        response.json() as Promise<Todo[]>,
    );
  },
  { initialArgs: ['ada'] },
);

export function Todos() {
  const todos = usePodValue(todos$.data);
  const error = usePodValue(todos$.error);
  const isReady = usePodValue(todos$.isReady);
  if (error !== undefined)
    return <p>Could not load todos.</p>;
  if (!isReady) return <p>Loading…</p>;
  return (
    <ul>
      {(todos ?? []).map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  );
}
```

</template>
</CodeCompare>

To load another user, Jotai sets `userIdAtom` and the async atom re-runs; Rocket State calls `todos$.fetch('grace')`. In both, the request that was replaced is aborted. `asyncPod` does not suspend: `isLoading`, `isReady`, `data` and `error` are pods you read like any other.

## What changes {#what-changes}

| Jotai | Rocket State |
| :-- | :-- |
| `atom(value)` | `pod(value)`. One pod can hold an object; every key is a child pod |
| A derived atom, `atom((get) => ...)` | A computed pod, `pod(() => ...)`, reading inputs with `.get()` |
| A write-only atom, `atom(null, (get, set, ...args) => ...)` | A plain function that calls `.set()` |
| `useAtomValue(anAtom)` | `usePodValue(pod$)` |
| `useSetAtom(anAtom)`, `useAtom(anAtom)` | No hook: call `.set()` directly |
| `store.get()` / `store.set()` / `store.sub()` | `.peek()` / `.set()` / `.onChange()` or `satellite()` (a function that re-runs when the pods it read change) |
| `<Provider>`, `createStore()` | Nothing for shared state; `usePod()` for state owned by one component |
| An async atom with `<Suspense>` | `asyncPod()`, reading `isLoading`, `isReady`, `data` and `error` |
| `atomWithStorage()` | The `persist` option of `pod()`: `pod(value, { persist: persist('key') })` |
| `splitAtom()` | Item pods (`todos$[0]`) and `<Satellite.Each>` |
| `useHydrateAtoms()` | `.hydrate()` |
| `debugLabel` | An `identify` label plus `rocketStateReduxDevTools.enable()` |

## What you gain {#what-you-gain}

- **Objects without splitting.** Every key of a pod's value is a subscribable child pod, so related state stays in one object and a component still subscribes to one field. There is no atom to create or derive per field.
- **Writes from anywhere, with no hook.** Event handlers, modules and tests call `.set()` directly; there is no store to pass around and no write-only atom to declare.
- **Async state you can drive.** `.refetch()` repeats the last arguments, `.cancel()` stops waiting, `onCancel()` is told why a request stopped, and loading and errors are pods, so one element can show them. See [Fetch data](/learn/async/fetch-data#asyncpod).
- **React 16.8 through 19.** Jotai 3 lists React 18 or later as its peer dependency.

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **Suspense for data.** An async Jotai atom suspends the component that reads it. An async pod [keeps loading as state](/why/trade-offs#loading), so the old data stays on screen while the new loads. Where you want the boundary, a hook of a few lines throws the promise: [Suspense for an async pod](/recipes/data#suspense).
- **Atoms per id.** An atom family becomes a function that makes a pod per id and remembers it: [a pod per id](/recipes/state#pod-family), and for requests [a cache by key](/recipes/data#keyed-async-cache).
- **Scoped stores.** A Jotai `<Provider>` gives a subtree its own copy of every atom. The same is a pod made with `usePod()` and handed down through context: [state for one part of the tree](/recipes/structure#scoped-state).
- **Atom utilities.** Most map to something built in: `atomWithStorage` is `persist()`, `atomWithReducer` is `reducerPod()`, `selectAtom` is a child pod or a computed pod, `atomWithRefresh` and `unwrap` are an async pod's `.refetch()` and its `data` pod.
- **Writable derived atoms.** A computed pod is read-only, so a value has one place it is written. The two-way case is a computed pod and a function that writes its sources: [a derived value you can write](/recipes/state#two-way-computed).
- **Years in production.** Jotai has them, and Rocket State is new. What stands in for age is [checked on every change](/from/#instead-of-age), and the two run in one app, so trying it costs one screen.

**When Jotai is still the better choice:** your app is built around Suspense for data, or around per-id atoms and subtree-scoped stores, and you want those features from the state library itself.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to Jotai:

### Where to start {#start}

Pick a few related primitive atoms (the fields of one form, say) and replace them with one pod whose keys are those fields. Components switch from `useAtomValue()` to `usePodValue()` on the child pods, and from `useSetAtom()` to a plain `.set()`.

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { useAtomValue } from 'jotai';
import { nameAtom } from './atoms';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export function Greeting() {
  const name = useAtomValue(nameAtom); // still Jotai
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

A satellite writes a pod into an atom through Jotai's store:

```ts
import { getDefaultStore } from 'jotai';
import { satellite } from 'rocket-state';
import { nameAtom } from './atoms'; // still Jotai
import { user$ } from './state';

const store = getDefaultStore(); // with <Provider store={...}>, the store you gave it

satellite(() => {
  store.set(nameAtom, user$.name.get());
});
```

### The rest, and the end {#rest}

| In Jotai | Becomes |
| :-- | :-- |
| Derived atoms, `atom((get) => ...)` | Computed pods, once their inputs are pods |
| Async atoms and their `<Suspense>` fallbacks | `asyncPod()`, with a check of `error` and `isReady` |
| `store.sub()` listeners | `satellite()` or `.onChange()` |

When no component reads an atom, remove the `<Provider>`, if you had one, and the package.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
