---
title: Reset the whole app
description: Put every changed pod back to its starting value in one call, on logout and between tests, and choose which pods stay.
---

# Reset the whole app

<p class="lede">One call puts every pod that changed back to the value it was created with: on logout, and between tests. Say which pods to keep, or which alone to reset.</p>

```ts
import { persist, pod, restorePods } from 'rocket-state';

const session$ = pod({ token: null as string | null });
const cart$ = pod({ items: [] as string[] });
const settings$ = pod({ theme: 'dark' }, { persist: persist('settings') });

export function logout(): void {
  restorePods({ except: [settings$] }); // the session and the cart start over; the settings stay
}
```

<RestorePodsDiagram />

## `restorePods()` {#restorepods}

```ts
restorePods();
restorePods({ except: [settings$] }); // everything but these
restorePods({ only: [cart$] }); // just these
restorePods(origin('Logout')); // say where the reset came from, with or without options
```

Resets **every changed global pod** to the value it was created with, as one launch (a batch whose readers run once, when it completes). Use it on logout, or in `afterEach` so tests never share state:

```ts
import { afterEach } from 'vitest';
import { restorePods } from 'rocket-state';

afterEach(() => {
  restorePods();
});
```

An [`origin()`](/learn/practice/origin#origin) as the last argument is shown in Redux DevTools, and to your agent, on every pod the call resets.

A root pod registers itself on its **first write**, not when it is created, so pods that were never changed cost nothing and are not touched. Registration uses weak references, so a registered pod can still be garbage collected. After a reset, the pod is unregistered until it is written again.

## `except`: keep some pods {#except}

`except` resets everything but the listed pods. A listed **child** pod keeps its value while its siblings in the same root are reset. The root is written once, so the pod you listed stays attached and its readers are not woken:

```ts
const app$ = pod({ session: { token: 'abc' }, preferences: { theme: 'dark' }, cart: [] as string[] });
const settings$ = pod({ language: 'en' }, { persist: persist('settings') });

export function logout(): void {
  // Keeps saved settings and the theme; resets the session, the cart and everything else
  restorePods({ except: [settings$, app$.preferences] });
}
```

## `only`: reset specific pods {#only}

`only` resets only the listed pods, which may be child pods:

```ts
const checkout$ = pod({ step: 1, address: { street: '' }, payment: { method: 'card' } });

export function restartAddressStep(): void {
  restorePods({ only: [checkout$.address] });
}
```

`only` and `except` cannot be combined; TypeScript rejects an object with both.

## What you can list {#what-you-can-list}

`only` and `except` accept:

- writable root pods and child pods;
- `.readonly()` views, which stand for the pod they view;
- `reducerPod()`s;
- an `asyncPod()`'s `state` pod, which stands for the whole async pod.

A value is a compile error: `only` and `except` take pods, never the values they hold. An object of your own that has a pod's read methods (`get`, `peek`, `snapshot`) is not a pod either; TypeScript cannot tell it apart, and `restorePods()` refuses it when the code runs, [before any pod is reset](/learn/practice/errors#restorepods-pods).

```ts
import { restorePods } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { reducerPod } from 'rocket-state/reducer';

const counter$ = reducerPod((state: number, step: number) => state + step, 0);
const user$ = asyncPod(async (id: string) => ({ id, name: 'Ada' }));

restorePods({ except: [counter$, user$.state] }); // keep both, reset everything else
```

## Which pods are reset {#which}

| Pod | `restorePods()` | `{ except: [...] }` | `{ only: [...] }` |
| :-- | :-- | :-- | :-- |
| Global pod, changed | Reset | Reset unless listed | Reset if listed |
| Global pod, never changed | Untouched | Untouched | Nothing to do |
| `{ restorable: false }` pod | Skipped | Skipped | Reset if listed |
| `usePod()` pod | Skipped | Skipped | Reset if listed |
| Computed pod | Never: it follows its inputs | Never | Left as it is |

## Persisted pods {#persisted}

Resetting a persisted pod is a normal change, so `restorePods()` **writes the starting value back to storage**. That is usually right for session data and wrong for user settings: list the settings pod in `except`, as in the logout example above. `.isHydrated` is not affected.

## `restorable` {#restorable}

```ts
const featureFlags$ = pod({ beta: false }, { restorable: false });
```

`restorable: false` keeps a pod out of a bare `restorePods()` call and out of `{ except }`. You can still reset it with `restorePods({ only: [featureFlags$] })` or `featureFlags$.reset()`.

[`usePod()`](/learn/react/local-state#usepod) sets it for you: resetting global state on logout or between tests must not reset the state of a component that is still mounted. It combines with every other option; see [Combining options](/learn/state/should-update#combining-options).

## Good to know

- **It also resets changed `reducerPod()`s and `asyncPod()`s.** An async pod forgets the request in flight at that moment (its result is discarded, and an [`onCancel()`](/learn/async/fetch-data#oncancel) handler is told `reason.reset`) and goes back to its `initialArgs`.
- **A computed pod listed in `only` or `except` is left as it is**, and is not worked out for the occasion. It follows its inputs, so reset those.
- **A row listed in `except` keeps its whole list.** Rows are told apart by position, and the list's starting value need not hold the same rows in the same places. [More](/reference/caveats#restore-in-list).
- **A pod listed in `except` below `null` keeps the `null`.** An upload list that is not loaded yet stays `null`, and a profile that is `null` stays `null`: a reset never builds a list or an object around what it keeps. The same holds when the place was `null` at the start.
- **A reset reaches a persisted pod that is still loading.** What was stored is then not loaded: [a reset is not undone](/learn/state/persist#ishydrated).
- **The pod of an item removed from a list is detached.** A bare `restorePods()` leaves a value set on it later alone.
- **It resets values, nothing else.** Satellites, `.onChange()` listeners and waiting `liftoff()` calls keep running, so the app goes on reacting to the fresh state.
- For one pod, see [`.reset()` and `.restore()`](/learn/state/restore#reset).

<p class="next">Next <a href="/learn/react/use-pod-value">Read state in a component</a></p>
