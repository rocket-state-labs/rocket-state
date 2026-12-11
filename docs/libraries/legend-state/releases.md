---
title: The Legend-State releases the adapter is tested on
description: Every release of Legend-State from 1.2.0, and every alpha, beta and next release of version 3 from 3.0.0-alpha.35, is run against the adapter's tests, and each new one the day it is published; what differs between versions.
---

# Tested releases

<p class="lede">Not a sample of versions: every published release of Legend-State since 1.2.0, versions 1 and 2, and every pre-release of version 3 since 3.0.0-alpha.35, its alphas, betas and <code>next</code> releases, is installed on its own and run against the adapter's tests. A new release is run the day it is published. Whichever one your app is on, the adapter has run on it.</p>

<VerifiedReleases lines="legend-state-2,legend-state-3" />

Every figure is read from the record those runs write, `compatibility/verified.json`. Versions 1 and 2 are one line of the record, and version 3's pre-releases the other; version 3's stable releases join it from the day there is one. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One adapter, every version {#one-adapter}

There is no adapter to pick for your version, and upgrading Legend-State changes nothing in the call. The adapter imports nothing of Legend-State: it uses the two methods every observable has had since 1.0.0, `peek()` and `onChange()`, and reads the flags Legend-State hands a listener where they exist. What changes between versions is where the sync state lives, which you hand over: [A synced or persisted observable](/libraries/legend-state/setup#syncstate).

## What differs between versions {#by-version}

The adapter behaves the same on every release. Where Legend-State itself changed, this is what you will notice:

| Version | What to know |
| :-- | :-- |
| Before 1.2.0 | Not supported. Before 1.0.0 a listener is handed the value, not a change; 1.0.0 and 1.1.0 make no observable of a `Map` or a `Set` |
| 1.2.0 to 1.8.x | A `computed()` placed inside an observable stays there as an observable, and the outer one is reported as `{ "__type": "Unserializable" }`. From 1.9.0 it is reported by its value |
| Version 1 | `persistObservable()` returns the sync state: hand that over as `syncState`. A promise placed inside an observable stays a promise, reported as `{ "__type": "Promise" }` |
| 1.2.0 to 1.9.x | No change carries an origin: Legend-State sets no loading flags yet |
| 1.10.0 to 2.x | `internal.globalState` has `isLoadingLocal` and `isLoadingRemote`: hand it over as `loadingState`, and loaded data carries `persist` or `sync`. [Where a change came from](/libraries/legend-state/origins#loadingstate) |
| 1.4.0 and later 1 and 2 | An observable of a primitive placed inside another is written as Legend-State's own object with its bound methods (before 1.4.0, without them) |
| 2.0.0 | `persistObservable()` returns a pair, `[observable, syncState]`: the sync state is its second item |
| 2.0.1 and later 2 | `persistObservable()` returns the observable it was given, with its sync state as `state`: `syncState: todos$.state` |
| 2.0.3 to 2.1.2 | Legend-State calls a remote plugin's `get` apart from the plugin, so a plugin class whose `get` uses `this` loses it. From 2.1.3 it is called on the plugin |
| Versions 1 and 2 | No flag changes as a save starts or ends. A change leaves the pending list only when the remote plugin's save resolves to an object. An observable placed inside another stays the observable itself, and the outer one is not shown while it is there |
| 3.0.0-alpha.35 to 3.0.0-beta.0 | A failed save sets `error` on the sync state only when the observable asks for retries (`retry`). From 3.0.0-beta.1 it always does |
| The 3.0.0-alpha releases | A change leaves the pending list after a save only for an observable also persisted on the device |
| 3.0.0-beta and `next` | A change leaves the pending list after a save that does not fail |
| Version 3 | Every listener is told where a change came from: `sync` and `persist` with no option. `syncState(todos$)` is the sync state. A function inside an observable is a computed child, reported as a function until read. An observable placed inside another is linked, and reported by its value |

`@legendapp/state/react` plays no part: the adapter reads observables, not components. `useSelector()`, `use$()`, `observer()` and the reactive components work as before.

<p class="next">Next <a href="/libraries/legend-state/engine">What the engine adds</a></p>
