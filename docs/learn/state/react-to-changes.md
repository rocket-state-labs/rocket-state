---
title: Run code when state changes
description: Run a function now and again whenever the pods it read change, or listen to one pod's changes with its previous value.
---

# Run code when state changes

<p class="lede">Write the code that should follow your state, and it re-runs whenever what it read changes. No dependency array, no subscribe and unsubscribe by hand.</p>

```ts
import { pod, satellite } from 'rocket-state';

const user$ = pod({ name: 'Ada', age: 36 });

const [stop, start] = satellite(() => {
  console.log('Hello,', user$.name.get());
});
// logs "Hello, Ada"

user$.name.set('Grace'); // logs "Hello, Grace"
user$.age.set(37); // nothing: the satellite never read age

stop();
user$.name.set('Linus'); // nothing: stopped

start(); // logs "Hello, Linus", and follows user$.name again
```

There are two ways to follow state. A **satellite** follows whatever its function reads; `.onChange()` follows one pod and hands you its previous value.

| | `satellite()` | `.onChange()` |
| :-- | :-- | :-- |
| Watches | Every pod it read in its last run | One pod and everything beneath it |
| Runs when created | Yes | No |
| Receives | Nothing | `(value, previousValue)` |
| Cleanup function | Yes | No |
| Returns | `[stop, start]` | `[unsubscribe, subscribe]` |
| On starting again | Runs at once | Is not called until the next change |

In an app, the first looks like this: three reactions that track what they read, with no dependency array between them.

<LiveStage chapter="react" />

## `satellite()` {#satellite}

```ts
satellite(effect)
satellite(effect, { identify })
```

A **satellite** is a function that re-runs when the pods it read change. `satellite(effect)` runs `effect` immediately, records every pod it read with `.get()`, and runs it again whenever one of them changes. It returns a pair of functions, `[stop, start]`: name them as you like, and take only the first when you never start it again.

### What it depends on

Whatever the effect reads with `.get()` during a run is what it depends on until the next run. Reads with `.peek()` are not tracked. Dependencies are recorded fresh on every run, so a branch the effect no longer takes stops waking it:

```ts
const showDetails$ = pod(false);
const details$ = pod('...');

satellite(() => {
  if (showDetails$.get()) {
    console.log('Details:', details$.get());
  }
});

details$.set('changed'); // nothing: details$ was not read in the last run
showDetails$.set(true); // logs "Details: changed"; details$ is now a dependency
showDetails$.set(false); // re-runs; details$ is dropped again
details$.set('ignored'); // nothing
```

### Cleanup

Like a React effect, the effect may return a cleanup function. It runs right before the next run and when the satellite is disconnected:

```ts
const intervalMs$ = pod(1000);

const [stopTicker, startTicker] = satellite(() => {
  const timer = setInterval(() => console.log('tick'), intervalMs$.get());
  return () => clearInterval(timer);
});

intervalMs$.set(500); // clears the old interval, starts a new one
stopTicker(); // clears the current interval
startTicker(); // starts one again, at 500 ms
```

Pods read inside a cleanup function are not tracked. A return value that is not a function is ignored. An effect that stops its own satellite and then returns a cleanup has it called at once: nothing else would call it.

### Stopping and starting again {#disconnecting}

```ts
const [stop, start] = satellite(effect);
```

`stop()` disconnects the satellite. It is removed from every pod it read, its pending cleanup runs, and a re-run already waiting in an open launch is cancelled. A stopped satellite leaves no reference on any pod, so it can be garbage collected.

`start()` connects it again: the effect runs at once, as it did the first time, and follows whatever it reads in that run. It does not remember what it read before it was stopped.

Both are safe to call at any time. `stop()` on a stopped satellite and `start()` on a running one do nothing, so two calls in a row are one.

They may also be called from inside the satellite, by its effect or its cleanup, to reconnect: `stop(); start()` there finishes the run in progress first (an effect that stopped its satellite has its cleanup called at once), then runs the effect again, as a first run. A satellite never runs inside its own run, so every cleanup is called once and exactly one run is live afterwards. A `stop()` after that `start()`, in the same run, takes it back. A `start()` asked for there is made whatever the run does after it, also when the effect or the cleanup throws next: the error still reaches the `.set()` that caused the run, and by then the satellite is running again.

### When it runs

A satellite never runs in the middle of an update. Every `.set()` first updates every pod it affects, then each satellite that read one of them runs once, even if it read several. Inside [`launchPods()`](/learn/state/launch-pods#launchpods), it runs once when the outermost launch completes. A launch is a batch: a group of pod updates whose reactions run once, when the outermost launch completes.

A satellite only re-runs if a pod it read really holds a new value. A computed pod that was recalculated to an equal result does not wake it.

A satellite may write to other pods. Their readers run straight after, before the write that started it all returns: reactions run in rounds until nothing is left waiting.

### When it throws

| The effect throws on | What happens |
| :-- | :-- |
| Its first run, or the run of a `start()` | `satellite()` (or `start()`) throws, and the satellite is fully disconnected: it holds no subscriptions. A later `start()` tries again. If that run called `stop(); start()` before it threw, the start it asked for is made. |
| A later run | The error is thrown from the `.set()` (or the closing `launchPods()`) that triggered it. Every other satellite that was waiting still runs; if several throw, the first error is thrown. The failing satellite stays connected and runs again on the next change. |

### In React

Inside a component, use [`useSatellite()`](/learn/react/use-satellite#usesatellite): it starts the satellite after mount and disconnects it on unmount. Pass `{ identify: 'Auth satellite' }` to report each run to Redux DevTools, with the pods that triggered it; see [Debug with Redux DevTools](/learn/practice/devtools#identify).

## `.onChange()` {#onchange}

```ts
pod$.onChange(listener)
pod$.onChange(listener, { identify })
```

When you care about one pod and want its previous value, listen to it directly. `listener(value, previousValue)` is called after this pod, or any pod beneath it, changes. It is not called when you register it. `.onChange()` returns a pair of functions, `[unsubscribe, subscribe]`.

```ts
import { pod } from 'rocket-state';

const profile$ = pod({ name: 'Ada', address: { city: 'London' } });

const [unsubscribe, subscribe] = profile$.onChange((value, previousValue) => {
  console.log(previousValue.address.city, '->', value.address.city);
});

profile$.address.city.set('Rome'); // logs "London -> Rome"
profile$.name.set('Grace'); // logs "Rome -> Rome": a change beneath profile$

unsubscribe();
profile$.address.city.set('Paris'); // nothing: not listening

subscribe(); // nothing: a listener is never called for the value it starts from
profile$.address.city.set('Oslo'); // logs "Paris -> Oslo"
```

`subscribe()` listens again from the value the pod holds at that moment: what changed while the listener was off is never reported, and the next call receives that value as `previousValue`. As with a satellite, `unsubscribe()` twice or `subscribe()` twice in a row is one call.

A listener is batched like a satellite: several changes inside one launch produce **one** call, with the final value and the value from before the launch:

```ts
import { launchPods, pod } from 'rocket-state';

const person$ = pod({ name: 'Grace', age: 36 });
person$.onChange((value, previousValue) => console.log(previousValue, '->', value));

launchPods(() => {
  person$.name.set('Ada');
  person$.age.set(37);
});
// logs { name: 'Grace', age: 36 } -> { name: 'Ada', age: 37 }, once
```

Pods read inside the listener are not tracked: the listener fires for this pod only. It is not called for a change to a sibling path.

`.onChange()` exists on computed pods and read-only views too.

## The loop guard {#loop-guard}

A satellite that writes a pod it reads with `.get()` triggers itself again. In many libraries that freezes the tab. Here it cannot: after 100 rounds of reactions to one write, Rocket State stops and tells you what happened:

```text
Rocket State: a satellite keeps updating a pod it reads
```

```ts
const counter$ = pod(0);

// Throws: each run changes counter$, which schedules another run
satellite(() => {
  counter$.set(counter$.get() + 1);
});
```

Everything works normally after the guard fires: no pod is left half-updated. When a satellite needs a pod's current value only to work out what it writes, read it with `.peek()`, or use an updater: `counter$.set((previous) => previous + 1)`.

## Good to know

- **Use `.peek()` for inputs you should not react to.** Only `.get()` subscribes.
- **A value changed and changed back inside one launch still runs satellites and listeners once.** They compare pod versions, not values. `usePodValue()` compares results instead and does not re-render in that case.
- **Satellites keep running until you stop them.** `restorePods()` resets values; it does not stop satellites or listeners.
- **To derive a value, prefer a computed pod.** A satellite that copies one pod into another works, but [`pod(() => ...)`](/learn/state/derive#computed) is lazy, cached and glitch-free.

<p class="next">Next <a href="/learn/state/liftoff">Wait until something is true</a></p>
