---
title: The Redux and Redux Toolkit releases the adapter is tested on
description: Every release of Redux from 1.0.0 and of Redux Toolkit from 1.0.3 is run against the adapter's tests, and each new one the day it is published; what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of Redux since 1.0.0, and of Redux Toolkit since 1.0.3, is installed on its own and run against the adapter's tests. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="redux,redux-toolkit" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading Redux changes nothing in your code. The adapter imports nothing of Redux: it reads the store you hand it, through the part of Redux's API every version since 1.0.0 has (`getState()`, `subscribe()`, and a middleware's `getState`).

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where Redux itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| Redux 1 and 2 | `combineReducers` makes a new root object for every action. The reporter compares the top-level values instead, so an action that changed nothing, and a state changed in place, read as on later versions |
| Redux before 3.1 | `createStore` takes no enhancer: `applyMiddleware(reporter)(createStore)(reducer)` |
| Redux 3, in TypeScript | Its types want a middleware to return the very action it is given: cast the reporter, `reporter as Middleware` |
| Redux 4 and later | `getState()` throws while a reducer runs, and Redux refuses a reducer that dispatches. The reporter reports that refusal once, for the action the reducer dispatched |
| Redux 5 | An action whose `type` is not a string is refused, and reported as a failed dispatch. `createStore` is marked deprecated; `legacy_createStore` is the same function |
| Toolkit 1.0.3 to 1.3 | `middleware` takes the list itself: `[...getDefaultMiddleware(), reporter]`. The function form came in 1.4.0 |
| Toolkit 1.x | Reselect 4: a selector remembers one call, so give `selectors` those that take the state alone |
| Toolkit 1.6 and later | RTK Query, whose cache and actions are reported as any other: put the reporter after the API's middleware |
| Toolkit 1.9 | `api/internalSubscriptions/subscriptionsUpdated` comes a moment after a subscription. `autoBatchEnhancer` is there to add, and changes only what `reportReduxStore()` hears |
| Toolkit 2 | `autoBatchEnhancer` is on by default (the same note). `subscriptionsUpdated` comes about half a second later. `combineSlices()` and `inject()`: an injected slice is reported with the next action. A slice's `selectors` take the root state, and the one of a slice not injected yet throws, which is reported as its error |
| Toolkit 2.14 and later | RTK Query dispatches `api/config/middlewareRegistered`, which the reporter sees only after the API's middleware |

React Redux plays no part: the adapter reads the store, not the components. Every version of it, on every React from 16.8, works as before.

<p class="next">Next <a href="/libraries/redux/engine">What the engine adds</a></p>
