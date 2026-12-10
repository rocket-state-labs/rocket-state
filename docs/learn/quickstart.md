---
title: Build something in 5 minutes
description: Build a small todo list with a pod, a derived count, a side effect and React components that re-render only where something changed.
---

# Build something in 5 minutes

<p class="lede">You will build a todo list in six small files: hold state, derive a value from it, run code when it changes, and render it so that ticking one todo renders one checkbox.</p>

This is it, running. Run a line, or let the page run them: a piece flashes when React renders it.

<LiveStage demo="quickstart" :lines="6" />

| You do | What React renders |
| :-- | :-- |
| Tick the first checkbox | That row's checkbox, and `Header` (the open count changed) |
| `todos$[0].title.set('Ship it')` | That row's title. `Header` does not: the open count is what it was |
| **Add** | One new row, and `Header`. The rows already there do not |
| **Clear done** | The finished rows leave. The rows that stay do not render, and neither does `Header` |
| **Finish all** | One checkbox per open todo, and `Header` once, however many todos there were |

`TodoApp` itself is rendered once, when it mounts. Nothing in the list asks for a selector, a `memo` or a dependency array.

## Start a project

Any React project will do. For a new one:

```sh
pnpm create vite my-todos --template react-ts
cd my-todos
pnpm add rocket-state
```

The six files below go in `src/`.

## 1. Hold the state

A **pod** is a reactive value. Create one with `pod()`, read it with `.get()`. Pod names end in `$` by convention.

```ts
// todos.ts
import { pod } from 'rocket-state';

export interface Todo {
  id: number;
  title: string;
  done: boolean;
}

export const todos$ = pod<Todo[]>([
  { id: 1, title: 'Read the docs', done: false },
  { id: 2, title: 'Install Rocket State', done: true },
  { id: 3, title: 'Build a todo list', done: false },
]);

todos$.get(); // the whole list
todos$[0].title.get(); // 'Read the docs'
```

Every key of an object or array is a pod too. `todos$[0].title` is a pod for one title, and only code that read that title hears about changes to it.

## 2. Change it

`.set()` takes a new value or a function of the previous one. Lists also have `.push()` and `.remove()`.

```ts
// actions.ts
import { launchPods } from 'rocket-state';
import { todos$ } from './todos';

let nextId = 4;

export function addTodo(title: string): void {
  todos$.push({ id: nextId++, title, done: false });
}

export function clearDone(): void {
  todos$.remove((todo) => todo.done);
}

export function finishAll(): void {
  launchPods(() => {
    todos$.peek().forEach((_todo, index) => todos$[index].done.set(true));
  });
}
```

- **You never mutate the array yourself.** Each update builds a new array and a new object for the todo that changed; every other todo keeps its reference.
- **`launchPods()` groups writes.** A **launch** is a batch: however many pods are written inside it, everything that reads them reacts once, when it completes. `finishAll()` writes every todo, and `Header` renders once.

## 3. Derive a value

Pass a function to `pod()` and you get a computed pod: a read-only value worked out from other pods. It runs when first read and again only after a pod it read changes.

```ts
// derived.ts
import { pod } from 'rocket-state';
import { todos$ } from './todos';

export const openCount$ = pod(() => todos$.get().filter((todo) => !todo.done).length);
```

## 4. Run code when it changes

A **satellite** is a function that re-runs when the pods it read change. There is no dependency array: it remembers what it read.

```ts
// title.ts
import { satellite } from 'rocket-state';
import { openCount$ } from './derived';

export const [stopTitle, startTitle] = satellite(() => {
  document.title = `${openCount$.get()} open todos`;
});
```

It runs once now and again each time the open count changes. `stopTitle()` stops it and `startTitle()` starts it again. (`document.title` is the browser's; the satellite itself runs anywhere, Node included.)

## 5. Render it

`usePodValue()` reads a pod in a component and re-renders that component when the value changes. `<Satellite>` goes further: it re-renders only itself. `<Satellite.Each>` renders one row per item and hands each row the item's pod.

```tsx
// TodoApp.tsx
import React from 'react';
import { usePodValue, Satellite } from 'rocket-state/react';
import { todos$ } from './todos';
import { openCount$ } from './derived';
import { addTodo, clearDone, finishAll } from './actions';

function Header() {
  const openCount = usePodValue(openCount$);
  return <h1>{openCount} open</h1>;
}

export function TodoApp() {
  return (
    <main>
      <Header />
      <button onClick={() => addTodo('New todo')}>Add</button>
      <button onClick={clearDone}>Clear done</button>
      <button onClick={finishAll}>Finish all</button>
      <ul>
        <Satellite.Each pod={todos$}>
          {(todo$) => (
            <li>
              <Satellite>
                {() => (
                  <input
                    type="checkbox"
                    checked={todo$.done.get()}
                    onChange={() => todo$.done.set((done) => !done)}
                  />
                )}
              </Satellite>
              <Satellite>{todo$.title}</Satellite>
            </li>
          )}
        </Satellite.Each>
      </ul>
    </main>
  );
}
```

That is the app at the top of this page. Rows that keep local state through a reorder can be keyed by id with [`keyExtractor`](/learn/react/lists#keyextractor).

## 6. Put it on the page

Mount it like any React component. There is no provider to wrap it in. Importing `title.ts` starts the satellite from step 4.

```tsx
// main.tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TodoApp } from './TodoApp';
import './title';

createRoot(document.getElementById('root')!).render(<TodoApp />);
```

## 7. Let your agent see it

Give the state a name, and turn reporting on. Your coding agent can then read what the list holds and what each click did, and so can Redux DevTools.

```ts
// todos.ts: a label on the pod
export const todos$ = pod<Todo[]>([/* ... */], { identify: 'Todos' });
```

```ts
// main.tsx: before the app renders, in development only
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (import.meta.env.DEV) {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

The line under the panel at the top of this page ("Reported") is what they receive. [Let a coding agent see your state](/learn/practice/mcp) connects the agent in one command.

## What you used

| Word | What it is | Where to read more |
| :-- | :-- | :-- |
| Pod | A reactive value | [Hold a value](/learn/state/hold-a-value) |
| Computed pod | A value derived from other pods | [Derive state](/learn/state/derive) |
| Satellite | A function that re-runs when the pods it read change | [Run code when state changes](/learn/state/react-to-changes) |
| Launch | A batch: many updates, one reaction | [Update many things, react once](/learn/state/launch-pods) |
| `usePodValue()`, `<Satellite>` | Reading pods in React | [Read state in a component](/learn/react/use-pod-value) |
| `identify`, `enable({ mcp })` | Showing your agent what the state does | [Let a coding agent see your state](/learn/practice/mcp) |

<p class="next">Next <a href="/learn/how-it-works">How it works, in one picture</a></p>
