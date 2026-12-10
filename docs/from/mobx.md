---
title: Coming from MobX
description: The same store written in MobX and in Rocket State, what maps to what, and how to move one store at a time.
---

# Coming from MobX

<FromGlance name="MobX" logo="mobx">
<template #gain>

Plain immutable values: `.get()` returns an ordinary object, so `React.memo` and equality checks work on it with no `toJS()`. And no `observer()` to remember on every component that reads a store.

</template>
<template #trade>

Writing state by assignment, and stores as classes. A recipe gives each back where you want it.

</template>
<template #move>

One store at a time. Neither library needs a provider, and the reactive model is the one you know.

</template>
</FromGlance>

The samples use MobX 7 with `mobx-react-lite` 5 and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server. The two libraries share the core model: reads are tracked automatically, derived values are cached, and reactions re-run when what they read changes. The differences are mutable objects versus immutable values, and how components subscribe.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="MobX" right="Rocket State">
<template #left>

```ts
import { makeAutoObservable } from 'mobx';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

class AppStore {
  user = { name: 'Ada' };
  todos: Todo[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  rename(name: string) {
    this.user.name = name;
  }

  addTodo(todo: Todo) {
    this.todos.push(todo);
  }
}

export const appStore = new AppStore();

appStore.rename('Grace');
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

Every key of a pod is its own child pod, much like every property of a MobX observable is observable. The difference is the write: a MobX assignment changes the object in place, while `.set()` produces a new `user` object and a new root object and shares everything else. `app$.get()` before and after the rename are two different objects.

### Read it in a component

<CodeCompare left="MobX" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { observer } from 'mobx-react-lite';
import { appStore } from './store';

export const UserName = observer(
  function UserName() {
    return <span>{appStore.user.name}</span>;
  },
);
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

Both re-render `UserName` only when the name changes. MobX tracks everything the component reads during render; Rocket State subscribes to what you pass to `usePodValue()`, or to what a `<Satellite>` reads.

### Derive state

<CodeCompare left="MobX" right="Rocket State">
<template #left>

```ts
import { makeAutoObservable } from 'mobx';
import type { Todo } from './store';

class AppStore {
  user = { name: 'Ada' };
  todos: Todo[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  // A getter becomes a computed value
  get remaining() {
    return this.todos.filter((todo) => !todo.done)
      .length;
  }
}
```

</template>
<template #right>

```ts
import { pod } from 'rocket-state';
import { app$ } from './state';

// A function becomes a computed pod
export const remaining$ = pod(
  () =>
    app$.todos.get().filter((todo) => !todo.done)
      .length,
);
```

</template>
</CodeCompare>

Both are lazy, cached and glitch-free: they recalculate only when an input changed, and only while something uses them.

### Load data

<CodeCompare left="MobX" right="Rocket State" stack>
<template #left>

```ts
import { makeAutoObservable } from 'mobx';
import type { Todo } from './store';

class TodosStore {
  todos: Todo[] = [];
  isLoading = false;
  error: unknown = undefined;

  constructor() {
    makeAutoObservable(this); // generator methods become flows
  }

  *load(userId: string) {
    this.isLoading = true;
    try {
      const response: Response = yield fetch(
        `/api/users/${userId}/todos`,
      );
      const todos: Todo[] = yield response.json();
      this.todos = todos;
      this.error = undefined;
    } catch (error) {
      this.error = error;
    } finally {
      this.isLoading = false;
    }
  }
}

export const todosStore = new TodosStore();
todosStore.load('ada');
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

When two loads overlap, both flows above write their result, so the one that finishes last wins. `asyncPod` lets only the newest request write and discards the older response.

## What changes {#what-changes}

| MobX | Rocket State |
| :-- | :-- |
| A class with `makeAutoObservable(this)`, or `observable({...})` | `pod({...})` plus module functions |
| Assigning a property, `store.user.name = 'Grace'` | `app$.user.name.set('Grace')` |
| `observer(Component)` | `usePodValue()` in any component, or `<Satellite>` around the part that changes |
| A `computed` getter | A computed pod, `pod(() => ...)` |
| `autorun()` | `satellite()` (a function that re-runs when the pods it read change) |
| `reaction(expression, effect)` | `.onChange()` on the pod, or a satellite that reads its inputs with `.get()` and everything else with `.peek()` |
| `when()` | `liftoff()` (wait until something is true, then run once) |
| An `action` or `runInAction()` batch | `launchPods()` (a launch: many updates, one reaction). Every single write is already one launch |
| `flow` or async actions | `asyncPod()` |
| `observable.map`, `observable.set` | A pod of a `Map` or a `Set`, once the app calls [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets): `users$.get(id)` is the pod of one entry, and `has`, `size`, `set`, `add`, `delete` are tracked or written per key |
| `useLocalObservable()` | `usePod()` |
| `toJS()` | `.get()` already returns plain values; `.snapshot()` returns a deep copy |

## What you gain {#what-you-gain}

- **Plain, immutable values.** `.get()` returns a plain object or array. A changed value always has a new reference and an unchanged one keeps its reference, so `React.memo`, `useMemo` dependencies and equality checks work on the values directly, and state serializes, snapshots and resets with no `toJS()`.
- **No component wrapper.** Any function component reads state with `usePodValue()`, and one element can read it in a `<Satellite>`; there is no `observer()` to forget on a component that reads a store.
- **Reset in one call.** `restorePods()` puts every shared pod back to its first value: between tests, and on log out. See [Reset the whole app](/learn/state/restore-pods#restorepods).
- **Collections that stay values.** A pod of a `Map` tracks each key as `observable.map` does, and every write still makes a new `Map`, so the one a component read never changes under it. `<Satellite.Each>` renders one row per entry, and only the row that changed. See [Look things up by key](/learn/state/maps-and-sets).
- **React 16.8 through 19.** `mobx-react-lite` 5 lists React 18 or later as its peer dependency.

Derived values need no relearning: a MobX `computed` is cached while something observes it, and a computed pod is cached the same way, lazy and glitch-free.

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **Classes and decorators.** A MobX store can be a class with methods, private fields and decorators. Here state is plain data and behaviour is functions beside it; a class instance you store is [kept whole](/learn/state/hold-a-value#atomic-values) and replaced with `.set()`. Recipe: [a store as a class](/recipes/state#class-store).
- **Writing by assignment.** `store.todos[0].done = true` becomes `app$.todos[0].done.set(true)`: [a write is a call](/why/trade-offs#writes), so it can carry who made it. `splice` and `sort` become a `.set()` with a new array. Recipe: [write to a draft](/recipes/state#draft-writes).
- **Tracking whatever a render touches.** An `observer` component follows every observable it reads. Here a component says what it follows, with `usePodValue()` or a `<Satellite>`, which is what keeps a render from subscribing to more than it shows. Recipe: [a component that follows whatever it reads](/recipes/structure#observer).
- **Time travel that rewrites the app.** Rocket State's tools [read your state and never write it](/why/trade-offs#read-only-tools), so a tool cannot leave the app in a state no code produced. Recipe: [undo, redo and time travel](/recipes/state#time-travel).
- **Years in production.** MobX has them, and Rocket State is new. What stands in for age is [checked on every change](/from/#instead-of-age), and the two run in one app, so trying it costs one screen. (`mobx-state-tree` and `mobx-utils` have no counterpart.)

**When MobX is still the better choice:** your domain model is a graph of classes with behavior, you rely on decorators or `mobx-state-tree`, or your team prefers writing state by assignment.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to MobX:

### Where to start {#start}

Pick a store with plain data and few methods. Its fields become one pod and its methods functions. Components that read it switch to `usePodValue()` and no longer need `observer()` for that store.

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { observer } from 'mobx-react-lite';
import { appStore } from './store';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

export const Greeting = observer(function Greeting() {
  // still MobX: observer() follows appStore.user.name
  const name$ = useSyncedPod(appStore.user.name); // a read-only pod, current in this render
  return <Banner name$={name$} />;
});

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

Outside React, each library's reaction writes into the other. Use one per value: a value has one owner at a time.

```ts
import { reaction, runInAction } from 'mobx';
import { pod, satellite } from 'rocket-state';
import { appStore } from './store'; // still MobX

// The name still lives in MobX: a pod that follows it
export const name$ = pod(appStore.user.name);
reaction(
  () => appStore.user.name,
  (name) => name$.set(name),
);

// The todos have moved to a pod: MobX is handed each new list
export const todos$ = pod(appStore.todos.slice());
satellite(() => {
  const todos = todos$.get();
  runInAction(() => {
    appStore.todos = [...todos];
  });
});
```

### The rest, and the end {#rest}

| In MobX | Becomes |
| :-- | :-- |
| `computed` getters | Computed pods, once their inputs are pods |
| `autorun()` and `reaction()` | `satellite()` or `.onChange()` |
| `when()` | `liftoff()` |
| Flows | `asyncPod()` |

When no component is wrapped in `observer()` for a MobX store, delete the stores and the packages.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
