---
title: Install
description: Add Rocket State to a project and pick the import paths you need.
---

# Install

<p class="lede">One package, eighteen import paths: seven for the library, and eleven that show your coding agent the state you keep in another library. Import only what you use; everything else stays out of your bundle.</p>

::: code-group

```sh [pnpm]
pnpm add rocket-state
```

```sh [npm]
npm install rocket-state
```

```sh [yarn]
yarn add rocket-state
```

:::

```ts
import { pod, satellite, liftoff, launchPods, restorePods } from 'rocket-state';
import { usePodValue, Satellite } from 'rocket-state/react';
import { asyncPod } from 'rocket-state/async';
import { reducerPod } from 'rocket-state/reducer';
import { rocketStateReduxDevTools, broadcast } from 'rocket-state/devtools';
import { enableMapsAndSets } from 'rocket-state/collections'; // or 'rocket-state/collections/react'
import { rocketStateMcp } from 'rocket-state/adapters'; // and 'rocket-state/adapters/redux', '/zustand', ...
```

- **It is in alpha.** The version is `0.1.0-alpha`, and the commands above install the newest release.
- **No dependencies.** Installing it installs nothing else.
- **React is optional.** It is a peer dependency (16.8.0 or later, including 18 and 19) that only the paths made for React need.
- **Types are in the package.** There is no `@types` package to add.

## What you ship {#what-you-ship}

Each import path is built and measured on its own. The bar is the size its build is held to, with the core it contains shown inside it:

<EntryPoints />

| Import path | What it gives you | Needs React |
| :-- | :-- | :-- |
| `rocket-state` | `pod`, `refPod`, `satellite`, `liftoff`, `launchPods`, `restorePods`, `origin`, `persist`, every public type | No |
| `rocket-state/react` | `usePodValue`, `usePod`, `useRefPod`, `useReducerPod`, `useAsyncPod`, `useSyncedPod`, `useSatellite`, `Satellite` (with `Satellite.Each`), `startHydration` | Yes |
| `rocket-state/async` | `asyncPod`, `onCancel` | No |
| `rocket-state/reducer` | `reducerPod` | No |
| `rocket-state/devtools` | `rocketStateReduxDevTools`, `broadcast` | No |
| `rocket-state/collections` | `enableMapsAndSets`: a pod per entry of a `Map` or a `Set` | No |
| `rocket-state/collections/react` | `enableMapsAndSets`, which also lists a `Map` or a `Set` in `<Satellite.Each>` | Yes |

The paths share one copy of the core, so the figures do not add up. What the library adds to a real app, next to nine others, is measured on [Bundle size](/why/bundle-size).

The adapters are drawn on the same scale. None of them holds any of the engine:

<AdapterEntries />

| Import path | What it gives you | Needs |
| :-- | :-- | :-- |
| `rocket-state/adapters` | `rocketStateMcp`, the switch of an app that keeps its state in other libraries, its `broadcast`, `reportStore` for any other store, and `reportErrors` | Nothing |
| `rocket-state/adapters/redux` | `reduxReporter`, `reportReduxStore`: Redux and Redux Toolkit | Nothing |
| `rocket-state/adapters/zustand` | `zustandReporter`, `reportZustandStore` | Nothing |
| `rocket-state/adapters/mobx` | `reportMobxObservable` | `mobx` 6 or later |
| `rocket-state/adapters/valtio` | `reportValtioProxy` | `valtio` 1 or later |
| `rocket-state/adapters/jotai` | `reportJotaiAtoms`, `reportJotaiFamily` | Nothing |
| `rocket-state/adapters/recoil` | `ReportRecoilState`, `useReportRecoilState` | `recoil` 0.0.11 or later, React |
| `rocket-state/adapters/legend-state` | `reportLegendObservable`: Legend-State 1, 2 and 3 | Nothing |
| `rocket-state/adapters/xstate` | `xstateInspector`, `reportXStateActor`, `reportXStateStore`: XState 5 and XState Store | Nothing |
| `rocket-state/adapters/tanstack-query` | `reportQueryClient`: TanStack Query 4 and 5 | Nothing |
| `rocket-state/adapters/react` | `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic` that also report, `useReport`, `Report` and `reportRootErrors` | React |

`mobx`, `valtio` and `recoil` are optional peer dependencies, as React is: your app already has the one it uses. The other adapters are handed your store and import nothing of its library.

## `rocket-state` {#rocket-state}

The engine. It never imports React, so it runs in Node scripts, workers, tests, and any UI framework.

```ts
import { pod, satellite } from 'rocket-state';

const count$ = pod(0);
satellite(() => console.log('count is', count$.get()));
count$.set(1); // logs "count is 1"
```

Start with [Hold a value](/learn/state/hold-a-value).

## `rocket-state/react` {#react}

Hooks and components for React 16.8 through 19, built on `useSyncExternalStore`: React's own on 18 and 19, and the package's own version of it on 16.8 and 17, which have none. JSX in the docs uses the classic runtime (`import React from 'react'`), which every supported version has.

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const count$ = pod(0);

export function Counter() {
  const count = usePodValue(count$);
  return <button onClick={() => count$.set((previous) => previous + 1)}>{count}</button>;
}
```

Start with [Read state in a component](/learn/react/use-pod-value). The tested versions are listed on [React 16.8 to 19](/why/react-compatibility).

## `rocket-state/async` {#async}

Server data as a pod: `data`, `error`, `isLoading` and `isReady`, with cancellation of stale requests built in.

```ts
import { asyncPod } from 'rocket-state/async';

const user$ = asyncPod(async (id: string) => (await fetch(`/api/users/${id}`)).json(), {
  initialArgs: ['user-1'],
});
```

See [Fetch data](/learn/async/fetch-data).

## `rocket-state/reducer` {#reducer}

Redux-style state changes: a reducer, `.dispatch()`, and middleware.

```ts
import { reducerPod } from 'rocket-state/reducer';

type CounterAction = { type: 'add'; step: number };

const counter$ = reducerPod((count: number, action: CounterAction) => count + action.step, 0);
counter$.dispatch((type) => ({ type: type.add, step: 5 })); // type.add is 'add': nothing to import
```

See [Redux-style reducers](/learn/actions/reducers).

## `rocket-state/devtools` {#devtools}

Shows what your state does, to you and to your coding agent. Anything you label with `identify` is reported, and so is every event you send with `broadcast()`: to the Redux DevTools browser extension, and, with `mcp`, to the server your agent reads.

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

Behind that check, a production build carries none of it. See [Give your agent your state](/agent/) and [Debug with Redux DevTools](/learn/practice/devtools).

## `rocket-state/adapters` {#adapters}

Your state stays in Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's own hooks, and your coding agent reads it, and what changed it, through the same MCP server. One switch, and one line per store:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { useCart } from './cart';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable();
  reportZustandStore(useCart, { identify: 'Cart' });
}
```

An app that imports only the adapters loads none of the engine, and behind that check a production build carries nothing of the package but React's hooks, which your components call and which send nothing there. See [Every library your agent can read](/libraries/).

## `rocket-state/collections` {#collections}

One switch that makes a pod of a `Map` or a `Set` a pod of its entries: `users$.get(id)` is the pod of one record, and `selected$.add(id)` writes a `Set`. Call it once, when the app starts.

```ts
import { enableMapsAndSets } from 'rocket-state/collections';

enableMapsAndSets();
```

A React app that shows a `Map` or a `Set` with `<Satellite.Each>` imports the same switch from `rocket-state/collections/react`, which adds the rows of those lists. An app that imports neither ships none of this code. See [Look things up by key](/learn/state/maps-and-sets).

## The command {#command}

The package also ships one command, with nothing more to install:

```bash
npx rocket-state mcp     # the server your coding agent reads your running app through
npx rocket-state skills  # two skills that teach an agent the library, added to your project
```

- **`mcp`** is what `enable({ mcp })` and the adapters report to. An MCP client (Claude, Cursor, Codex) usually starts it itself: [Run the server, connect your agent](/agent/connect#the-server).
- **`skills`** writes the skills into `.claude/skills/` (or `--dir <folder>` for another agent) and offers a section for your `AGENTS.md`; it adds nothing there without asking. If the file ends inside a code block or an HTML comment, that block is closed first, so the section stays a section. Once you said yes, a later run keeps that one section up to date in place, and leaves the rest of the file as you wrote it.

## Good to know

- `package.json` declares `"sideEffects": false`. Importing a path only defines functions, so your bundler can drop every export you do not use.
- `react` and `react-dom` are never bundled into Rocket State's files. Your app always uses its own copy of React.
- The subpaths import the same shared core chunk instead of each embedding a copy of the engine. `rocket-state/collections/react` shares the React bindings' chunks with `rocket-state/react` in the same way.
- Every path ships ESM, CommonJS and their own type files through the `exports` map, so Vite, webpack, Next.js, Metro and TypeScript resolve them directly: with `moduleResolution` set to `bundler`, to `node16` or `nodenext` (from an ES module and from a CommonJS one), and to the old `node10`.
- **One copy in Node, however it is loaded.** `import` and `require` of the package give the same functions there, so an app that imports it next to a dependency that requires it has one engine: one registry for `restorePods()`, satellites that follow every pod. That is also what lets Node `import` the React entry next to React 16.8 and 17. A bundler (Vite, webpack, esbuild, Rollup) takes the ES modules for an `import` and a `require` alike, through the `module` condition of the `exports` map, so a bundle holds one copy too, and one the bundler can shake.
- `rocket-state/package.json` can be imported or required, for tools that read the version.
- No module touches `window`, `document` or `localStorage` when it is imported. Browser globals are read lazily inside the functions that need them, so every path is safe to import during server rendering and in React Native. `rocketStateReduxDevTools.enable()` does nothing when the extension is not installed.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
