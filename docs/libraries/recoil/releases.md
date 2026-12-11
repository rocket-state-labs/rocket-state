---
title: The Recoil releases the adapter is tested on
description: Every release of Recoil from 0.0.11 to 0.7.7 is run against the adapter's tests, on React 18; what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every release Recoil published from 0.0.11, the first whose snapshots list their atoms, to 0.7.7, the last, is installed on its own and run against the adapter's tests. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="recoil" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and moving between Recoil releases changes nothing in your code. The adapter uses the part of Recoil's API every release since 0.0.11 has (`useRecoilTransactionObserver_UNSTABLE`, `useRecoilCallback`, a snapshot's `getNodes_UNSTABLE` and `getInfo_UNSTABLE`), and asks for what came later by its name. Recoil renders on React up to 18, and the tests run every release on React 18.

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where Recoil itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| Before 0.2.0 | Recoil keeps a selector that is loading with its promise: with `selectors`, it is reported loading, even when its only reader suspends on its first render |
| 0.2.0 to 0.4.1 | Recoil keeps nothing of a selector that is loading, and does not yet tell which mounted components read it: such a selector is reported once it settles, not while it loads |
| Before 0.3.0 | Every member of an `atomFamily` has a selector of Recoil's as its default: each is reported once it is set. Recoil's own `__atomFamily/Default` nodes are left out |
| 0.2.0 to 0.5.2 | Recoil stops updating under React 18's StrictMode, with no reporter too: a set leaves the screen and every transaction observer as they were. From 0.6.0, each change is reported once under StrictMode |
| 0.4.0 and later | `useRecoilTransaction_UNSTABLE`: a transaction that sets two atoms is two events, in the order it set them |
| Before 0.5.0 | An atom fails through a default promise that rejects: it is reported as a promise, then with its error |
| 0.5.0 and later | A selector that is loading is reported as a promise while it loads, known by the components that read it. `useRecoilRefresher_UNSTABLE`, whose new value is reported as any change |
| 0.7.0 and later | An atom's default may be a loadable, and the atom takes its state: an error loadable is reported as the error. Before, the atom holds the loadable itself as its value |

React and React DOM play no part beyond what Recoil asks of them: the adapter reads the root, through Recoil's own hooks.

<p class="next">Next <a href="/libraries/recoil/engine">What the engine adds</a></p>
