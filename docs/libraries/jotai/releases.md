---
title: The Jotai releases the adapter is tested on
description: Every release of Jotai from 2.0.0, Jotai 3 included, is run against the adapter's tests, and each new one the day it is published; what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of Jotai since 2.0.0, Jotai 3 included, is installed on its own and run against the adapter's tests. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="jotai" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily). The tests of families run with every `atomFamily()` the run has that can list its members: that of `jotai/utils` where the release has one, and that of the `jotai-family` package.

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading Jotai changes nothing in your code. The adapter imports nothing of Jotai: it uses the store you hand it, through the part of the store every release since 2.0.0 has (`get`, `set` and `sub`), and the two methods a family that lists its members has (`getParams()` and `unstable_listen()`).

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where Jotai itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| 2.0.0 to 2.8.4 | Jotai writes a `status` on an async atom's promise, which is shown beside the tag: `{ "__type": "Promise", "value": { "status": "pending" } }` |
| 2.0.0 to 2.9.1 | `atomFamily()` of `jotai/utils` cannot list its members: `reportJotaiFamily()` throws an error that says so. A member can still be reported on its own with `reportJotaiAtoms()`, under a label you give it |
| 2.7.2 to 2.8.4 | Jotai runs an atom's `onUnmount` again for every call of the same unsubscribe. The adapter calls each once, so nothing shows |
| 2.9.0 to 2.9.3 | The store hands an async atom one promise for all its requests. A request that replaces another reports nothing until the promise settles, rather than a new pending event. [A request that replaces another](/libraries/jotai/async#replaced) |
| Before 2.9.0 | Jotai tells listeners of what a write that threw had changed only later, or not at all. The adapter looks for it itself as the write throws, so it is reported with that write's action on every release |
| Before 2.10.3 | Jotai does not tell a new listener of what mounting wrote. The adapter looks for it itself, so an `onMount` write is reported on every release |
| 2.9.2 to 2.20.x | `atomFamily()` of `jotai/utils` lists its members, and works with `reportJotaiFamily()`. Deprecated from 2.16.0 in favor of `jotai-family` |
| 2.12.2 and later | An `onMount` that throws makes `reportJotaiAtoms()` throw an `AggregateError` whose `errors` hold it; before, the error itself |
| Jotai 3 | `atomFamily()` is gone from `jotai/utils`: use the `jotai-family` package, which `reportJotaiFamily()` takes. `loadable()` is gone too: `unwrap()` remains. An `onMount` that throws is an `Error` with `errors`, since the runtime has no `AggregateError` |

Jotai's React bindings play no part: the adapter reads the store, not the components, and `useAtom` and `useSetAtom` write through the store's `set` on every release.

<p class="next">Next <a href="/libraries/jotai/engine">What the engine adds</a></p>
