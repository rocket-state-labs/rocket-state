---
title: Every release of every library, tested
description: Which releases of Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil and Legend-State the adapters support, how each one was tested, and how a new release is tested the day it appears.
---

# Every release of every library, tested

<p class="lede">The adapters report Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil and Legend-State to the MCP server. Not a sample of their versions: every release of each, from the oldest the adapter supports to the newest, installed on its own and run against that adapter's tests. A new release is run the day it is published.</p>

<VerifiedReleases />

Every figure is read from the record the daily check writes, `compatibility/verified.json` in the repository, which also generates the table in the project README.

## What is supported {#supported}

Every release from the oldest each adapter supports, and every release after it as it is published, with one import path per library:

| Library | Import path |
| :-- | :-- |
| [Redux, Redux Toolkit](/reference/adapters#redux) | `rocket-state/adapters/redux` |
| [Zustand](/reference/adapters#zustand) | `rocket-state/adapters/zustand` |
| [MobX](/reference/adapters#mobx) | `rocket-state/adapters/mobx` |
| [Valtio](/reference/adapters#valtio) | `rocket-state/adapters/valtio` |
| [Jotai](/reference/adapters#jotai) | `rocket-state/adapters/jotai` |
| [Recoil](/reference/adapters#recoil) | `rocket-state/adapters/recoil` |
| [Legend-State](/reference/adapters#legend-state) | `rocket-state/adapters/legend-state` |
| [React's own hooks](/reference/adapters#react) | `rocket-state/adapters/react` |

- **One adapter covers every version.** You never pick an adapter to match your version of a library, and upgrading the library changes nothing in your code.
- **No adapter imports its library.** Each reads the store you hand it, so it runs on the copy of the library your app already has, and adds none of its own.
- **Stable releases are followed, and Legend-State 3's pre-releases.** Version 3 of Legend-State has no stable release yet, so its `alpha`, `beta` and `next` releases are run, in that order; its stable releases will be from the day it has one.
- **A release its own author published in a form that cannot load is left out**, and named under its library above with the reason.

## How a new release is tested the day it appears {#daily}

A scheduled workflow runs every day:

1. It lists every published release of each library from the oldest supported one on, and compares the list with the record.
2. Each new release is installed on its own, with install scripts switched off, checked to be exactly that version, and run against its adapter's tests.
3. A release that passes is added to the record with the day, in a pull request that a maintainer merges. This page and the README are generated from that record, so neither is ever typed by hand.
4. A release that fails opens an issue titled `Compatibility failure with <library> <version>`. It is run again every day, and the issue is closed by the run it passes.

The work is split between two jobs. The first runs the release, inside a container with no network: the job can only read the repository and holds no token, so the code of a new release never runs next to anything that can write. The second records the result and opens the pull request or the issue; it installs nothing and runs no test.

Every pull request to Rocket State also runs each adapter against the releases marked with a dot, spread across each library's major versions.

The same policy covers React: the whole test suite runs against every new React release the day it appears, and against one release of each React major version on every pull request. See [React 16.8 to 19](/why/react-compatibility#every-new-react-release-is-tested). React's own hooks, reported through `rocket-state/adapters/react`, are part of that suite, so they are tested on every one of those releases.

## Good to know, library by library {#by-library}

The adapters behave the same on every release. Where a library itself changed between versions, this is what you will notice:

- **Zustand before 3.** `create()` returns `[useStore, api]`: hand the `api` to [`reportZustandStore()`](/reference/adapters#zustand). From Zustand 3 on, hand it the hook, or a store made with `createStore()`. The hook of Zustand 3.0.0 to 3.5.3 needs `@babel/runtime` installed beside it, in any app.
- **MobX action names need a development build of MobX.** They come from MobX's `spy`, which a production build leaves out. A field declared with `@observable accessor` is reported from MobX 7.1.0 on, as MobX's `toJS` copies it from then.
- **Valtio 1 and 2 report a promise differently.** Valtio 2 keeps the promise in its snapshot, written as a promise (`{ __type: 'Promise' }`). Valtio 1 puts the value it settled with there, and reports a change as it settles.
- **Recoil is run on React 18.** Recoil does not run on React 19, so its adapter's tests load React 18 for it. Before Recoil 0.3.0, an atom of an `atomFamily` whose default is a function is reported only while it holds a value of its own, as Recoil made that default a selector.
- **Legend-State 1 and 2 keep an observable placed inside another as the observable itself**, linked to nothing, and the outer one's report cannot show its value: report the inner one under a label of its own. Before 1.9.0 the same is true of a `computed()` placed inside an observable. Version 3 links it, so it is reported by its value.
- **Legend-State 3 says where a change came from**: `sync` for a sync plugin's remote data, `persist` for persisted data. Versions 1 and 2 do not say.

<p class="next">Next <a href="/why/trade-offs">Trade-offs, and why we made them</a></p>
