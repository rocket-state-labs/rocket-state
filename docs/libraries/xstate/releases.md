---
title: The XState and XState Store releases the adapter is tested on
description: Every release of XState from 5.0.0 and of XState Store from 1.0.0 is run against the adapter's tests, and each new one the day it is published; what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of XState since 5.0.0, and of XState Store since 1.0.0, is installed on its own and run against the adapter's tests. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="xstate,xstate-store" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading XState changes nothing in your code. The adapter imports nothing of XState or XState Store: it reads what their inspection API tells it, by the shape of what it is told, and the snapshots it is shown. One XState Store release is left out: 3.17.4 was published broken, its CommonJS entry importing a file the package does not hold, so Node cannot load it at all. 3.17.5 followed it.

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where XState itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| XState 5.0.0 to 5.13.x | `actor.system.inspect()` returns nothing, so an observer `reportXStateActor()` attached cannot be removed: after the report ends it stays, doing nothing. The inspector, handed to `createActor()`, is not affected |
| XState 5.14.0 and later | The observer is removed when the report ends |
| XState 6, in pre-release | It tells an inspector of each event in one message of another shape, and lists the active states as `nodes`. The adapter reads both shapes. Pre-releases are not part of the record above |
| XState 4 | Not served by this adapter: its actors have no inspection API of this kind. [`reportStore()`](/agent/any-store) reports one with `subscribe` and `state.event`, as [the recipe](/reference/adapters#recipe-xstate-4) shows |
| XState Store 1.x to 2.1 | A store has no `inspect()`: each change is reported after it is made, with no action |
| XState Store 2.2.0 and later | `store.inspect()`: every event a store is sent is reported as its action, also one that changed nothing |
| XState Store 3.0.0 | `createStore({ context, on })` replaces `createStore(context, transitions)`. The adapter reads stores of both forms |
| XState Store 3.5 and later | Atoms, `store.select()`: reported with `reportXStateStore()`. Asynchronous atoms from 3.9 |
| XState Store 3.14 and later | `store.with(extension)`: report the store it returns. `undoRedo`'s history is left out of what is shown |
| XState Store 3.17 and later | The `persist` extension: `hydrated`, and the hydration as `__persist.rehydrate` from `persist` |
| XState Store 4 | `enqueue.trigger`: the events a transition triggers are one report. The React hooks move to `@xstate/store-react`, which hands over the same stores |

`@xstate/react` plays no part in what is reported: the adapter reads the actor, not the components. What React's StrictMode does to an actor is on [Actors, labels and React](/libraries/xstate/actors#use-machine).

<p class="next">Next <a href="/libraries/xstate/engine">What the engine adds</a></p>
