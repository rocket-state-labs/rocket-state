---
title: The Zustand releases the adapter is tested on
description: Every release of Zustand from 0.0.1 is run against the adapter's tests, and each new one the day it is published; the one release left out and why, and what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of Zustand since 0.0.1 is installed on its own and run against the adapter's tests, with every middleware the release has. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="zustand" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading Zustand changes nothing in your code. The adapter imports nothing of Zustand: it reads the store you hand it, through what every version has (`getState()`, `subscribe()`, and the `set` and store a middleware is handed), and asks for each newer part (`persist`'s hydration functions, `getInitialState()`) before it uses it.

**One release is left out: 1.0.5.** It was published without its files: its `package.json` names a main file the package does not hold, so nothing can import it, with the adapter or without.

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where Zustand itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| Before 0.2.1 | A middleware is handed no store: `zustandReporter()` hands the function on and reports nothing. Use `reportZustandStore()` |
| Before 3 | `create()` returns `[useStore, api]`: hand `reportZustandStore()` the `api`. `setState(state, true)` merges, as there is no replacing yet |
| 1.0.0 | `devtools` and `redux` arrive |
| 3.0.0 to 3.5.3 | Zustand's hook needs `@babel/runtime` installed beside it, or a global `regeneratorRuntime`, in any app. `zustand/vanilla` loads without it |
| 3.1.0 | `devtools` takes a write's name, the third argument of `set`, in its code and its types |
| 3.2.0 | `combine` and `persist` arrive |
| Before 3.6.6 | `devtools` puts a `setState` of its own on the store after the reporter, which passes a `store.setState()` on without its name: that change has no action. The writes of the store's own functions keep theirs. `redux` hands its actions to `set` from 3.6.6 |
| 3.6.3 | `persist`'s `hasHydrated()`: `zustandReporter()` marks hydrations `persist` from here |
| 3.6.5 | `onHydrate` and `onFinishHydration` as they are now: `reportZustandStore()` marks hydrations from here |
| 4.0.0 | `immer` arrives (with `immer` installed) |
| 4.2.0 | The `storage` option. On 4.2.0 alone, `persist` waits for a promise even from synchronous storage, so the hydration comes after the store is made, with the origin `persist`, for `reportZustandStore()` too |
| 4.5.0 | `getInitialState()`: a reset is marked `reset` from here. `skipHydration` is read, so a store waiting for its `rehydrate()` is not taken for one being hydrated |

The adapter's types fit those of Zustand 3.7, 4.5 and 5, in every position, with no cast. React plays no part: the adapter reads the store, not the components. Every React a release of Zustand supports works as before.

<p class="next">Next <a href="/libraries/zustand/engine">What the engine adds</a></p>
