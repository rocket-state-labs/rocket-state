---
title: React 16.8 to 19
description: Which React versions Rocket State supports, how one build covers them all, and how new React releases are checked every day.
---

# React 16.8 to 19

<p class="lede">One build of Rocket State runs on every React from 16.8.0, the first with hooks, to 19. You do not pick a version of the library to match your version of React, and you do not have to upgrade React to adopt it.</p>

<ReactVersions />

Not a sample of React's versions: every stable release from 16.8.0 to the newest has run the whole test suite, with its coverage thresholds, in a container of its own. Each new release is run the day it appears. Every release verified so far is below, and the project README counts them by major.

<VerifiedReleases lines="react" />

The core (`rocket-state`), `rocket-state/async`, `rocket-state/reducer`, `rocket-state/collections` and `rocket-state/devtools` do not depend on React at all. Of the library's own entries only `rocket-state/react` and `rocket-state/collections/react` do, and of the adapters those of React's hooks and of Recoil.

## How one build covers every version

- **React is a peer dependency: `"react": ">=16.8.0"`.** It is marked optional, so a project that never imports `rocket-state/react` does not need React installed.
- **`useSyncExternalStore`, React's own hook for outside stores.** On React 18 and later the bindings use the hook built into React. That is what gives tear-free reads under concurrent rendering. React 16.8 and 17 do not have it, and render in one go, so a store cannot change in the middle of a render there; on them Rocket State does the same job with a few lines of its own. No extra package is installed for either.
- **The classic JSX runtime.** The bindings call `React.createElement` directly, because React 16.8 has no `react/jsx-runtime`.
- **Public APIs only.** No React internals, no undocumented fields, and no branches on the React version.

## What differs between versions

Almost nothing, and nothing in Rocket State's API.

| Behaviour | React 16.8 and 17 | React 18 and 19 |
| :-- | :-- | :-- |
| `<StrictMode>` mounts effects twice in development | No | Yes. `useSatellite()` and `useAsyncPod()` are built for it: exactly one satellite or request stays live |
| Transitions (`startTransition`, `useDeferredValue`) | Not available | Available. See the transitions note on [`useSyncedPod()`](/learn/react/synced-pod#usesyncedpod) |
| Updates outside event handlers are batched by React | No | Yes |

In every version, several pod writes inside one [`launchPods()`](/learn/state/launch-pods#launchpods) reach each component once.

## React Compiler {#react-compiler}

The React Compiler rewrites your components when your app is built, so that parts of them are cached between renders. Rocket State works with it, and nothing in your code changes.

`usePodValue()`, `<Satellite>`, `<Satellite.Each>` and the other hooks subscribe to pods themselves. They do not rely on the component around them re-rendering, so a cached element or a cached function around them changes nothing.

Two things are worth knowing:

| What you write | Without the compiler | With the compiler |
| :-- | :-- | :-- |
| `usePodValue(() => ...)` with an inline selector | The selector runs again on every re-render | The compiler keeps one function while the props and state it uses are unchanged, so the selector runs less often. The result is the same |
| `pod$.get()` in the body of a component | Does not subscribe. The value is refreshed whenever the component re-renders for another reason | Does not subscribe, and the compiler may keep the first value for as long as the component is mounted |

The second row is a mistake either way: in a component, read with [`usePodValue()`](/learn/react/use-pod-value#usepodvalue) or inside a [`<Satellite>`](/learn/react/satellite#satellite). The compiler only makes the mistake show up sooner.

The compiler also expects a value used during render to come from props, state, context, a hook or module scope. Pods fit: a pod is one object that never changes identity. A pod that a component finds on some other object that is changed during render is outside those rules, with or without Rocket State.

How this is checked:

- The React test suite runs a second time with its components rewritten by the compiler, and the run fails if they were not really compiled.
- It runs a third time with Rocket State's own React code compiled as well, which is what happens when a bundler is told to compile `node_modules`. The components that track pods opt out of compilation (`'use no memo'`), so they keep working there.
- A Next.js App Router app is built with `reactCompiler: true` and exercised in a real browser.

These checks use React 19 and version 1.0 of the compiler. The compiler can also target React 17 and 18 through a separate runtime package; that combination is not tested.

## Every new React release is tested

A scheduled workflow runs every day:

1. It lists every stable React release from 16.8.0 on and compares it with the versions already verified.
2. For each new one it installs that `react` and `react-dom` on their own, with install scripts switched off, and runs the full test suite, with the coverage thresholds.
3. If the suite passes, it opens a pull request that adds the version and the date to the record this page and the README's table are made from, and a maintainer merges it.
4. If it fails, it opens an issue titled `Compatibility failure with React <version>`, and closes it once a later run passes. (A run opens five such issues at most, and lists any others in one summary.)

The release is tested inside a container with no network, in a job that can only read the repository. The pull request and the issue are written by a second job, which installs nothing and runs no test, so the code of a new release never runs next to a token that can write.

Every pull request also runs the suite against 16.8.0, 17.0.2, 18.3.1 and 19.0.0, runs the React Compiler checks, and builds the Next.js app. The state libraries the adapters support are checked the same way: a second daily workflow runs each new release of Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, XState Store and TanStack Query against its adapter's tests, and every pull request runs the adapters against pinned releases of each library. See [Every release of every library, tested](/why/adapter-compatibility).

## Good to know

- **React Native** uses the same entry point. See [React Native and Expo](/learn/react/react-native).
- **Server rendering** works from the same build, and is checked by building a Next.js App Router app against the published files. See [Server rendering and Next.js](/learn/react/server-rendering).
- **Pre-releases are not tested.** Canary, beta and release-candidate versions of React are skipped by the daily check.

<p class="next">Next <a href="/why/trade-offs">Trade-offs, and why we made them</a></p>
