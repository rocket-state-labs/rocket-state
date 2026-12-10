---
title: Bring props and other hooks into pods
description: Mirror a prop, useState value or another library's hook into a read-only pod, updated in the same render with no delay.
---

# Bring props and other hooks into pods

<p class="lede">Some values are owned by React and cannot move into a pod: a prop, a <code>useState</code> value, the result of another library's hook. Mirror one into a pod and the rest of your tree reads it like any other pod, already up to date in the same render.</p>

```tsx
import React from 'react';
import { Satellite, useSyncedPod } from 'rocket-state/react';

// A hook from a library you do not control
declare function useFlag(key: string): boolean;
declare function NewProfile(): React.ReactElement;
declare function OldProfile(): React.ReactElement;

export function Profile() {
  const isNewProfile = useFlag('new-profile'); // ordinary React state
  const isNewProfile$ = useSyncedPod(isNewProfile); // ReadonlyPod<boolean>, current in this render
  return <Satellite>{() => (isNewProfile$.get() ? <NewProfile /> : <OldProfile />)}</Satellite>;
}
```

It is how an app moves to pods one screen at a time: what React still owns arrives as a pod, and everything under it reads pods. A prop, a pod derived from it and a pod the component owns, in one component:

<LiveStage chapter="bring" />

## `useSyncedPod()` {#usesyncedpod}

```ts
useSyncedPod(value)
useSyncedPod(value, shouldUpdate)
useSyncedPod(value, { shouldUpdate, identify })
```

A **pod** is a reactive value. `useSyncedPod()` returns a read-only pod that always holds `value`.

### No delay

The usual way to copy React state into a store is an effect: render with the old store value, update the store, render again. For one render the store disagrees with the value it mirrors.

`useSyncedPod()` updates the pod **during the render that received the new value**:

```tsx
function Profile() {
  const isNewProfile = useFlag('new-profile');
  const isNewProfile$ = useSyncedPod(isNewProfile);
  isNewProfile$.peek() === isNewProfile; // true, in every render
  // ...
}
```

<SyncTimeline />

| Who reads the pod | When it sees the new value | Renders for the change |
| :-- | :-- | :-- |
| The component calling `useSyncedPod()` | The same render | 1 |
| A child rendered in that pass (`usePodValue`, `<Satellite>`) | The same render | 1 |
| A memoized child, or a component elsewhere in the tree | The same commit, before the browser paints | 1 |
| A component that rendered earlier in that pass | Corrected in the same commit, before paint | 2 |
| `satellite()`, `useSatellite()`, `.onChange()` | In the commit, before any passive effect | (not a render) |

No frame ever shows the value and its pod disagreeing.

### Why reactions wait for the commit

React does not allow one component to make another re-render while it is rendering, and a render is not the place for side effects. So the update happens in two steps:

1. **During render** the pod, and every computed pod that depends on it, takes the new value. Reads are current immediately.
2. **In the commit**, in a layout effect, the subscribers that were woken are released: other components are told to re-render, and satellites and `onChange` listeners run. React processes those re-renders synchronously, before paint. Every `useSatellite()`, `useReducerPod()` and `useAsyncPod()` of that commit already calls the function of the render being committed, wherever it sits in the tree (React 18 and later).

If the render that updated the pod is thrown away before it commits (a transition that is replaced, an error boundary that catches a failure below, the component unmounting), its value goes with it: the next render that commits, or the unmount, puts the pod back to the value React last committed. Nobody is told of the value that was never on screen, and nobody who last saw the committed value is woken at all. What was worked out from it in between goes too: a computed pod and a `usePodValue()` selection hold what they held before, so a comparator that keeps the newest revision is never left holding one that was never committed, and an equal selection keeps its reference.

### Options

The second argument is a comparator or an options object. A comparator that returns `false` keeps the pod as it is, so compare everything a reader may show: one that looks at `user.id` alone would leave a new name unmirrored.

```tsx
import React from 'react';
import { useSyncedPod } from 'rocket-state/react';

interface User {
  id: string;
  name: string;
}
interface Filters {
  query: string;
  tags: string[];
}
declare function isDeepEqual(left: unknown, right: unknown): boolean;

export function Screen({ user, filters, isNewProfile }: { user: User; filters: Filters; isNewProfile: boolean }) {
  // A comparator: return true to apply the new value.
  // A parent that builds a new, equal object on every render then changes nothing.
  const user$ = useSyncedPod(user, (nextUser, previousUser) => !isDeepEqual(nextUser, previousUser));

  // A name for your agent and for DevTools
  const isNewProfile$ = useSyncedPod(isNewProfile, { identify: 'Flag: new profile' });

  // Both
  const filters$ = useSyncedPod(filters, {
    identify: 'Filters',
    shouldUpdate: (nextFilters, previousFilters) => !isDeepEqual(nextFilters, previousFilters),
  });

  // ...
  return null;
}
```

| Option | What it does |
| :-- | :-- |
| `shouldUpdate` | Same meaning as on [`pod()`](/learn/state/should-update#shouldupdate): return `true` to apply, `false` to keep the pod's current value and its reference. It compares the new value with the one React last committed, and is never asked about an identical value (`Object.is`). The function of the render that is running is used, so it may read current props |
| `identify` | Names every change for your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#identify): `useSyncedPod/<identify>`. A change is reported when React commits it, so a value from a render that is never committed is never in the history. Read on the first render only: a pod keeps one name |

### Objects become fine-grained

A synced object or array has child pods like any other. When React hands over a new object, only the fields that changed notify their readers:

```tsx
import React from 'react';
import type { ReadonlyPod } from 'rocket-state';
import { usePodValue, useSyncedPod } from 'rocket-state/react';

interface User {
  id: string;
  name: string;
  lastSeen: number;
}

const Name = React.memo(function Name({ user$ }: { user$: ReadonlyPod<User> }) {
  const name = usePodValue(user$.name);
  return <b>{name}</b>;
});

export function ProfileCard({ user }: { user: User }) {
  const user$ = useSyncedPod(user);
  return <Name user$={user$} />; // Name re-renders only when user.name changes
}
```

This turns a coarse React value (a query result, a context value) into granular subscriptions.

### How it behaves

- **Read-only.** The hook returns a `ReadonlyPod<T>`. React owns the value, so the pod has no `.set()`. To change it, change the React state it mirrors.
- **One pod per component instance**, created on the first render and returned on every render, so passing it to a memoized child never re-renders that child.
- **Functions are values.** `useSyncedPod(onTrack)` stores the function. It is never called, and never treated as a compute function.
- **Never reset by a bare `restorePods()`**, like every component-scoped pod. A reset would make it disagree with React.
- **Works on a server.** A server render reads the value it was given. No effect runs there, and no `useLayoutEffect` warning is printed. (A test that calls `renderToString` inside jsdom on React 18 does see the warning: with a `window` present the hook cannot tell it is not in a browser.)
- **React 16.8 through 19**, including `<StrictMode>`, reacting once per change.

## Good to know

- **A render that throws.** The pod takes the new value during render, so that everything rendered in the same pass reads it. If the component then throws, and an error boundary shows its fallback, another component that reads the pod and renders in that pass has already read the value of a render that never committed; the pod goes back to the committed value as the component unmounts. Compute what may throw before you call the hook, or keep the reader inside the same boundary.
- **Transitions.** A pod is an outside store, and an outside store cannot hold two values at once. If the mirrored value changes inside a transition (`startTransition`, `useDeferredValue`) and React pauses that render, the pod already holds the in-progress value. A component that re-renders for another reason before the transition commits can read it early. The hook puts the pod back to the committed value whenever its component renders again or leaves the screen, and notifications are only ever sent at a commit: a value whose render is never committed reaches no listener.
- **A satellite that throws** while reacting to the synced pod throws inside the commit, so the error reaches the nearest error boundary of the component that called `useSyncedPod()`.
- **A memoized child renders in a second pass.** A child that reads the pod and was skipped by `React.memo` in the owner's render is told in the commit and renders right after it, before the browser paints. The owner's `useEffect` runs between the two, so it can find that child's DOM one value behind. A layout effect of the child, or the screen, never does. [Why](/why/trade-offs#synced-second-pass).
- It is a hook: never call it conditionally.
- For state the component owns and writes itself, use [`usePod()`](/learn/react/local-state#usepod) instead.

<p class="next">Next <a href="/learn/react/server-rendering">Server rendering and Next.js</a></p>
