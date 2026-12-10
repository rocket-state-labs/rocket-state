---
title: Undo, reset and restore
description: Roll a pod back to a saved copy, return it to its starting value, or reset every changed pod at once on logout or between tests.
---

# Undo, reset and restore

<p class="lede">Save a copy before a risky change and roll back if it fails, or return a pod to the value it started with. One call, one change, one reaction.</p>

```ts
import { pod } from 'rocket-state';

declare function saveProfileToServer(profile: { username: string; bio: string }): Promise<void>;

const profile$ = pod({ username: 'rocket_dev', bio: 'Building fast apps' });

export async function saveUsername(nextUsername: string): Promise<void> {
  const savepoint = profile$.snapshot();
  profile$.username.set(nextUsername); // optimistic: the UI shows it at once
  try {
    await saveProfileToServer(profile$.peek());
  } catch {
    profile$.restore(savepoint); // roll back if the server refused
  }
}
```

<RestoreDiagram />

| Call | Goes back to | Scope |
| :-- | :-- | :-- |
| `.restore(snapshot)` | A copy you saved with `.snapshot()` | One pod |
| `.reset()` | The value the pod was created with | One pod |
| [`restorePods()`](/learn/state/restore-pods#restorepods) | The values every changed pod was created with | Every global pod, or the ones you list: [its own page](/learn/state/restore-pods) |

## `.snapshot()` {#snapshot}

```ts
const savepoint = profile$.snapshot();
```

Returns a **deep copy** of the current value. Plain objects, arrays, `Map`, `Set` and `Date` are copied, with every field of their own (a field called `__proto__`, as `JSON.parse` makes one, stays a field); class instances are kept by reference. So is an instance of a class that extends `Map`, `Set` or `Date`: only its class can copy what it holds in private fields, so the savepoint holds the instance itself, and restoring it gives back its methods. It is the only operation in Rocket State that deep-clones: `.get()` and `.set()` never copy more than the path they change.

`.snapshot()` exists on every pod, including computed pods and read-only views.

## `.restore()` {#restore}

```ts
profile$.restore(savepoint);
```

Puts a value back, typically one from `.snapshot()`. It is a single change: a satellite reading several restored keys runs once.

## `.reset()` {#reset}

```ts
profile$.username.set('someone_else');
profile$.bio.set('New bio');

profile$.username.reset(); // username is 'rocket_dev' again; bio is still 'New bio'
profile$.reset(); // everything is back to the value profile$ was created with
```

Returns a pod to the value it was **created with**. On a child pod it resets only that key, taken from the root's starting value, and leaves siblings alone.

### What `.restore()`, `.reset()` and `.hydrate()` share

All three put a value in place without asking the pod's [`shouldUpdate`](/learn/state/should-update#shouldupdate): a rollback or a server payload must never be rejected by a rule such as "only increase". They still ignore a value identical (`Object.is`) to the current one, so resetting a pod that still holds its starting object tells nobody.

`.hydrate(value)` loads state from outside, such as a server-rendered payload, in one change. It is how [`persist`](/learn/state/persist#persist) loads stored values; see [Server rendering and Next.js](/learn/react/server-rendering#hydrate) for its main use.

## Good to know

- **`.reset()` goes back to the creation value**, not to the last value loaded from storage or with `.hydrate()`.
- **`.snapshot()` keeps class instances by reference**, so mutating one after the snapshot also changes the snapshot.
- **A savepoint does not have to be a copy.** A pod never changes a value it has handed out, so `const before = profile$.peek()` is a savepoint too, and costs nothing. `.snapshot()` is for a copy you want to own, or to change.
- **`.reset()` on a list item pod** restores what the list initially held at the pod's **current** index, which may be another item if the pod has moved. See [Work with lists](/learn/state/lists#remove).
- **A child pod is reset where its parent holds an object or a list.** Where the parent holds `null`, nothing, or a `Date`, there is no place to put the value back in, and `.reset()` changes nothing: `profile$.name.reset()` while `profile$` is `null` leaves it `null`, rather than building half a profile.
- An [`origin()`](/learn/practice/origin#origin) as the last argument of `.restore()`, `.reset()` or `.hydrate()` says where it came from: `cart$.reset(origin('ClearCart'))`.

**Recipe:** [undo, redo and time travel](/recipes/state#time-travel) over any pod.

<p class="next">Next <a href="/learn/state/restore-pods">Reset the whole app</a></p>
