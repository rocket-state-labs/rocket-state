---
title: Questions people ask
description: Short, honest answers to what developers ask before adopting Rocket State, including what it does not do.
---

# Questions people ask

<p class="lede">Short answers, each with a link to the page that proves it. Near the end is what Rocket State leaves to other tools, so you can tell in a minute whether it fits.</p>

## Can my coding agent use it? {#agents}

Yes, and this is what it was built for. Add `enable({ mcp: {} })` to your app in development and run `npx rocket-state mcp`. Claude, Codex, Cursor or any other MCP client can then read your app's current state, every change since its last look, the origin of each one you name and what it woke up. No tool it is given can write your state. See [Give your agent your state](/agent/).

## Our state is in Redux or Zustand. Can the agent still see it? {#other-libraries}

Yes, without moving anything. Keep your store where it is, give it a label, and turn the session on with `rocketStateMcp.enable()`. Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState and XState Store, TanStack Query and React's own hooks each have an adapter of one call, and `reportStore()` takes any other store with a `subscribe` and a `getSnapshot`. The agent reads that state and every change with the same tools as a pod's, with the action that made it where the library names one: a Redux action, a MobX action, an XState event, a TanStack Query fetch. `reportErrors()` adds what threw. Your app loads none of Rocket State's engine. See [Every library your agent can read](/libraries/).

## Do I need a provider or any setup? {#setup}

No. Install the package, create a pod in a module, read it in a component. There is no provider to wrap your app in, no store to configure and no code generation.

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const theme$ = pod('dark');

export function ThemeLabel() {
  return <span>{usePodValue(theme$)}</span>;
}
```

## How is this different from a store with selectors? {#selectors}

A selector store tells every subscriber about every change and lets each one decide, by running its selector, whether it cares. Rocket State knows who read what, so it tells only the readers of the field that changed.

In practice you stop writing selectors for fields: `usePodValue(state$.user.name)` subscribes to that one string. You still write a function when you want to compute something: `usePodValue(() => cart$.items.get().length > 0)`. See [Read state in a component](/learn/react/use-pod-value#usepodvalue).

## Is this "signals"? {#signals}

It is the same family of idea: values that remember their readers. Three things are particular to Rocket State.

- **One pod holds a whole tree.** You do not create a signal per field. `pod({ user: { name: 'Ada' } })` gives you `state$.user.name` as its own pod, created the first time you reach for it.
- **Values are plain immutable snapshots.** `.get()` returns ordinary objects and arrays, never proxies, and a changed value always has a new reference. `React.memo` and dependency arrays keep working. See [How it works](/learn/how-it-works#pod).
- **It works through React's public API.** Components subscribe with `useSyncExternalStore` (React's own on 18 and 19, the package's own version of it on 16.8 and 17), on every React from 16.8 to 19.

## Can I mutate state directly, as in MobX or Valtio? {#mutation}

No. You write through a pod: `state$.user.name.set('Grace')`. The write builds new objects along the path to the change and shares everything else, so you never spread a parent object yourself, and nothing you were handed earlier changes under you.

## Can I use it next to the library I have now? {#side-by-side}

Yes. Pods are plain module values and need no provider, so they sit next to Redux, Zustand, Context or anything else. `useSyncedPod()` brings a value from another library's hook into a pod within the same render, so you can move one screen at a time. See the [Coming from](/from/redux-toolkit) pages and [Bring props and other hooks into pods](/learn/react/synced-pod#usesyncedpod).

## Does it work with server rendering, Next.js and React Native? {#platforms}

Yes to all three, from the same build.

- Nothing touches `window`, `document` or `localStorage` when the package is imported. A Next.js App Router app is built against the package and checked in a browser on every change. See [Server rendering and Next.js](/learn/react/server-rendering).
- The React Compiler is supported and tested. See [React Compiler](/why/react-compatibility#react-compiler).
- React Native uses the same `rocket-state/react` entry, and persistence works with `AsyncStorage`. See [React Native and Expo](/learn/react/react-native).

## How do I debug it? {#debugging}

Give a pod, satellite or hook an `identify` label and it shows up in the Redux DevTools extension you may already have. Each report is named after the API you called (`usePod/Draft`, `satellite/Save draft`) and each reaction lists the pods that triggered it (`Cart.items`). See [Debug with Redux DevTools](/learn/practice/devtools).

## How do I test code that uses it? {#testing}

Pods are plain values, so most tests need no setup at all: write, then assert. Reactions run synchronously when a write finishes, so there is nothing to await. Call `restorePods()` in `afterEach` to put every pod back to the value it was created with. See [Test your state](/learn/practice/testing).

## Is it fast? Is it small? {#numbers}

Both have measured answers, against eight state libraries, and every result is published, the ones where a smaller library is ahead included. [Speed, memory and startup](/why/speed) opens with the count of tests it leads; [Bundle size](/why/bundle-size) charts what each library adds. The benchmark is in the repository, and `pnpm bench:report` runs it on your own machine.

## How mature is it? {#maturity}

Rocket State is new: it does not have years of production use behind it yet. What it has instead is every check below, run in the open on every change:

- **Coverage of 98%** on statements, branches, functions and lines, enforced in CI.
- **Four React versions.** The whole suite runs against React 16.8.0, 17.0.2, 18.3.1 and 19 on every pull request, and against each new React release daily. See [React 16.8 to 19](/why/react-compatibility).
- **Randomized tests.** Seeded sequences of writes are checked against a plain model of what the state should be, for values, lists, computed pods and a list on screen.
- **The published files, not only the source.** A Next.js app (with and without the React Compiler) and a React Native app are built from the packed library.
- **Size limits** for every entry point, checked in CI.
- **Semantic versioning**, with each version worked out from the commit history. The first releases are pre-releases (alpha, then beta), and until the first full release a new version may change the API.

It is also cheap to find out for yourself. Pods need no provider and sit next to the library you have, so you can move one screen and leave everything else in the app as it is. See [Can I use it next to the library I have now?](#side-by-side)

## What does it leave to other tools? {#limits}

Rocket State does one job: state, and telling exactly the right code about it. The jobs next to that one it leaves to tools built for them, and each of those choices is explained on [Trade-offs, and why we made them](/why/trade-offs).

| It leaves | So you |
| :-- | :-- |
| Caching server data by key | Run a data-fetching library beside it. [Why](/why/trade-offs#requests) |
| Suspense for data | Read `isLoading`, `error` and `data`, the same on every React. [Why](/why/trade-offs#loading) |
| Rewriting state from DevTools | Go back in code, with `.snapshot()` and `.restore()`. [Why](/why/trade-offs#read-only-tools) |
| Assigning to state | Call `.set()`, which is how only the right code is told. [Why](/why/trade-offs#writes) |

## What is the licence? {#licence}

MIT.

<p class="next">Next <a href="/why/speed">Speed, memory and startup</a></p>
