---
title: State owned by one component
description: Create a pod that belongs to one mounted component, and choose what happens when its first value changes later.
---

# State owned by one component

<p class="lede">Some state belongs to one component on screen: a form draft, an open menu, a wizard's step. Create it inside the component and you get the same pods, with the same fine-grained updates, one set per mounted instance.</p>

```tsx
import React from 'react';
import { Satellite, usePod } from 'rocket-state/react';

export function CommentBox() {
  const draft$ = usePod({ text: '', isSubmitting: false });

  // CommentBox renders once. Typing renders the textarea and the counter, and nothing else.
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        draft$.isSubmitting.set(true);
      }}
    >
      <Satellite>
        {() => <textarea value={draft$.text.get()} onChange={(event) => draft$.text.set(event.target.value)} />}
      </Satellite>
      <p>
        <Satellite>{() => draft$.text.get().length}</Satellite> characters
      </p>
      <Satellite>{() => <button disabled={draft$.isSubmitting.get()}>Send</button>}</Satellite>
    </form>
  );
}
```

Two boxes on one page are two drafts:

<LocalPodsDiagram />

## `usePod()` {#usepod}

```ts
usePod(initialValue)
usePod(initialValue, shouldUpdate)
usePod(initialValue, { shouldUpdate, identify, persist })
usePod(() => computedValue)
```

A **pod** is a reactive value. `usePod()` returns one that belongs to this component instance.

- **Created once per instance.** The pod is made on the first render and kept in a ref. Later renders return the same pod and **ignore their arguments**, like the initial value of `useState`. To change the value, call `.set()`.
- **Isolated.** Two mounted `<CommentBox>` components have two independent pods.
- **Same options as `pod()`.** A comparator, `{ shouldUpdate, identify }` and `{ persist: persist('key') }` all work. A function creates a computed pod: `usePod(() => draft$.text.get().trim().length > 0)`.
- **Never reset by a bare `restorePods()`.** Component-scoped pods are created with [`restorable: false`](/learn/state/restore-pods#restorable), because resetting global state in a test or on log out must not reset a component that is still on screen. Reset one on purpose with `draft$.reset()` or `restorePods({ only: [draft$] })`.
- **No cleanup needed.** The pod is ordinary memory. Subscriptions made by `usePodValue()` and `<Satellite>` end when those components unmount, and the pod is garbage collected with the component.
- **A name, if you give it one.** With `identify`, your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#identify) see its changes as `usePod/<identify>`.

Pass a local pod to children like any other value. Children read it with `usePodValue()` or `<Satellite>`, and only they re-render when it changes.

### When the first value changes later {#new-first-value}

`usePod(initialValue)` reads its argument once, as `useState` does. That matters when the same component instance stays mounted while its props change, as a page does when a client-side navigation hands it new server data: the pod still holds the first value.

| The value | Do this |
| :-- | :-- |
| Belongs to React (a prop, a query result) and the component only reads it | [`useSyncedPod(value)`](/learn/react/synced-pod#usesyncedpod): the pod follows it, in the same render |
| Is a starting point the component then edits (a form filled from a record) | Give the component a `key` that changes with the record: `<ProfileForm key={profile.id} profile={profile} />`. React mounts a new instance, with a new pod |
| Should be replaced while the component stays mounted | Write it: `draft$.hydrate(nextValue)` in an effect that depends on the value |

## The same for a ref, a request and a reducer {#more-hooks}

Three more hooks create a pod per component instance, each with the arguments of the function it wraps. They live on the page that explains what they create:

| Hook | Same arguments as | Gives you |
| :-- | :-- | :-- |
| [`useRefPod()`](/learn/react/ref-pod#userefpod) | `refPod()` | A pod read with `.peek()` alone, the `useRef` of pods: writing it renders nothing |
| [`useAsyncPod()`](/learn/async/fetch-data#useasyncpod) | `asyncPod()` | A request that starts when the component mounts and is cancelled when it unmounts |
| [`useReducerPod()`](/learn/actions/reducers#usereducerpod) | `reducerPod()` | State that changes through `.dispatch()`, with the reducer of the latest committed render |

Every hook of the React entry is on [one map](/learn/react/use-pod-value#which-hook).

## Good to know

- These are hooks: never call them conditionally.
- Arguments after the first render are ignored: see [When the first value changes later](#new-first-value).
- To share a local pod with a deep subtree, put it in React context. It is a stable object, so the context value never changes.

<p class="next">Next <a href="/learn/react/ref-pod">Remember a value without re-rendering</a></p>
