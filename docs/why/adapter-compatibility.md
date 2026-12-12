---
title: Every release of every library, tested
description: Which releases of Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, XState Store and TanStack Query the adapters support, how each one is tested, and how a new release is tested the day it appears.
---

# Every release of every library, tested

<p class="lede">The adapters report Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, XState Store and TanStack Query to the MCP server. Not a sample of their versions: every published release of each, from the oldest the adapter supports to the newest, is installed in a container of its own and run against that adapter's tests. A new release is run the day it is published.</p>

<VerifiedReleases />

Every figure is read from the record those runs write, `compatibility/verified.json` in the repository, which also generates the table in the project README. A library still being worked through is marked as such, and its releases appear as they pass.

## What is supported {#supported}

Every release from the oldest each adapter supports, and every release after it as it is published, with one import path per library:

<div class="table-scroll">

| Library | Import path | From |
| :-- | :-- | :-- |
| [Redux, Redux Toolkit](/libraries/redux/releases) | `rocket-state/adapters/redux` | Redux 1.0.0, Redux Toolkit 1.0.3 |
| [Zustand](/libraries/zustand/releases) | `rocket-state/adapters/zustand` | 0.0.1 |
| [MobX](/libraries/mobx/releases) | `rocket-state/adapters/mobx` | 6.0.0 |
| [Valtio](/libraries/valtio/releases) | `rocket-state/adapters/valtio` | 1.0.0 |
| [Jotai](/libraries/jotai/releases) | `rocket-state/adapters/jotai` | 2.0.0 |
| [Recoil](/libraries/recoil/releases) | `rocket-state/adapters/recoil` | 0.0.11 |
| [Legend-State](/libraries/legend-state/releases) | `rocket-state/adapters/legend-state` | 1.2.0, and 3.0.0-alpha.35 |
| [XState, XState Store](/libraries/xstate/releases) | `rocket-state/adapters/xstate` | XState 5.0.0, XState Store 1.0.0 |
| [TanStack Query](/libraries/tanstack-query/releases) | `rocket-state/adapters/tanstack-query` | 4.0.0 (`@tanstack/query-core`, which every binding re-exports) |
| [React's own hooks](/libraries/react/releases) | `rocket-state/adapters/react` | React 16.8.0 |
| [Any other store](/reference/adapters#reportstore) | `rocket-state/adapters` | Anything with a `subscribe` and a `getSnapshot` |

</div>

- **One adapter covers every version.** You never pick an adapter to match your version of a library, and upgrading the library changes nothing in your code.
- **Most adapters import nothing of their library.** They read the store you hand them, so they run on the copy of the library your app already has. The MobX, Valtio and Recoil adapters import a few functions of the library your app installs.
- **Stable releases are followed, and Legend-State 3's pre-releases.** Version 3 of Legend-State has no stable release yet, so its `alpha`, `beta` and `next` releases are run, in that order; its stable releases will be from the day it has one.
- **A release its own author published in a form that cannot load is left out**, and named under its library above with the reason.

## How each release is tested {#daily}

Every release goes through the same steps, whether it is a library's first or the one published this morning:

1. The list of every published release of each library, from the oldest supported one on, is compared with the record.
2. Each release not in the record is installed in a container of its own, with install scripts switched off, checked to be exactly that version, and run against its adapter's tests. The container that runs the release's code has no network, and sees only a copy of the repository.
3. A release that passes is added to the record with the day, in a pull request that a maintainer merges. This page and the README are generated from that record, so neither is ever typed by hand.
4. A release that fails opens an issue titled `Compatibility failure with <library> <version>`. It is run again every day, and the issue is closed by the run it passes.

A scheduled workflow does this every day, so a new release is tested the day it appears. The work is split between two jobs. The first runs the releases: its token can only read the repository, and the releases run in containers that see none of it, so the code of a new release never runs next to anything that can write. The second records the result and opens the pull request or the issue; it installs nothing and runs no test.

Every pull request to Rocket State also runs each adapter against the releases marked under its library, spread across each library's major versions and the releases where its behavior changed.

The same policy covers React: the whole test suite runs against every new React release the day it appears, and against one release of each React major version on every pull request. See [React 16.8 to 19](/why/react-compatibility#every-new-react-release-is-tested). React's own hooks, reported through `rocket-state/adapters/react`, are part of that suite, so they are tested on every one of those releases.

## Good to know, library by library {#by-library}

The adapters behave the same on every release. Where a library itself changed between versions, this is what you will notice:

- **Zustand before 3.** `create()` returns `[useStore, api]`: hand the `api` to [`reportZustandStore()`](/libraries/zustand/reference#reportzustandstore). From Zustand 3 on, hand it the hook, or a store made with `createStore()`. The hook of Zustand 3.0.0 to 3.5.3 needs `@babel/runtime` installed beside it, in any app.
- **MobX action names need a development build of MobX.** They come from MobX's `spy`, which a production build leaves out. A field declared with `@observable accessor` is reported from MobX 7.1.0 on, as MobX's `toJS` copies it from then.
- **Valtio 1 and 2 report a promise differently.** Valtio 2 keeps the promise in its snapshot, written as a promise (`{ __type: 'Promise' }`) until it settles. Valtio 1 puts the value it settled with there, and reports a change as it settles.
- **Recoil is run on React 18.** Recoil does not run on React 19, so its adapter's tests load React 18 for it. Before Recoil 0.3.0, an atom of an `atomFamily` whose default is a function is reported only while it holds a value of its own, as Recoil made that default a selector.
- **Legend-State 1 and 2 keep an observable placed inside another as the observable itself**, linked to nothing, and the outer one's report cannot show its value: report the inner one under a label of its own. Before 1.9.0 the same is true of a `computed()` placed inside an observable. Version 3 links it, so it is reported by its value.
- **Legend-State 3 says where a change came from**: `sync` for a sync plugin's remote data, `persist` for persisted data. Versions 1.10.0 to 2.x say so when the app hands over `internal.globalState` as `loadingState`.
- **XState 5.** The adapter reads XState's inspection API, which XState 5 introduced. An XState 4 actor is reported through `reportStore()`, with `actor.subscribe`: [the recipe](/reference/adapters#recipe-xstate-4).
- **XState Store names the event from 2.2.0 on**, the first release with `store.inspect()`. Before it, each change is reported with what it changed, without the event.
- **TanStack Query 4 calls a pending query `loading`**: the adapter shows `pending`, as version 5 does. A failed try carries its count and reason from 4.13.0 on.

<p class="next">Next <a href="/why/faq">Questions people ask</a></p>
