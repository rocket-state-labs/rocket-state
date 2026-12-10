---
title: Re-render one piece of a component
description: Update a single value on screen without re-rendering the component around it.
---

# Re-render one piece of a component

<p class="lede">Put a changing value inside <code>&lt;Satellite&gt;</code> and only that piece re-renders. The component around it renders once and stays put.</p>

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

const stats$ = pod({ count: 0, label: 'messages' });

export function Header() {
  // Header renders once. Each <Satellite> updates by itself.
  return (
    <h1>
      You have <Satellite>{stats$.count}</Satellite> <Satellite>{stats$.label}</Satellite>
    </h1>
  );
}

stats$.count.set(12); // Header does not render again; the text "12" appears
```

The same header, written both ways. The numbers count renders:

<RenderScopeDiagram />

## `<Satellite>` {#satellite}

```tsx
<Satellite>{count$}</Satellite>; // a pod
<Satellite>{() => <b>{count$.get()}</b>}</Satellite>; // a render function
<Satellite identify="Counter">{count$}</Satellite>; // with a DevTools label
```

A **satellite** is a function that re-runs when the pods it read change. `<Satellite>` is that idea as a component: whatever it reads, it re-renders when that changes, and it never re-renders its parent.

### With a pod

Pass a pod as the child to render its value:

```tsx
<>
  <Satellite>{stats$.count}</Satellite>
  <Satellite>{total$}</Satellite> {/* a computed pod works too */}
</>
```

The pod must hold something React can render: a string, a number, an element, or `null`. Render a field, not a whole object.

### With a render function

Pass a function to render JSX. It is tracked: every pod it reads with `.get()` is a dependency, and the result replaces only this subtree.

```tsx
<Satellite identify="Message header">
  {() => <h3 className={stats$.count.get() > 99 ? 'busy' : ''}>{stats$.count.get()} active</h3>}
</Satellite>
```

The function is the closure from the parent's render, so it can use props and local variables. It is **not** a component, so do not call hooks inside it. Read pods with `.get()` instead of `usePodValue()`.

### No wrapper element

`<Satellite>` renders its value directly. It adds no `<span>` or `<div>`. That is why it fits inside a sentence, inside a `<td>`, and inside a React Native `<Text>`.

### When the render function runs

- **Only during React's render.** A pod change only tells React that this `<Satellite>` needs to render. React then calls the function, once per update, from the top of the tree down.
- **Versions, not values.** `<Satellite>` asks "was a pod I read written since I rendered?", not "is its value another one than I showed?". So a pod changed and changed back inside one [launch](/learn/state/launch-pods#launchpods) (a batch: many updates, one reaction) still renders it once. A write of the value a pod already holds is no change, and a computed pod that recalculates to an equal value does not wake it.
- **When the parent re-renders for its own reasons**, the inline render function is new, so the `<Satellite>` renders again and sees the new props. Pod changes never cause this, because they never re-render the parent.

With `identify`, each render has a name your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#what-triggered-it) see: `Satellite/Message header`, with the pods that triggered it.

## `<Satellite>` or `usePodValue()`

| | `<Satellite>` | [`usePodValue()`](/learn/react/use-pod-value#usepodvalue) |
| :-- | :-- | :-- |
| What re-renders | Only the `<Satellite>` | The whole component calling the hook |
| What it compares | Versions of the pods it read | The selector's result |
| A pod changed and changed back in one launch | Re-renders once | No re-render |
| Where you read pods | `.get()` inside the render function | The hook's return value |
| Hooks inside | Not allowed | It is a hook |

Reach for `<Satellite>` when a value only appears in the output. Reach for `usePodValue()` when the component's own logic (a condition, a handler, an effect) needs it.

## Good to know

- No hooks inside a `<Satellite>` render function. To use hooks, render a component inside it.
- A pod child must hold a renderable value: a string or number field, not the object that contains it.
- `<Satellite>` reads in the render function belong to it alone. A read in the parent component, outside the function, does not make the `<Satellite>` re-render, and a read inside the function does not make the parent re-render.

<p class="next">Next <a href="/learn/react/lists">Render long lists</a></p>
