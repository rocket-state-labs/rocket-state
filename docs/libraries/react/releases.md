---
title: The React releases the hooks adapter is tested on
description: Every stable release of React from 16.8.0 runs the whole test suite, the hooks adapter's tests included, and each new one the day it is published; what differs between React 16.8, 17, 18 and 19.
---

# Tested releases

<p class="lede">Not a sample of versions: every stable release of React since 16.8.0, the first with hooks, is installed on its own and runs the whole test suite, this adapter's tests included. A new release is run the day it is published. Whichever React your app is on, the hooks have run on it.</p>

<VerifiedReleases lines="react" />

Every figure is read from the record those runs write, `compatibility/verified.json`. How a release is run, in a container with no network: [Every release of every library, tested](/why/adapter-compatibility#daily).

## One entry, every version {#one-entry}

There is no entry to pick for your version, and upgrading React changes nothing in your code. The entry reads React's newer functions where they are (`useActionState`, `useOptimistic`, `captureOwnerStack`) as properties at the call, so it loads on every React from 16.8, and its types read the same with every React's own types.

## What differs between versions {#by-version}

The hooks behave the same on every release. Where React itself changed, this is what you will notice:

| React | What to know |
| :-- | :-- |
| 16.8 and 17 | No root error callbacks: `reportRootErrors()` is never called, and `reportErrors()` reports what is thrown out of React. React computes a reducer's update as it is dispatched; the adapter notes that call, and lists the action with the commit that applies it |
| 16 | React cleans up and sets up effects one component after another: a label two components swap in one commit is numbered |
| 18 | StrictMode remounts every component as it mounts: the report goes on through it, with no ending. `onRecoverableError` reports a hydration mismatch, and React 18 hands over a second one, that the root is rendered again in the browser. `useTransition`, `useDeferredValue` and `useSyncExternalStore` arrive, which `useReport()` reports |
| 18.0 and 18.1 | No component stack is handed to a root's error callbacks: `components` is empty |
| 19 | `useActionState` and `useOptimistic`, and `onCaughtError` and `onUncaughtError`: a boundary's error is no longer thrown again, and only `reportRootErrors()` tells the agent of it. StrictMode calls a reducer twice in a row for each action; the action is listed once |
| 19.1 | `captureOwnerStack()`: every change made from a handler has its `origin`, in development |
| 19.2 | `<Activity>`: a hidden subtree's labels end, and come back when it is shown |
| Before 19 | `useActionState` and `useOptimistic` are not there: calling them throws what calling React's missing hook throws, a `TypeError`. Every other hook works |

React DOM and React Native run the same hooks; [React Native](/libraries/react/tooling#react-native) has what differs there. The React Compiler compiles the components that call them, and they report the same: [The React Compiler](/libraries/react/tooling#compiler).

<p class="next">Next <a href="/libraries/react/engine">What the engine adds</a></p>
