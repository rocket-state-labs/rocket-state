---
title: Test your state
description: Start every test from clean state with one line, and test pods, satellites, computed pods, reducers, async pods and components.
---

# Test your state

<p class="lede">Pods are plain JavaScript objects that work in Node without React or a DOM. Add one line to your test setup and every test starts from the values your pods were created with.</p>

```ts
// vitest.setup.ts (Jest: jest.setup.ts)
import { afterEach } from 'vitest';
import { restorePods } from 'rocket-state';

afterEach(() => {
  restorePods();
});
```

Register the file as a setup file (`test.setupFiles` in Vitest, `setupFilesAfterEnv` in Jest), or put
the `afterEach` at the top of each test file.

A pod (a reactive value) created at module level lives as long as the module, so a value written
in one test would still be there in the next. `restorePods()` puts every pod that was written back
to its creation-time value, in one launch (a batch: many updates, one reaction). Pods that were never
written are not touched, so the call costs what the test changed, not what the app holds.

<TestIsolationDiagram />

Between test files there is nothing to do: Vitest and Jest give every test file its own copy of
your modules, so a pod written in one file is a fresh pod in the next. `restorePods()` is for the
tests inside one file (and for a runner set up to share modules, such as Vitest with
`isolate: false`).

## What `restorePods()` resets

| Resets | Leaves alone |
| :-- | :-- |
| Every module-level pod written since it was created or last restored | Pods created with `restorable: false` |
| Reducer pods, without dispatching and without running middleware | Pods owned by a component: `usePod`, `useReducerPod`, `useAsyncPod`, `useSyncedPod` |
| Async pods: back to the initial state and `initialArgs`, the request in flight told `reason.reset` | Computed pods: they follow their sources, so there is nothing to reset |
| Persisted pods, and it writes the initial value back to their storage | Satellites, `.onChange()` listeners and `liftoff()` waits: they keep running |

To reset a pod the bare call skips, list it: `restorePods({ only: [flags$] })`.

## Test state logic

```ts
// todos.ts
import { pod } from 'rocket-state';

export const todos$ = pod({ items: [] as Array<{ title: string; done: boolean }> });

export function addTodo(title: string): void {
  todos$.items.push({ title, done: false });
}
```

```ts
// todos.test.ts
import { describe, expect, it } from 'vitest';
import { addTodo, todos$ } from './todos';

describe('addTodo()', () => {
  it('appends an open todo', () => {
    addTodo('Write tests');

    expect(todos$.items.get()).toEqual([{ title: 'Write tests', done: false }]);
  });

  it('starts from an empty list in the next test', () => {
    expect(todos$.items.get()).toEqual([]);
  });
});
```

Reactions run synchronously when the write (or the outermost `launchPods()`) returns, so an
assertion can follow the write directly. There is no microtask to await.

## Test satellites and listeners

A satellite (a function that re-runs when the pods it read change) keeps running until it is
stopped, and `restorePods()` resets values, not wiring. One helper stops whatever a test starts:

```ts
// test/stopAfterTest.ts
import { afterEach } from 'vitest';

const stops: Array<() => void> = [];

/** Takes what satellite(), .onChange() or liftoff() returned; its first function runs after the test. */
export function stopAfterTest(controls: readonly [stop: () => void, startAgain: () => void]): void {
  stops.push(controls[0]);
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
});
```

```ts
import { expect, it, vi } from 'vitest';
import { satellite } from 'rocket-state';
import { stopAfterTest } from '../test/stopAfterTest';
import { addTodo, todos$ } from './todos';

it('runs once per change', () => {
  const reader = vi.fn();
  stopAfterTest(satellite(() => reader(todos$.items.get().length)));

  addTodo('One');

  expect(reader.mock.calls).toEqual([[0], [1]]); // the first run, then one for the change
});
```

All three return a pair whose first function stops: `satellite()` gives `[stop, start]`,
`.onChange()` `[unsubscribe, subscribe]`, and the callback form of `liftoff()` `[cancel, land]`.

## Test computed pods

Read the computed pod after writing its sources. It is lazy, so it calculates on that read:

```ts
import { expect, it } from 'vitest';
import { pod } from 'rocket-state';

const price$ = pod(10);
const quantity$ = pod(2);
const total$ = pod(() => price$.get() * quantity$.get());

it('follows its sources', () => {
  quantity$.set(3);

  expect(total$.get()).toBe(30);
});
```

There is nothing to reset: once `restorePods()` resets `price$` and `quantity$`, `total$` follows.

## Test reducers

A reducer is a pure function: test it directly. Then test the reducer pod's wiring once.

```ts
import { expect, it } from 'vitest';
import { reducerPod } from 'rocket-state/reducer';

type Action = { type: 'increment' } | { type: 'reset' };

function counterReducer(state: { count: number }, action: Action): { count: number } {
  return action.type === 'increment' ? { count: state.count + 1 } : { count: 0 };
}

const counter$ = reducerPod(counterReducer, { count: 0 });

it('increments', () => {
  expect(counterReducer({ count: 1 }, { type: 'increment' })).toEqual({ count: 2 });
});

it('applies dispatched actions', () => {
  counter$.dispatch((type) => ({ type: type.increment }));

  expect(counter$.count.get()).toBe(1);
});
```

## Test async pods

Give the async pod a fetcher you control and **await the promise from `.fetch()` or `.refetch()`**.
It never rejects; it resolves when the request settles or is cancelled. Then read `data` or `error`.

```ts
import { expect, it } from 'vitest';
import { asyncPod } from 'rocket-state/async';

const user$ = asyncPod(async (id: string) => {
  if (id === 'missing') throw new Error('Not found');
  return { id, name: 'Ada' };
});

it('stores the loaded user', async () => {
  await user$.fetch('user-1');

  expect(user$.data.get()).toEqual({ id: 'user-1', name: 'Ada' });
  expect(user$.isReady.get()).toBe(true);
});

it('stores the error', async () => {
  await user$.fetch('missing');

  expect(user$.error.get()).toEqual(new Error('Not found'));
  expect(user$.isLoading.get()).toBe(false);
});
```

A request still pending when `restorePods()` runs is discarded: the reset tells it `reason.reset`
and its late response is never written, so nothing leaks into the next test.

```ts
import { expect, it } from 'vitest';
import { restorePods } from 'rocket-state';
import { asyncPod, onCancel, type CancelReason } from 'rocket-state/async';

it('tells a pending request that the pod was reset', () => {
  const reasons: CancelReason[] = [];
  const slow$ = asyncPod((query: string) => {
    onCancel((reason) => reasons.push(reason));
    return new Promise<string>(() => {}); // never settles
  });

  void slow$.fetch('rocket');
  restorePods();

  expect(reasons).toHaveLength(1);
  expect(reasons[0].reset).toBe(true);
  expect(slow$.isLoading.get()).toBe(false);
});
```

`restorePods()` does not start a new fetch, even for a pod created with `initialArgs`.

## Test React components

Render with your usual tools, and wrap writes that re-render components in `act()`, as with any
external store. The sample uses React Testing Library (`@testing-library/react`, which you install
yourself); `react-dom`'s own `createRoot` and React's `act` work the same way:

```tsx
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

const count$ = pod(0);

it('re-renders the leaf that reads the pod', () => {
  render(
    <p>
      Count: <Satellite>{count$}</Satellite>
    </p>,
  );

  act(() => count$.set(5));

  expect(screen.getByText('5')).toBeTruthy();
});
```

Pods from `usePod()`, `useReducerPod()`, `useAsyncPod()` and `useSyncedPod()` belong to
their component: `restorePods()` skips them, and they are gone once the component unmounts.

::: warning Vitest: unmount after each test
React Testing Library unmounts what a test rendered only where it finds a global `afterEach`: in
Jest, and in Vitest with `globals: true`. Without that setting nothing is unmounted, and the
components of one test are still subscribed in the next. Add its `cleanup` to your setup file:
`afterEach(() => { cleanup(); restorePods(); })`.
:::

## Persisted pods

A persisted pod reads its storage when it is created and writes every change back, including the
reset done by `restorePods()`. Give tests an in-memory storage:

```ts
import type { StorageAdapter } from 'rocket-state';

export function createMemoryStorage(): StorageAdapter & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}
```

Pass it as `pod(value, { persist: persist({ key: 'settings', storage: createMemoryStorage() }) })`.

## Good to know

- `restorePods({ except: [...] })` in a test leaves the listed pods changed for the next test. Use
  the bare call in `afterEach`.
- A computed pod listed in `restorePods({ only })` is left as it is: reset the pods it reads.
- **Assert on values, not on pods.** `expect(count$.get()).toBe(1)`. A pod handed to `expect()`
  makes the runner print it when the assertion fails, and a pod has no end to print:
  [the runner overflows instead](/learn/practice/errors#pod-as-value). To check that two pods are
  the same pod, `expect(first$ === second$).toBe(true)`.
- **Let your agent watch a failing test.** A test process reports like any other: with
  `enable({ mcp: {} })` in the setup file and labels on the pods, a coding agent reads every change
  the test made and what woke each reaction. See
  [Let a coding agent see your state](/learn/practice/mcp#server).

<p class="next">Next <a href="/learn/practice/modules">Share state across modules</a></p>
