---
title: How it works, in one picture
description: The four ideas behind Rocket State (pods, satellites, liftoff and launches) and why an update reaches only the code that read what changed.
---

# How it works, in one picture

<p class="lede">Four words cover the whole library. Learn them here, and every later page is a detail of one of them.</p>

One pod, the three kinds of thing that read it, a wait, and a batch. Step through it, or let it play:

<HowItWorks />

| Word | What it is | You create it with |
| :-- | :-- | :-- |
| Pod | A reactive value | `pod(value)`, or `pod(() => ...)` for a derived one |
| Satellite | A function that re-runs when the pods it read change | `satellite(effect)` |
| Liftoff | Wait until something is true, then run once | `liftoff(source, onReady?)` |
| Launch | A batch: many updates, one reaction | `launchPods(work)` |

## Pod {#pod}

A pod holds a value. Read it with `.get()`, change it with `.set()`.

- **Every key is a pod of its own.** `state$.user.name` is a pod for one string. Child pods are created the first time you reach them and then cached, so `state$.user === state$.user`.
- **Each pod keeps its own list of readers.** A write tells the readers of the pod that changed and of each object that contains it, up to the root, because those values changed too. Readers of untouched keys are never told. That is the whole reason a component that reads `state$.theme` does not re-render when a name changes.
- **Values are immutable snapshots.** A write never changes an object you were given. It builds a new object for each level on the path to the change and reuses every branch it did not touch, so `===`, `React.memo` and dependency arrays work without extra code. [Reach into objects](/learn/state/objects#how-an-update-travels) draws which objects are new after one write.
- **Some values are stored whole.** `Date`, `RegExp`, `Promise` and class instances have no child pods; you replace them with `.set()`. A `Map` and a `Set` are too, until one call makes each entry a pod of its own ([Look things up by key](/learn/state/maps-and-sets)). See [Values a pod stores whole](/learn/state/hold-a-value#atomic-values).

A pod made from a function, `pod(() => ...)`, is a **computed pod**: a read-only value derived from other pods. It is lazy (it runs when first read), memoized (it runs again only after a pod it read changed), and glitch-free: where two computed pods share a source and a third reader reads both, the reader runs once and never sees one side updated and the other stale. [Derive state from other state](/learn/state/derive) draws that too.

## Satellite {#satellite}

A satellite is a function that runs once, remembers every pod it read with `.get()`, and runs again when one of them changes. There is no dependency array to keep in sync. What a run reads is what it depends on until the next run, so a branch it no longer takes stops waking it.

`.peek()` reads a pod without subscribing. Inside a satellite, use it for values you need but should not react to.

The same tracking drives everything that reacts: computed pods, `.onChange()` listeners, `usePodValue()` selectors, and the `<Satellite>` component in React. See [Run code when state changes](/learn/state/react-to-changes).

## Liftoff {#liftoff}

Liftoff waits until a pod, or a function that reads pods, is truthy, then runs once and stops watching. Without a callback it returns a Promise:

```ts
import { liftoff, pod } from 'rocket-state';

const session$ = pod({ token: null as string | null });

const token = await liftoff(session$.token); // resolves once a token is set; typed string
```

See [Wait until something is true](/learn/state/liftoff).

## Launch {#launch}

A launch is a batch: a group of pod updates whose reactions run once, when the outermost launch completes.

Every `.set()` is already its own small launch. It first updates every pod the write affects (the pod itself, the objects that contain it, any child pods beneath it), and only then wakes the satellites, listeners and components that read them. Each of those runs once, even if it read several of the changed pods. `launchPods(() => { ... })` stretches the same rule over many writes.

Two things follow from this order:

- No reaction ever sees a half-finished update.
- A computed pod is recalculated only when something reads it, after every source already holds its new value. That is what makes the diamond glitch-free.

See [Update many things, react once](/learn/state/launch-pods).

## And every change has a name {#named}

Give a pod, a satellite or a hook a label, and each change is reported with who made it and what it woke: to Redux DevTools, and to your coding agent, which can then read your running app and never has to guess from the screen.

<LiveStage chapter="why" />

The lines under the panel are what both receive. See [Let a coding agent see your state](/learn/practice/mcp) and [Debug with Redux DevTools](/learn/practice/devtools).

## Good to know

- A pod is a Proxy when it holds an object (or `null` / `undefined`, which may become one), so `state$.user.name` can reach a child. A pod holding a string, number or boolean, and every computed pod, is a plain object with methods: reading it costs one method call. (A computed pod's fields are reached through a Proxy that sits behind those methods, so `summary$.total` finds a child and `summary$.get()` never passes through it.)
- The values you read are never Proxies. `.get()` returns the plain object, array or primitive stored in the pod.
- Nothing is reported unless you label it with `identify`, and with reporting off each report costs one comparison. See [Debug with Redux DevTools](/learn/practice/devtools#identify).

<p class="next">Next <a href="/learn/practice/mcp">Let a coding agent see your state</a></p>
