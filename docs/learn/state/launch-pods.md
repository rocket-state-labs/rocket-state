---
title: Update many things, react once
description: Group several pod updates into one launch (a batch) so every satellite, listener and component reacts once, to the final values.
---

# Update many things, react once

<p class="lede">Change five pods, and everything that depends on them runs once, after the last change, seeing only final values. This is Rocket State's batching.</p>

```ts
import { launchPods, pod, satellite } from 'rocket-state';

const firstName$ = pod('Ada');
const lastName$ = pod('Lovelace');

satellite(() => {
  console.log(`${firstName$.get()} ${lastName$.get()}`);
});
// logs "Ada Lovelace"

launchPods(() => {
  firstName$.set('Grace');
  lastName$.set('Hopper');
});
// logs "Grace Hopper" once, never "Grace Lovelace"
```

A **launch** is a batch: a group of pod updates whose reactions run once, when the outermost launch completes. Below, three writes made one by one, and then the same three as one launch.

<LaunchDiagram />

::: warning `await` ends a launch
The launch closes when the synchronous part of `work` returns, which is at its first `await`. A write made after it is not part of the launch. Launch each synchronous group of writes on its own.
:::

## `launchPods()` {#launchpods}

```ts
launchPods(work)
launchPods(work, origin('Checkout'))
```

Runs `work` as one launch and returns whatever `work` returns:

```ts
const fullName = launchPods(() => {
  firstName$.set('Dorothy');
  lastName$.set('Vaughan');
  return `${firstName$.peek()} ${lastName$.peek()}`;
}); // 'Dorothy Vaughan'
```

### One origin for the whole launch

The second argument names the place these writes were made from. Redux DevTools shows it on every write inside the launch, so a group of updates reads as one named step:

```ts
import { launchPods, origin } from 'rocket-state';

launchPods(() => {
  firstName$.set('Dorothy');
  lastName$.set('Vaughan');
}, origin('ProfileForm'));
// pod/First name [origin] ProfileForm
// pod/Last name [origin] ProfileForm
```

A write inside that passes its own origin keeps its own. See [`origin()`](/learn/practice/origin#origin).

### Every `.set()` is already a launch

You do not need `launchPods()` for a single write. Each `.set()` updates every pod it affects (the pod, the objects that contain it, any changed pods beneath it) before anything reacts. That is why a satellite that reads both `state$.user` and `state$.user.name` runs once when the name changes, not twice. `launchPods()` extends the same rule over many writes.

### Launches nest

Only the outermost launch flushes. That lets a function that uses `launchPods()` be called from inside another launch:

```ts
function renameTo(first: string, last: string): void {
  launchPods(() => {
    firstName$.set(first);
    lastName$.set(last);
  });
}

launchPods(() => {
  renameTo('Katherine', 'Johnson'); // nothing runs yet
  firstName$.set('Kathy');
}); // logs "Kathy Johnson" once
```

### Values change at once, reactions wait

A launch delays reactions, not values. Inside a launch, `.get()` and `.peek()` return the new value as soon as `.set()` returns:

```ts
launchPods(() => {
  firstName$.set('Mary');
  firstName$.get(); // 'Mary'
});
```

### What runs when the launch completes

| Reader | When the outermost launch completes |
| :-- | :-- |
| `satellite()` | Runs once, if a pod it read really changed |
| `.onChange(listener)` | Called once, with the final value and the value from before the launch |
| `usePodValue()` | Re-renders once, if its result changed |
| `<Satellite>`, `<Satellite.Each>` rows | Re-render once, if a pod they read changed. On React 19, a changed row of a long list written inside a transition renders twice: at once, and again with the transition ([`flushSync()` after a write in a transition](/reference/caveats#flushsync-after-transition)) |
| Computed pods | Marked stale during the launch; recalculated once, on the next read |
| `persist` | Writes to storage once |
| `liftoff()` | Checks its source once |

### A value is copied once

A write makes a new object for each level on the path it changes, once per value until a value is read. Inside a launch that is once per value, however many writes it gets and whatever reacts to them: a launch that writes a hundred items of one list builds the new list once, not a hundred times. A value you read inside the launch is still yours; a write that comes after the read leaves it as it was. This is the rule for bulk work: [why](/why/trade-offs#copies).

### If `work` throws

The launch still completes: the changes made before the error reach their readers, and the error is thrown to the caller, also when one of those readers throws too. Later updates work normally.

## Good to know

- **A change and a change back still count.** If a pod is changed and then changed back inside one launch, satellites, `.onChange()` listeners and `<Satellite>` run once, because they compare pod versions. `usePodValue()` compares its result, so it does not re-render.
- **A satellite created inside a launch** runs its first time immediately, as always. Only re-runs caused by changes wait for the launch to complete.
- **React may batch further.** The re-renders a launch asks for are scheduled by React, which may group them with other updates.
- **`restorePods()` is one launch**, and so are `.restore()`, `.reset()` and `.hydrate()`: a reader of several reset pods runs once.

<p class="next">Next <a href="/learn/state/should-update">Decide what counts as a change</a></p>
