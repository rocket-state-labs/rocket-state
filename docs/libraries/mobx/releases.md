---
title: The MobX releases the adapter is tested on
description: Every release of MobX from 6.0.0 is run against the adapter's tests, and each new one the day it is published; what differs between MobX 6 and 7.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of MobX since 6.0.0 is installed on its own and run against the adapter's tests. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="mobx" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading MobX changes nothing in your code. The adapter imports a few functions of the MobX your app already has (`toJS`, `spy`, `Reaction`, `onReactionError`, and the checks of what is observable), which every MobX since 6.0.0 has. MobX is a peer dependency: the package never brings a copy of its own, so the store the adapter reads is your app's.

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where MobX itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| MobX 6.0 and 6.1 | `toJS` copies data only: a store's methods are never in the state |
| MobX 6.2 and later | `toJS` copies the methods of an `observable({ ... })` (and of `useLocalObservable()`) and the arrow-function fields `makeAutoObservable` makes actions: the server shows each as a function. [`omit`](/libraries/mobx/options#omit) leaves them out |
| MobX 6, with TypeScript's `experimentalDecorators` | `@observable` and `@computed` with `makeObservable(this)` in the constructor: read as any store, and `computeds` finds the decorated getters. MobX 7 no longer takes these decorators |
| MobX 6.11 and later | Standard decorators: `@observable accessor` and `@computed`, kept on the class's prototype. `computeds` finds a decorated getter there. With `omit`, the accessor fields are copied |
| MobX before 7.1.0 | `toJS` leaves `@observable accessor` fields out: without `omit`, neither such a field nor a change of it alone is reported |
| MobX 7.1.0 and later | `toJS` copies `@observable accessor` fields, so they are reported like any other |
| MobX 7.0.0 and 7.0.1, in Node | The ES module build Node imports reads `process.env.NODE_ENV` at every call: where there is no `process`, MobX itself throws, and while `NODE_ENV` is `production` its spy is a no-op, so no action is named. 7.0.2 reads it once, as it loads |
| Any production build of MobX | MobX has no spy there: every change is reported, with no action |

`mobx-react-lite` and `mobx-react` play no part: the adapter reads the store, not the components. What an `observer` component throws as it renders goes to React, on every version: [What a reaction threw](/libraries/mobx/what-the-agent-reads#reaction-errors).

<p class="next">Next <a href="/libraries/mobx/engine">What the engine adds</a></p>
