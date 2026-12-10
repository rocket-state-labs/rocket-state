---
title: Decide what counts as a change
description: Give a pod a rule that decides whether a write is applied, and combine it with a label, storage and restore options.
---

# Decide what counts as a change

<p class="lede">By default a pod ignores a write of the value it already holds. Give it your own rule and it can ignore smaller numbers, structurally equal objects, or nothing at all.</p>

```ts
import { pod } from 'rocket-state';

const highScore$ = pod(0, (nextValue, previousValue) => nextValue > previousValue);

highScore$.set(10); // applied
highScore$.set(4); // ignored: highScore$.get() is still 10
```

<ComparatorDiagram />

## `shouldUpdate` {#shouldupdate}

```ts
pod(initialValue, shouldUpdate)
pod(initialValue, { shouldUpdate })
```

`shouldUpdate(nextValue, previousValue)` runs on every `.set()` of the pod. Return **`true` to apply** the write and tell readers, `false` to ignore it. The function form and the `shouldUpdate` option are the same thing.

The default is `(nextValue, previousValue) => !Object.is(nextValue, previousValue)`: an identical value, including `NaN` after `NaN`, is ignored.

```ts
// Always notify, even for an identical value (a "pulse" event)
const ping$ = pod(0, () => true);

// Deep equality with a helper of your choice
declare function isDeepEqual(first: unknown, second: unknown): boolean;
const filters$ = pod(
  { query: '', tags: [] as string[] },
  (nextValue, previousValue) => !isDeepEqual(nextValue, previousValue),
);
```

### Where it applies

| Write | Uses the comparator |
| :-- | :-- |
| `.set()` on the pod you gave it to | Yes |
| `.set()` on a child pod (`state$.user.name.set(...)`) | No: child pods always use `Object.is` |
| `.push()`, `.remove()` | No: they replace the array directly |
| `.restore()`, `.reset()`, `.hydrate()` | No: a rollback or a server payload is never rejected. An identical value (`Object.is`) is still ignored |

### Computed pods

A computed pod takes the same rule, in either form. It is asked after each recalculation: `false` keeps the cached value, and readers are not told.

```ts
const temperature$ = pod(20.1);

const roundedTemperature$ = pod(() => Math.round(temperature$.get()), {
  shouldUpdate: (nextValue, previousValue) => Math.abs(nextValue - previousValue) >= 2,
});
```

The same option exists on [`usePod()`](/learn/react/local-state#usepod) and [`useSyncedPod()`](/learn/react/synced-pod#usesyncedpod).

::: warning `usePodValue()` asks the opposite question
`usePodValue(source, isEqual)` takes an **equality** function: it returns `true` when two values are the same, which **skips** a re-render. `shouldUpdate` returns `true` to **apply** a change. Each answers the question its name asks, so do not pass one where the other is expected. See [`isEqual`](/learn/react/use-pod-value#isequal).
:::

## Combining options {#combining-options}

No option excludes another. The function shorthand can only carry the comparator, so use the options object when you want more than one:

```ts
const volume$ = pod(5, {
  identify: 'Volume',
  shouldUpdate: (nextVolume) => nextVolume <= 10,
  persist: persist('volume'),
});

volume$.set(8); // applied, saved to storage, reported to DevTools as pod/Volume
volume$.set(11); // ignored: not saved, not reported
```

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `shouldUpdate` | `(nextValue, previousValue) => boolean` | `!Object.is(nextValue, previousValue)` | Decides whether a `.set()` is applied |
| `identify` | `string` | none | Labels the pod in Redux DevTools ([`identify`](/learn/practice/devtools#identify)) |
| `persist` | `PersistOption`, made by `persist()` | none | Loads from and saves to storage ([`persist`](/learn/state/persist#persist)) |
| `restorable` | `boolean` | `true` | `false` keeps the pod out of a bare `restorePods()` ([`restorable`](/learn/state/restore-pods#restorable)) |

Which options each API takes is one table on the cheat sheet: [Options by API](/reference/cheat-sheet#options-by-api).

## Good to know

- **A rejected write does nothing at all.** Readers are not told, storage is not written, and nothing is reported to DevTools. The value is not stored either: the pod still holds what it held.
- **It decides what is written, not who is told.** A comparator that lets through one write in ten leaves the pod nine writes behind. To follow a fast-changing pod at a slower pace (seconds from a timestamp, say), keep every write and derive the slower value: [`pod(() => Math.floor(now$.get() / 1000))`](/learn/state/derive#computed) wakes its readers only when the second changes.
- **`.push()` and `.remove()` skip the comparator.** Wrap the list update in `.set()` if a rule must apply: `list$.set((items) => [...items, nextItem])`.
- **The comparator belongs to the pod it was given to.** It is not passed down to child pods, so a rule on `state$` does not run for `state$.user.name.set(...)`.
- **Keep it fast and pure.** It runs on every `.set()` of that pod.

<p class="next">Next <a href="/learn/state/persist">Keep state across reloads</a></p>
