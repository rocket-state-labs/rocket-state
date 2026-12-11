---
title: The Valtio releases the adapter is tested on
description: Every release of Valtio from 1.0.0 is run against the adapter's tests, and each new one the day it is published; the four that are left out and why, and what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of Valtio since 1.0.0 is installed on its own and run against the adapter's tests, Valtio 1 and Valtio 2 alike. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="valtio" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading Valtio changes nothing in your code. The adapter uses two functions of `valtio/vanilla`, `subscribe()` and `snapshot()`, which every release since 1.0.0 has, and reads what your release's snapshot holds.

## Four releases left out {#left-out}

Valtio 1.1.1, 1.1.2, 1.1.3 and 1.2.0 are not in the record. Their ES module build imports named exports from `proxy-compare` 2.0.1, which is published as CommonJS only, so Node cannot `import` `valtio/vanilla` from them at all, with the adapter or without it, and the tests cannot run. A bundler, or a `require`, loads them, and the adapter uses nothing they lack.

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where Valtio itself changed, this is what the agent reads differently:

| Version | What to know |
| :-- | :-- |
| 1.0.0 to 1.2.4 | An object that is not a proxy makes Valtio throw at once; later releases print a warning first. Either way the adapter reports nothing, and throws nothing |
| 1.2.9 and later | `proxySet()` is there (`proxyMap()` from 1.2.10) |
| 1.2.9 to 1.7.2 | A `proxyMap()` or a `proxySet()` is written `{}`, as Valtio's own JSON of it is. Its changes are still events |
| Valtio 1 | A pending promise is left out of the snapshot; a settled one is announced by Valtio as a change. What is shown of it differs by release: [the table](/libraries/valtio/promises#valtio-1) |
| 1.7.3 to 1.10.0 | Valtio's snapshot keeps a settled promise out of JSON: its path stays left out, fulfilled or rejected |
| 1.10.1 to 1.13.2 | A rejected promise is written `{ "promiseRejectedWith": reason }` |
| Valtio 2 | A promise stays in the snapshot as it is, and Valtio announces nothing as it settles: the adapter writes it `{ "__type": "Promise" }` while it is pending, and reports the state again as it settles. A component reads it with React's `use()` |

React plays no part: the adapter reads the proxy, not the components. `useSnapshot()` of every release, on every React the release supports, works as before.

<p class="next">Next <a href="/libraries/valtio/engine">What the engine adds</a></p>
