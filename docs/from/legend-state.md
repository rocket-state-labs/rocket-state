---
title: Coming from Legend-State
description: The same observables written in Legend-State and in Rocket State, what maps to what, and how to move one observable at a time.
---

# Coming from Legend-State

<FromGlance name="Legend-State" logo="legend">
<template #gain>

State your coding agent can read, with a name on each write you give one and on what it woke. And values that are copy-on-write by guarantee, so `React.memo` and history stacks compare them directly.

</template>
<template #trade>

The sync engine and its plugins. Rocket State persists, and leaves sync to the tool you already use for it.

</template>
<template #move>

The closest in design: `observable()` becomes `pod()`, and `.get()`, `.peek()` and `.set()` stay as they are. Much of the code changes only its import.

</template>
</FromGlance>

The samples use Legend-State v3 (`3.0.0-beta`), the version its documentation now teaches, and one small app: a user's name, a list of todos, a count of the todos left, and a request that loads todos from a server. On Legend-State 2, `computed()` replaces `observable(() => ...)` and `useSelector()` replaces `use$()`. The two libraries are close relatives: both expose every key of an object as its own reactive node, read with `.get()` and `.peek()`, and write with `.set()`.

## The same idea, side by side {#side-by-side}

### Define state and update it

<CodeCompare left="Legend-State" right="Rocket State">
<template #left>

```ts
import { observable } from '@legendapp/state';

export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

export const app$ = observable({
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

The code is almost the same. What differs is the write underneath: a Rocket State write never changes an object it handed out. It builds a new `user` object and a new root object and shares every untouched branch, so a changed value always has a new reference and an unchanged one keeps its own.

### Read it in a component

<CodeCompare left="Legend-State" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { Memo, use$ } from '@legendapp/state/react';
import { app$ } from './state';

export function UserName() {
  const name = use$(app$.user.name);
  return <span>{name}</span>;
}

// Updates the text without re-rendering Header
export function Header() {
  return (
    <h1>
      Hello, <Memo>{app$.user.name}</Memo>
    </h1>
  );
}
```

</template>
<template #right>

```tsx
import React from 'react';
import {
  Satellite,
  usePodValue,
} from 'rocket-state/react';
import { app$ } from './state';

export function UserName() {
  const name = usePodValue(app$.user.name);
  return <span>{name}</span>;
}

// Updates the text without re-rendering Header
export function Header() {
  return (
    <h1>
      Hello, <Satellite>{app$.user.name}</Satellite>
    </h1>
  );
}
```

</template>
</CodeCompare>

`<Satellite>` also takes a render function, `<Satellite>{() => ...}</Satellite>`, like Legend-State's `<Memo>`.

### Derive state

<CodeCompare left="Legend-State" right="Rocket State">
<template #left>

```ts
import { observable } from '@legendapp/state';
import { app$ } from './state';

export const remaining$ = observable(
  () =>
    app$.todos.get().filter((todo) => !todo.done)
      .length,
);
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

Both are lazy: nothing is calculated until something reads the value. A Rocket State computed pod is read-only and glitch-free: a value derived from two others that change together is calculated once. As in Legend-State, each field of a computed value is reactive on its own: `summary$.total.get()` tracks `total` and nothing else.

### Load data

<CodeCompare left="Legend-State" right="Rocket State" stack>
<template #left>

```ts
import {
  observable,
  syncState,
} from '@legendapp/state';
import type { Todo } from './state';

export const userId$ = observable('ada');

// Fetched when first read, again when userId$ changes
export const todos$ = observable<Todo[]>(() =>
  fetch(`/api/users/${userId$.get()}/todos`).then(
    (response) =>
      response.json() as Promise<Todo[]>,
  ),
);

// isLoaded and error
export const todosStatus$ = syncState(todos$);

userId$.set('grace');
```

</template>
<template #right>

```ts
import { asyncPod } from 'rocket-state/async';
import type { Todo } from './state';

// Fetched now, again on every .fetch() or .refetch()
export const todos$ = asyncPod(
  (userId: string) =>
    fetch(`/api/users/${userId}/todos`).then(
      (response) =>
        response.json() as Promise<Todo[]>,
    ),
  { initialArgs: ['ada'] },
);

// todos$.data, .error, .isLoading and .isReady are pods
todos$.fetch('grace');
```

</template>
</CodeCompare>

An async pod is driven by calls rather than by the pods its fetcher reads: `.fetch()` takes new arguments and remembers them, `.refetch()` repeats them, and `.cancel()` stops waiting. Only the newest request may write, so a slow, older response is discarded.

### Records by id in a Map {#maps-and-sets}

Legend-State v3 gives an observable `Map` the calls of a `Map`, and Rocket State takes the same ones. The line more is the switch, called once when the app starts.

<CodeCompare left="Legend-State" right="Rocket State">
<template #left>

```ts
import { observable } from '@legendapp/state';

export type User = {
  name: string;
  online: boolean;
};

export const users$ = observable(
  new Map<string, User>([
    ['u1', { name: 'Ada', online: true }],
  ]),
);

users$.get('u1').name.set('Ada Lovelace');
users$.set('u2', { name: 'Grace', online: false });
users$.delete('u2');
users$.size; // 1
```

</template>
<template #right>

```ts
import { pod } from 'rocket-state';
import {
  enableMapsAndSets,
} from 'rocket-state/collections/react';

enableMapsAndSets(); // once, at startup

export type User = {
  name: string;
  online: boolean;
};

export const users$ = pod(
  new Map<string, User>([
    ['u1', { name: 'Ada', online: true }],
  ]),
);

users$.get('u1').name.set('Ada Lovelace');
users$.set('u2', { name: 'Grace', online: false });
users$.delete('u2');
users$.size; // 1
```

</template>
</CodeCompare>

<CodeCompare left="Legend-State" right="Rocket State">
<template #left>

```tsx
import React from 'react';
import { For, Memo } from '@legendapp/state/react';
import { users$ } from './users';

export function UserList() {
  return (
    <ul>
      <For each={users$}>
        {(user$, id) => (
          <li title={id}>
            <Memo>{user$.name}</Memo>
          </li>
        )}
      </For>
    </ul>
  );
}
```

</template>
<template #right>

```tsx
import React from 'react';
import { Satellite } from 'rocket-state/react';
import { users$ } from './users';

export function UserList() {
  return (
    <ul>
      <Satellite.Each pod={users$}>
        {(user$, id) => (
          <li title={id}>
            <Satellite>{user$.name}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

</template>
</CodeCompare>

The switch is a call of its own so that an app that keeps no `Map` in a pod ships none of its code. The React form, from `rocket-state/collections/react`, also brings the rows of `<Satellite.Each>`. Past the switch, the same calls do a little more:

- **`has()` and the iterators are tracked.** A component that shows `selected$.has(id)` renders again when `id` is added or taken out, and only then; one that loops over `users$.values()` renders again at any change.
- **A write makes a new `Map`.** The `Map` you gave the pod, and the one a component read, never change, so `onChange` is handed the `Map` before as the previous value and `React.memo` compares the two directly.
- **A `Set` has rows too.** `<Satellite.Each pod={tags$}>` renders one row per member. Every entry of a `Map` has its row as well, a falsy value (`''`, `0`) or an object key included.
- **A new order is shown.** A `Map` replaced by one in another order moves its rows into that order, and renders none of them.

## What changes {#what-changes}

| Legend-State | Rocket State |
| :-- | :-- |
| `observable(value)` | `pod(value)` |
| `observable(() => ...)`, `computed()` in v2 | A computed pod, `pod(() => ...)` |
| `.get()`, `.peek()`, `.set()` | The same |
| `.onChange(callback)` | `.onChange(listener)`; the listener receives `(value, previousValue)` |
| `observe()` | `satellite()` (a function that re-runs when the pods it read change) |
| `when()` | `liftoff()` (wait until something is true, then run once) |
| `batch()`, `beginBatch()` / `endBatch()` | `launchPods(() => ...)` (a launch: many updates, one reaction) |
| Array methods (`push`, `splice`, `sort`, ...) | `.push()` and `.remove(predicate)`; anything else is a `.set()` with a new array |
| `.delete()` | `.set()` with a value that leaves the key out |
| `use$()`, `useSelector()`, `observer()` | `usePodValue()` |
| `<Memo>` | `<Satellite>` |
| `<For each={list$}>` | `<Satellite.Each pod={list$}>` |
| An observable `Map` or `Set`: `get(key)`, `set(key, value)`, `delete()`, `clear()`, `add()`, `has()`, `size` | The same calls on a pod, once the app calls [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets) |
| `map$.assign(entries)` | `map$.set((previous) => new Map([...previous, ...entries]))` |
| `useObservable()` | `usePod()` |
| `useObserve()`, `useObserveEffect()` | `useSatellite()` |
| `syncObservable()` with a persist plugin | The `persist` option of `pod()`, `persist({ key, storage })`, with any `localStorage`-shaped storage |
| An async observable, `synced({ get })` | `asyncPod()` |

## What you gain {#what-you-gain}

- **A coding agent that sees the state.** `npx rocket-state mcp` shows an agent every labelled change, the origin you give it and which reactions it woke, while it drives the app. See [Give your agent your state](/agent/).
- **Copy-on-write values, guaranteed.** A pod never changes a value it handed out. A changed value always has a new reference and an unchanged one keeps its reference, so `React.memo`, `useMemo` dependencies and history stacks compare values directly. See [Reach into objects](/learn/state/objects#child-pods).
- **A written rule for list items.** When an item is removed or inserted, the pods of the other items move with their items and are told nothing, so rows keep their pod and do not render. The rule is on [Work with lists](/learn/state/lists#remove), and random sequences of writes are run against it on every change.
- **Requests, reducers and reset, in the box.** `asyncPod()` remembers its arguments and cancels with any library; `reducerPod()` adds a reducer and writes only the leaves it changed; `restorePods()` resets every shared pod in one call.
- **React 16.8 through 19**, with the classic JSX runtime and no access to React internals. See [React 16.8 to 19](/why/react-compatibility).

Speed and size are measured against both Legend-State 2 and v3.

**And what every app gains:** one element rendering where a component did, a coding agent that reads your state, requests that cannot arrive out of order, React 16.8 to 19. [The whole list](/from/#everyone), and the measurements: [Speed](/why/speed), [Bundle size](/why/bundle-size).

## What you trade, and the way round it {#what-you-give-up}

- **The sync system.** Legend-State has a sync and persistence engine with plugins for local stores and back ends, with retries and offline changes. Rocket State has one `persist()` call with a small storage interface, and keeps to state: it works beside whichever sync or data layer you choose. Recipes: [stored state across releases](/recipes/structure#versioned-storage), [optimistic updates](/recipes/data#optimistic-update).
- **Two-way computeds and links.** A computed pod is read-only, so a value has one place it is written. Recipe: [a derived value you can write](/recipes/state#two-way-computed).
- **Array methods and history helpers.** A list pod has `.push()` and `.remove()`, and everything else is a `.set()` with ordinary array code. Recipes: [write to a draft](/recipes/state#draft-writes), [undo, redo and time travel](/recipes/state#time-travel).
- **Reactive components.** `<Show>`, `<Switch>`, reactive props and the Babel plugin are covered by `<Satellite>` with a render function. Recipe: [`<Show>` and `<Switch>`](/recipes/structure#reactive-components).
- **Years in production.** Legend-State has them, and Rocket State is new. What stands in for age is [checked on every change](/from/#instead-of-age), and the two run in one app, so trying it costs one screen.

**When Legend-State is still the better choice:** your app relies on its sync engine or its persistence plugins (offline-first, Supabase, Keel), or on writable computeds.

## Moving over {#moving-over}

Both run in the same app, and you move one screen at a time. [The walkthrough](/from/#walkthrough) is the same whatever you come from: install, bridge, move a screen, test it, remove what is left. What is particular to Legend-State:

### Where to start {#start}

Much of the code changes only in its import and constructor: `observable(...)` becomes `pod(...)`, and `.get()`, `.peek()` and `.set()` stay. Array methods other than `push` become `.remove()` or a `.set()`. A `Map` or a `Set` keeps its calls once `enableMapsAndSets()` is called at startup; an entry is reached with `get(key)`, never by name (`users$.u1` is no pod).

### Bridge in {#bridge-in}

```tsx
import React from 'react';
import { use$ } from '@legendapp/state/react';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';
import { settings$ } from './legend-state'; // still Legend-State

export function ThemeLabel() {
  const theme = use$(settings$.theme);
  const theme$ = useSyncedPod(theme); // a read-only pod, current in this render
  return <Label theme$={theme$} />;
}

const Label = React.memo(function Label({ theme$ }: { theme$: ReadonlyPod<string> }) {
  // Renders once: theme$ is the same pod on every render of ThemeLabel
  return (
    <span>
      Theme: <Satellite>{theme$}</Satellite>
    </span>
  );
});
```

### Bridge back {#bridge-back}

Outside React, each library's reaction writes into the other:

```ts
import { observe } from '@legendapp/state';
import { satellite } from 'rocket-state';
import { settings$ } from './legend-state'; // still Legend-State
import { theme$, user$ } from './state';

// An observable into a pod
observe(() => {
  theme$.set(settings$.theme.get());
});

// A pod into an observable
satellite(() => {
  settings$.userName.set(user$.name.get());
});
```

### The rest, and the end {#rest}

| In Legend-State | Becomes |
| :-- | :-- |
| Computed observables | Computed pods, once their inputs are pods |
| `observe()` | `satellite()` |
| `when()` | `liftoff()` |
| `batch()` | `launchPods()` |
| Async observables | `asyncPod()` |

When no component imports an observable, remove the package and any sync configuration.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
