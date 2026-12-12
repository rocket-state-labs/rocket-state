---
title: Share state across modules
description: One state module per feature, read by everyone and written by its owner alone, with no import cycles, enforced by the types and at runtime.
---

# Share state across modules

<p class="lede">In a large app, state that anyone can write from anywhere is hard to follow. Keep the writable pod private to its module, export a read-only view and a few functions, and every change has one place to look.</p>

```ts
// auth/state.ts
import { pod } from 'rocket-state';

interface AuthState {
  token: string | null;
  user: { id: string; name: string } | null;
}

// Private: only this module can write
const authState$ = pod<AuthState>({ token: null, user: null }, { identify: 'Auth' });

// Public: everyone can read and subscribe
export const auth$ = authState$.readonly();

// Public: the only allowed changes
export function signIn(token: string, user: { id: string; name: string }): void {
  authState$.set({ token, user });
}

export function signOut(): void {
  authState$.reset();
}
```

```tsx
// profile/ProfileName.tsx
import React from 'react';
import { Satellite } from 'rocket-state/react';
import { auth$ } from '../auth/state';

export function ProfileName() {
  return <Satellite>{() => auth$.user.name.get() ?? 'Guest'}</Satellite>;
}
```

Other modules render, select and react to `auth$` freely: `.get()`, `usePodValue(auth$.user)`,
`auth$.onChange(...)`, `liftoff(auth$.token)`. Every change goes through `signIn` or `signOut`,
which are easy to find, test and log.

<OwnerDiagram />

## One state module per feature {#per-feature}

The shape above scales by repeating it. Each feature has one file that owns its pods:

```text
src/
  auth/
    state.ts        the pods, the view, signIn() and signOut()
    SignInForm.tsx  imports signIn
  cart/
    state.ts        cart$ and its functions
    CartBadge.tsx   imports cart$
  checkout/
    state.ts        computed pods over auth$ and cart$
```

| Rule | Why it holds up |
| :-- | :-- |
| A `state.ts` imports no component | State can be tested in Node, and the import graph has one direction: components depend on state |
| A feature that needs another's state imports its **view** | It can read and react, and cannot write: the owner's functions stay the only way in |
| State that is derived from two features lives in a third module | `checkout/state.ts` holds `pod(() => ...)` over `auth$` and `cart$`. Neither of them imports the other, so there is no cycle to untangle |
| A feature that must change another calls its function | `signOut()` in `auth/state.ts` may call `clearCart()` from `cart/state.ts`: one direction, by name |
| Give each root pod an `identify` | The file's name becomes the name your [coding agent](/agent/session#mcp-option) and DevTools show for every change |

Pods do not need a store to be registered in, so a feature's state loads with the feature: a
code-split route brings its `state.ts` along, and [`restorePods()`](/learn/state/restore-pods#restorepods)
finds every pod that was written, wherever it was created.

## Read-only views

`.readonly()` returns a view of the same pod (a reactive value):

- It reads, tracks and observes exactly like the pod: `.get()`, `.peek()`, `.onChange()`,
  `.snapshot()`.
- Its child pods are read-only views too: `auth$.user.name` is a `ReadonlyPod<string | undefined>`.
- It has **no** mutation methods at runtime: `set`, `restore`, `reset`, `hydrate` and `readonly` are
  `undefined` on it, and so are `push` and `remove` on the view of a list. Assigning a property throws
  `Rocket State: this pod is read-only`.
- It is cached: `authState$.readonly() === authState$.readonly()`, and child views are cached the
  same way.

The methods are missing at runtime, not only in the types, so a cast or plain JavaScript cannot
write through a view by accident.

## Type parameters as read-only

Functions and components that only read should accept `ReadonlyPod<T>`. A writable pod and a view
both satisfy it, so callers do not convert anything:

```ts
import { pod, type ReadonlyPod } from 'rocket-state';

export function logChanges<T>(label: string, source$: ReadonlyPod<T>): () => void {
  const [unsubscribe] = source$.onChange((value) => console.log(label, value));
  return unsubscribe;
}

const count$ = pod(0);

logChanges('count', count$); // a writable pod
logChanges('count view', count$.readonly()); // a view
```

See [`ReadonlyPod<T>`](/learn/practice/typescript#readonlypod-type).

## Reducer and async pods are controlled already

A reducer pod and an async pod need no `.readonly()`: they can be exported as they are.

```ts
// cart/state.ts
import { reducerPod } from 'rocket-state/reducer';

type CartAction = { type: 'add'; sku: string } | { type: 'clear' };

export const cart$ = reducerPod(
  (state: { skus: string[] }, action: CartAction) =>
    action.type === 'add' ? { skus: [...state.skus, action.sku] } : { skus: [] },
  { skus: [] },
  { identify: 'Cart' },
);

// Anyone can read cart$.skus and dispatch; nobody can call cart$.set()
```

```ts
// user/state.ts
import { asyncPod } from 'rocket-state/async';

export const user$ = asyncPod(async (id: string) => {
  const response = await fetch(`/api/users/${id}`);
  return (await response.json()) as { id: string; name: string };
});

// user$.data, user$.error, user$.isLoading and user$.isReady are read-only pods
```

`.dispatch()` is the reducer pod's only way in, and every action passes through the reducer and the
[middleware](/learn/actions/reducers#middleware). An async pod's fields change only through its
requests. To keep even `.dispatch()` private, keep the reducer pod in its module and export the
functions that dispatch, as with `signIn` above.

## Good to know

- A read through a view passes one Proxy trap, where `.get()` on a writable pod of a string or
  number is a plain method call. That is worth knowing in a loop over many thousands of reads and
  nowhere else; inside the owning module, read the writable pod.
- Everything that is read-only, and how each changes, is one table on
  [the cheat sheet](/reference/cheat-sheet#read-only).
- `.readonly()` restricts writes, not values: `auth$.get()` returns the same object the writable pod
  holds. Do not mutate it.
- `restorePods()` still resets the pod behind a view, and the view follows. A view can be listed in
  `restorePods({ only })` or `{ except }`; it stands for its pod.
- A reducer pod's `.dispatch` and an async pod's `.fetch`, `.refetch` and `.cancel` are plain
  functions, so they can be passed around detached. Plain pod methods cannot: call them on the pod.

<p class="next">Next <a href="/learn/practice/recipes">Recipes</a></p>
