---
title: Coming from Valtio
description: The same proxy state written in Valtio and in Rocket State, what maps to what, and how to move one proxy at a time.
---

# Coming from Valtio

<FromGlance name="Valtio" logo="valtio">
<template #gain>

Derived values that are cached and worked out once, where a getter runs on every read. And one way to read, in React and outside it: the same `.get()` in a component, a satellite and a computed pod.

</template>
<template #trade>

Writing state by plain assignment. A recipe gives it back for a block of writes.

</template>
<template #move>

One proxy at a time. The module shape stays; each assignment becomes a `.set()` on the part that changes.

</template>
</FromGlance>

The samples use Valtio 2 and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server. Both libraries use proxies and both hand React immutable values. The main difference is the write: Valtio mutates the proxy, Rocket State calls `.set()` on the part that changes.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Valtio" right="Rocket State">
<template #left>

```ts
import { proxy } from 'valtio';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

export const state = proxy({
  user: { name: 'Ada' },
  todos: [] as Todo[],
});

export function rename(name: string) {
  state.user.name = name;
}

export function addTodo(todo: Todo) {
  state.todos.push(todo);
}

rename('Grace');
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

Every key of a pod is its own child pod: `app$.user.name` can be read, written and subscribed to on its own. A write produces a new `user` object and a new root object and shares the rest, which is the same structural sharing Valtio's snapshots give you.

### Read it in a component

<CodeCompare left="Valtio" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { useSnapshot } from 'valtio';
import { state } from './state';

export function UserName() {
  // Tracks the properties read from the snapshot
  const snap = useSnapshot(state);
  return <span>{snap.user.name}</span>;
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

Both re-render `UserName` only when the name changes.

### Derive state

<CodeCompare left="Valtio" right="Rocket State">
<template #left>

```ts
import { proxy } from 'valtio';
import type { Todo } from './state';

export const state = proxy({
  user: { name: 'Ada' },
  todos: [] as Todo[],
  get remaining() {
    return this.todos.filter((todo) => !todo.done)
      .length;
  },
});
```

</template>
<template #right>

```ts
import { pod } from 'rocket-state';
import { app$ } from './state';

export const remaining$ = pod(
  () =>
    app$.todos.get().filter((todo) => !todo.done)
      .length,
);
```

</template>
</CodeCompare>

A computed pod lives outside the state object. It caches its result and recalculates only when `todos` changed and something reads it.

### Load data

<CodeCompare left="Valtio" right="Rocket State" stack>
<template #left>

```ts
import { proxy } from 'valtio';
import type { Todo } from './state';

export const todosState = proxy({
  todos: [] as Todo[],
  isLoading: false,
  error: undefined as unknown,
});

export async function loadTodos(userId: string) {
  todosState.isLoading = true;
  try {
    const response = await fetch(
      `/api/users/${userId}/todos`,
    );
    todosState.todos =
      (await response.json()) as Todo[];
    todosState.error = undefined;
  } catch (error) {
    todosState.error = error;
  } finally {
    todosState.isLoading = false;
  }
}

loadTodos('ada');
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

When two loads overlap, the Valtio version writes whichever response arrives last. `asyncPod` lets only the newest request write and discards the older response.

## What changes {#what-changes}

| Valtio | Rocket State |
| :-- | :-- |
| `proxy({...})` | `pod({...})` |
| Assigning a property, `state.user.name = 'Grace'` | `app$.user.name.set('Grace')` |
| `state.todos.push(todo)` | `app$.todos.push(todo)`; `.remove(predicate)` to take items out; `.set()` for anything else |
| `useSnapshot(state)` | `usePodValue(app$.user.name)`, `usePodValue(() => ...)`, or `<Satellite>` |
| A getter on the proxy | A computed pod, `pod(() => ...)` |
| `subscribe(state, callback)` | `app$.onChange(listener)` |
| `subscribeKey(state, 'user', callback)` | `app$.user.onChange(listener)` |
| `watch((get) => ...)` | `satellite()` (a function that re-runs when the pods it read change) |
| `snapshot(state)` | `.get()` or `.peek()`, which already return immutable values; `.snapshot()` for a deep copy |
| `proxyMap()`, `proxySet()` | A pod of a `Map` or a `Set`, once the app calls [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets): `users$.get(id)`, `users$.set(id, user)`, `tags$.add(tag)`, each key tracked on its own |
| `ref(object)` | `Date` and class instances are stored whole without wrapping |
| `devtools(state, { name })` | An `identify` label plus `rocketStateReduxDevTools.enable()` |

## What you gain {#what-you-gain}

- **Cached derived values.** A computed pod recalculates only when read after a change, and a value derived from two others that change together is worked out once. See [Derive state](/learn/state/derive#computed).
- **One way to read, inside and outside React.** `satellite()`, computed pods and components all subscribe to exactly the pods they read, with the same `.get()`: there is no `snap` for React and `state` for everything else.
- **Reset in one call.** `restorePods()` puts every shared pod back to its first value: between tests, and on log out. See [Reset the whole app](/learn/state/restore-pods#restorepods).
- **A row per entry.** A pod of a `Map` or a `Set` follows each key as `proxyMap()` and `proxySet()` do, and `<Satellite.Each>` gives it one row per entry: a change renders the row it touches, and the list around it stays still. See [Look things up by key](/learn/state/maps-and-sets#satellite-each).
- **React 16.8 through 19.** Valtio 2 lists React 18 or later as its peer dependency.

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **Writing by assignment.** In Valtio you write state as you write any object, getters included. Here [a write is a call](/why/trade-offs#writes), which is what lets it carry who made it; `splice` and `sort` become a `.set()` with a new array, and a getter becomes a computed pod beside the state. Recipe: [write to a draft](/recipes/state#draft-writes).
- **Tracking whatever is touched.** `useSnapshot(state)` follows whatever a component happens to read. Here a component says what it follows (a child pod, a selector, a `<Satellite>`, the entry of a `Map`). Recipe: [a component that follows whatever it reads](/recipes/structure#observer).
- **Time travel that rewrites the app.** Rocket State's tools [read your state and never write it](/why/trade-offs#read-only-tools), so a tool cannot leave the app in a state no code produced. Recipe: [undo, redo and time travel](/recipes/state#time-travel).
- **Years in production.** Valtio has them, and Rocket State is new. What stands in for age is [checked on every change](/from/#instead-of-age), and the two run in one app, so trying it costs one screen.

**When Valtio is still the better choice:** your team wants to write state by plain assignment.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to Valtio:

### Where to start {#start}

Pick a small proxy and turn it into a pod. Each assignment becomes a `.set()` on the matching child pod, and each `useSnapshot()` a `usePodValue()` on the fields the component shows, or a `<Satellite>` around the element that shows one.

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { useSnapshot } from 'valtio';
import { state } from './state';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export function Greeting() {
  const snap = useSnapshot(state); // still Valtio
  const name$ = useSyncedPod(snap.user.name); // a read-only pod, current in this render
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

A satellite writes a pod into the proxy. For a `user$` pod that has moved:

```ts
import { satellite } from 'rocket-state';
import { state } from './state'; // still Valtio
import { user$ } from './pods';

satellite(() => {
  state.user.name = user$.name.get();
});
```

### The rest, and the end {#rest}

| In Valtio | Becomes |
| :-- | :-- |
| Getters inside state | Computed pods, once their inputs are pods |
| `subscribe()`, `subscribeKey()`, `watch()` | `.onChange()` and `satellite()` |
| Async functions that write loading flags | `asyncPod()` |

When no component calls `useSnapshot()`, delete the proxies and the package.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
