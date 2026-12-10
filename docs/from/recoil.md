---
title: Coming from Recoil
description: The same atoms and selectors written in Recoil and in Rocket State, what maps to what, and how to move one atom at a time.
---

# Coming from Recoil

<FromGlance name="Recoil" logo="recoil">
<template #gain>

A way forward: Recoil is archived and does not run on React 19, and Rocket State runs on React 16.8 through 19. And no keys and no root: a pod is a value in a module.

</template>
<template #trade>

Suspense for data, and atom families. Each has a short recipe.

</template>
<template #move>

A group of atoms at a time, under the `<RecoilRoot>` you have. Removing the root is what opens React 19.

</template>
</FromGlance>

Recoil's repository was [archived by its owner on 1 January 2025](https://github.com/facebookexperimental/Recoil), and the request for [React 19 support](https://github.com/facebookexperimental/Recoil/issues/2318) was open when it closed: an app on Recoil stays on React 18. Rocket State runs on React 16.8 through 19, so the move can be made on the React you have, a screen at a time, and the upgrade follows when the last atom is gone. (The Recoil app in this site's benchmarks is built with React 18.3.1 for the same reason.)

The samples use Recoil 0.7 and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Recoil" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { atom, useSetRecoilState } from 'recoil';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

export const userState = atom({
  key: 'user',
  default: { name: 'Ada' },
});
export const todosState = atom<Todo[]>({
  key: 'todos',
  default: [],
});

// Rendered inside <RecoilRoot>
export function RenameButton() {
  const setUser = useSetRecoilState(userState);
  return (
    <button
      onClick={() =>
        setUser((user) => ({
          ...user,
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

// No root component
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

Every key of a pod is its own child pod, so `app$.user.name` can be written directly; the pod copies the objects on the path to the changed key. Pods are module values, so they can be written outside components too.

### Read it in a component

<CodeCompare left="Recoil" right="Rocket State" stack>
<template #left>

```tsx
import React from 'react';
import { selector, useRecoilValue } from 'recoil';
import { userState } from './atoms';

// A selector, so a change to other user fields does not re-render
const userNameState = selector({
  key: 'userName',
  get: ({ get }) => get(userState).name,
});

export function UserName() {
  const name = useRecoilValue(userNameState);
  return <span>{name}</span>;
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { usePodValue } from 'rocket-state/react';
import { app$ } from './state';

// user.name is already a pod of its own
export function UserName() {
  const name = usePodValue(app$.user.name);
  return <span>{name}</span>;
}
```

</template>
</CodeCompare>

### Derive state

<CodeCompare left="Recoil" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { selector, useRecoilValue } from 'recoil';
import { todosState } from './atoms';

const remainingState = selector({
  key: 'remaining',
  get: ({ get }) =>
    get(todosState).filter((todo) => !todo.done)
      .length,
});

export function Remaining() {
  const remaining = useRecoilValue(remainingState);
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

A computed pod needs no `key`: it records the pods it reads with `.get()`, the way a selector records what it reads with `get`.

### Load data

<CodeCompare left="Recoil" right="Rocket State" stack>
<template #left>

```tsx
import React, { Suspense } from 'react';
import {
  selectorFamily,
  useRecoilValue,
} from 'recoil';
import type { Todo } from './atoms';

const todosQuery = selectorFamily<Todo[], string>({
  key: 'todosQuery',
  get: (userId) => async () => {
    const response = await fetch(
      `/api/users/${userId}/todos`,
    );
    return (await response.json()) as Todo[];
  },
});

function TodoList({ userId }: { userId: string }) {
  const todos = useRecoilValue(todosQuery(userId)); // suspends while loading
  return (
    <ul>
      {todos.map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  );
}

export function Todos({
  userId,
}: {
  userId: string;
}) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <TodoList userId={userId} />
    </Suspense>
  );
}
```

</template>
<template #right>

```tsx
import React, { useEffect } from 'react';
import {
  usePodValue,
  useAsyncPod,
} from 'rocket-state/react';
import type { Todo } from './state';

function fetchTodos(userId: string) {
  return fetch(`/api/users/${userId}/todos`).then(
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

`useAsyncPod()` creates an async pod owned by this component. A newer `.fetch()` replaces the request in flight, and on unmount nothing more is written. It does not suspend: `isLoading`, `isReady`, `data` and `error` are pods you read like any other. Recoil caches each user's result; `asyncPod` keeps only the latest one.

## What changes {#what-changes}

| Recoil | Rocket State |
| :-- | :-- |
| `atom({ key, default })` | `pod(value)`. No key; one pod can hold an object and every key is a child pod |
| `selector({ key, get })` | A computed pod, `pod(() => ...)` |
| A selector that picks one field | The child pod itself, `app$.user.name` |
| `useRecoilValue(state)` | `usePodValue(pod$)` |
| `useSetRecoilState()`, `useRecoilState()` | No hook: call `.set()` directly |
| `useRecoilCallback()` | A plain function; read with `.peek()`, write with `.set()` |
| `<RecoilRoot>` | Nothing for shared state; `usePod()` for state owned by one component |
| An async selector with `<Suspense>` | `asyncPod()` or `useAsyncPod()`, reading `isLoading`, `isReady`, `data` and `error` |
| `useRecoilValueLoadable()` | The same four pods: `isLoading`, `isReady`, `data`, `error` |
| `useRecoilRefresher_UNSTABLE()` | `.refetch()` |
| Atom effects (`effects: [...]`) | `satellite()` (a function that re-runs when the pods it read change), `.onChange()`, or `persist()` |
| `useRecoilSnapshot()`, `Snapshot` | `.snapshot()` and `.restore()` on a pod; `restorePods()` to reset every shared pod |

## What you gain {#what-you-gain}

- **React 19.** Rocket State supports React 16.8 through 19, with one build. The move can happen on React 18, screen by screen, before the upgrade.
- **No keys and no root.** Pods need no unique string key and no `<RecoilRoot>`; they are read and written outside components as well as in them.
- **Objects without selectors.** Every key of a pod is a child pod, so a component subscribes to one field of an object without a selector written for it.
- **A library that is maintained and checked.** Every change runs the whole suite on four React versions, and real Next.js and React Native apps are built from the published files. See [what stands in for age](/from/#instead-of-age).

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **Suspense for data.** Recoil's async selectors suspend the component that reads them. An async pod [keeps loading as state](/why/trade-offs#loading), so the old data stays on screen while the new loads. Where you want the boundary: [Suspense for an async pod](/recipes/data#suspense).
- **Atom and selector families.** `atomFamily()` and `selectorFamily()` make state per parameter and cache each one. The same is a function that makes a pod per id and remembers it: [a pod per id](/recipes/state#pod-family), and for requests [a cache by key](/recipes/data#keyed-async-cache).
- **Scoped roots.** Each `<RecoilRoot>` holds its own copy of every atom. The same is a pod made with `usePod()` and handed down through context: [state for one part of the tree](/recipes/structure#scoped-state).
- **Atom effects as one place for sync.** Persistence is `persist()`, given as an option of a pod, and any other syncing is a satellite beside it.
- **Writable selectors.** A computed pod is read-only, so a value has one place it is written. The two-way case: [a derived value you can write](/recipes/state#two-way-computed).
- **Snapshots that a tool restores.** `.snapshot()` and `.restore()` roll a pod back from your own code; Rocket State's tools [read and never write](/why/trade-offs#read-only-tools). Recipe: [undo, redo and time travel](/recipes/state#time-travel).

**When Recoil is still the better choice:** for an app that stays on React 18 and depends on atom families and Suspense throughout, and where a migration is not worth its cost yet.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to Recoil:

### Where to start {#start}

Pick a few related atoms and replace them with one pod whose keys are their values. Components switch from `useRecoilValue()` to `usePodValue()`, and from setter hooks to `.set()`. Keep `<RecoilRoot>` while any atom is left.

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { useRecoilValue } from 'recoil';
import { userState } from './atoms';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export function Greeting() {
  const user = useRecoilValue(userState); // still Recoil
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

Recoil state is written from inside its root, so the way back is a small component: it reads the pod and sets the atom.

```tsx
import { useEffect } from 'react';
import { useSetRecoilState } from 'recoil';
import { usePodValue } from 'rocket-state/react';
import { themeState } from './atoms'; // still Recoil
import { theme$ } from './state';

/** Render it once, anywhere under <RecoilRoot>. */
export function ThemeIntoRecoil() {
  const theme = usePodValue(theme$);
  const setTheme = useSetRecoilState(themeState);
  useEffect(() => setTheme(theme), [theme, setTheme]);
  return null;
}
```

### The rest, and the end {#rest}

| In Recoil | Becomes |
| :-- | :-- |
| Synchronous selectors | Computed pods, once their inputs are pods |
| Async selectors and their `<Suspense>` fallbacks | `asyncPod()` or `useAsyncPod()`, with a check of `error` and `isReady` |
| Atom effects | `satellite()`, `.onChange()` or `persist()` |

When no component reads an atom, remove `<RecoilRoot>` and the package. React 19 is then open to you.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
