---
title: Read state in a component
description: Read a pod or a value derived from pods in a component, and re-render only when that value changes.
---

# Read state in a component

<p class="lede">Read any piece of state in a component with one hook. The component re-renders when the value it read changes, and at no other time.</p>

Run a line: a piece of the panel flashes when React renders it, and the number counts its renders. Every piece reads its own field, so one write renders one piece.

<LiveStage chapter="proof" />

The hook is built on React's `useSyncExternalStore`, so there is [no tearing](#guarantees) under concurrent rendering, and it is tested on React 16.8, 17, 18 and 19.

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const app$ = pod({ selected: 1, theme: 'dark', count: 0, user: { name: 'Ada', age: 36 } });

export function ThemeLabel() {
  const theme = usePodValue(app$.theme); // string
  return <span>Theme: {theme}</span>;
}

// Re-renders nothing above: ThemeLabel did not read count
app$.count.set(5);

// Re-renders ThemeLabel
app$.theme.set('light');
```

A **pod** is a reactive value. `app$` holds an object, and every key of it is a pod too (`app$.theme`, `app$.count`). A component that reads `app$.theme` is told about changes to `theme` only.

## Which hook to use {#which-hook}

The React entry is nine names. This is the whole map; each has its page.

| You want | Use |
| :-- | :-- |
| A pod's value in this component's logic | [`usePodValue(pod$)`](#usepodvalue), this page |
| A value on screen, without re-rendering this component | [`<Satellite>{pod$}</Satellite>`](/learn/react/satellite#satellite) |
| One row per item of a list | [`<Satellite.Each pod={list$}>`](/learn/react/lists#satellite-each) |
| State owned by this component instance | [`usePod(initialValue)`](/learn/react/local-state#usepod) |
| A value this component's code needs and nothing renders, like `useRef` | [`useRefPod(initialValue)`](/learn/react/ref-pod#userefpod) |
| A side effect that follows pods while this component is mounted | [`useSatellite(effect)`](/learn/react/use-satellite#usesatellite) |
| A prop, `useState` value or another library's hook as a pod | [`useSyncedPod(value)`](/learn/react/synced-pod#usesyncedpod) |
| A request owned by this component instance | [`useAsyncPod(fetcher)`](/learn/async/fetch-data#useasyncpod) |
| Reducer-driven state owned by this component instance | [`useReducerPod(reducer, initialState)`](/learn/actions/reducers#usereducerpod) |

State and effects that belong to the whole app need no hook: [`pod()`](/learn/state/hold-a-value#pod) and [`satellite()`](/learn/state/react-to-changes#satellite) at module level.

## `usePodValue()` {#usepodvalue}

```ts
usePodValue(source)
usePodValue(source, isEqual)
usePodValue(source, { isEqual, identify })
```

`source` is either a pod or a selector function. The hook returns the current value.

### With a pod

Pass any pod: a root pod, a child pod, a computed pod, a `.readonly()` view, or a field of a reducer or async pod. The component re-renders when that pod's value changes.

```tsx
const user = usePodValue(app$.user); // the plain object
```

For an object pod you get the plain object back. Pods never change an object they handed out: a change anywhere inside `user` gives `user` a new reference, and a change somewhere else keeps the old one. So `usePodValue(app$.user)` re-renders when anything inside `user` changes, and not when `app$.theme` changes.

### With a selector

Pass a function to compute something from one or more pods. The component re-renders only when the function's **result** changes (compared with `Object.is`), not every time a pod it read changes:

```tsx
export function Row({ id }: { id: number }) {
  // Re-renders only when this row becomes selected or unselected,
  // not every time the selection moves between two other rows
  const isSelected = usePodValue(() => app$.selected.get() === id);
  return <tr className={isSelected ? 'danger' : ''}>{/* ... */}</tr>;
}
```

The selector tracks what it reads, the same way a satellite does:

- Every pod read with `.get()` is a dependency. Pods it stops reading are dropped.
- A `.peek()` reads without subscribing.
- It may close over props and state. An inline selector is a new function on each render, so it runs again on each render and always sees current props.

```tsx
const summary = usePodValue(() => ({
  theme: app$.theme.get(), // tracked
  count: app$.count.peek(), // read, but a change to count does not re-render
}));
```

Several writes inside one [launch](/learn/state/launch-pods#launchpods) (a batch: many updates, one reaction) produce one re-render.

### What it guarantees {#guarantees}

- **No tearing** under concurrent rendering: every component in one render sees the same value.
- **StrictMode safety**: double renders and double mounts leave exactly one live subscription, and unmounting removes every subscription.
- **No missed updates**: a change made between render and subscription (in a child's effect, for example) is picked up when the hook subscribes.
- **A selector that throws is run again on the next read.** The value from before the failure is never handed to React. If the component stays mounted, the error is thrown during React's render, where an error boundary can catch it; if the component is being unmounted in the same update (a row whose data was just removed, say), nothing is thrown.

These come from `useSyncExternalStore`, React's own API for outside stores. React 18 and 19 have it built in, and that one is used. React 16.8 and 17 render in one go and have no such API: there Rocket State does the same job with a few lines of its own.

## `isEqual` {#isequal}

A selector that returns a new object or array has a new reference every time it runs, so the component would re-render whenever any pod it read changes. An equality function compares results by content instead:

```tsx
export function SelectableRow({ id }: { id: number }) {
  const selection = usePodValue(
    () => ({ isSelected: app$.selected.get() === id, theme: app$.theme.get() }),
    (next, previous) => next.isSelected === previous.isSelected && next.theme === previous.theme,
  );
  return <tr className={selection.isSelected ? selection.theme : ''}>{/* ... */}</tr>;
}
```

The options form does the same and also takes a DevTools label:

```tsx
const selection = usePodValue(
  () => ({ isSelected: app$.selected.get() === id, theme: app$.theme.get() }),
  {
    isEqual: (next, previous) => next.isSelected === previous.isSelected && next.theme === previous.theme,
    identify: 'Row selection',
  },
);
```

When `isEqual` says "equal", `usePodValue()` keeps returning the **previous** object. The reference stays stable across renders, also across a render React never commits (a transition that suspends with another selector, then is cancelled), so it is safe in dependency arrays and as a prop to a memoized child.

`isEqual` and a pod's [`shouldUpdate`](/learn/state/should-update#shouldupdate) each answer the question their name asks, so `true` means opposite things:

| | Returns `true` means | Used by |
| :-- | :-- | :-- |
| `isEqual(next, previous)` | Same value, skip the re-render | `usePodValue()` |
| `shouldUpdate(next, previous)` | Different value, apply the update | `pod()`, `usePod()`, `useSyncedPod()` |

With `identify`, each change of the hook's value has a name your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#identify) see: `usePodValue/Row selection`, with the pods that triggered it. The name is the one of the render on screen: a render that proposes another and is never committed changes nothing in the reports.

## `usePodValue()` or `<Satellite>`

Use `usePodValue()` when the component's own logic needs the value. When the value only appears in a small part of the output, [`<Satellite>`](/learn/react/satellite#satellite) re-renders just that part and leaves the component alone. The next page compares the two side by side.

## Good to know

- Do not mutate the object `usePodValue()` returns. It is the stored value itself. Write through the pod: `app$.user.name.set('Ada')`.
- An inline selector runs on every render of its component. Keep it cheap, or move expensive work into a [computed pod](/learn/state/derive#computed) and read that: `usePodValue(sortedTodos$)`.
- `usePodValue()` follows the rules of hooks. Inside a `<Satellite>` render function, read with `.get()` instead.
- **Reading a pod with `.get()` in the body of a component does not subscribe the component.** It returns the current value and nothing more, so the component will not re-render when the pod changes. In a component, read with `usePodValue()` or inside a `<Satellite>`. With the [React Compiler](/why/react-compatibility#react-compiler) the value read this way can stay at its first value for good.
- On a server and in the browser alike, `usePodValue()` renders what the pod holds at that moment.

<p class="next">Next <a href="/learn/react/satellite">Re-render one piece of a component</a></p>
