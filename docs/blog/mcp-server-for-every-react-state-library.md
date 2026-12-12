---
title: We Built an MCP Server for Every Major React State Library
description: The same write in eleven stores gives one event shape. An MCP server for Redux, Zustand, MobX, Jotai, TanStack Query and more, and how its adapters are tested.
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - MCP
  - React state
  - Redux
  - Zustand
  - MobX
  - Jotai
  - TanStack Query
  - compatibility testing
takeaways:
  - Many apps keep state, the information an app remembers, in more than one library, and each library needs something to report it before a coding agent can read it.
  - One MCP server reads Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks, each through one adapter call, into one session.
  - An adapter hands over what a store holds and the server works out what changed, so eleven stores gave events of one shape, with the same kind of path.
  - Every release that can be installed, from the oldest an adapter supports, is run against its adapter's tests, and the few releases left out are listed in the record.
  - The native engine reports reactions and the paths that woke them; an adapter reports what its library exposes, and where a library names no cause the event shows what changed.
faq:
  - question: Does my app need Rocket State's own engine?
    answer: No. An adapter loads none of the engine. An app that has pods as well reports both into one session.
  - question: Can the tools change my state?
    answer: No. Six of the server's tools read what the app reported, two turn the server's own listening off and on, and none writes to your app. A change to state goes through the app, as a user's does.
  - question: My library has no adapter. What now?
    answer: If it has a subscribe and a getSnapshot, reportStore() reports it, and the reference has recipes for XState 4, TanStack Query 3, MobX-State-Tree, Nanostores, signals and RxJS.
order: 35
---

Your app remembers things: what is in the cart, whether a drawer is open, what the server last said. That is its state, and a state library, such as Redux, Zustand or TanStack Query, is the code that holds it. Many apps use more than one. A coding agent, an AI tool that edits your code and can drive your running app, reads the page, but the state behind it has to be reported by something.

We built one MCP server (MCP, the Model Context Protocol, is the standard way an agent calls outside tools) that reads state from Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks. Each library reports through an adapter: one call, added beside a store. Below are the same write in eleven stores, how we test every release, and what each adapter reports. We build Rocket State, and a script of ours made every tool call you see.

<BlogVisual id="elevenstores.session" />

## Does the same write look the same in eleven libraries?

In one process and one session, we made one write, "put a fuel cell in the cart", in each of eleven stores: Redux Toolkit, Zustand, MobX, Valtio, Jotai, Legend-State, XState, XState Store, TanStack Query, a store we made by hand, and a pod (Rocket State's own state value). Our script made the server's tool calls, not a model. These are the essential lines (Rocket State <Fact name="elevenstores.release" />, Node <Fact name="elevenstores.node" />):

```js
// One session for the program; the pod makes the bridge the switch.
rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: { port } });
// One call per store:
reduxReporter({ identify: 'Redux' })            // last Redux middleware
zustandReporter({ identify: 'Zustand' })        // wraps the store's creator
reportMobxObservable(mobx, { identify: 'MobX' });
reportValtioProxy(valtio, { identify: 'Valtio' });
reportJotaiAtoms(jotai, { Jotai: cartAtom });
reportLegendObservable(legend$, { identify: 'Legend' });
reportXStateStore(xstateStore, { identify: 'XStateStore' });
reportQueryClient(queryClient, { identify: 'Queries' });
// ...then the same write in each, then our script called list_events and find_in_state.
```

The full example is in the repository:

<RecipeSource path="blog/mcp-server-for-every-react-state-library/eleven-stores.mjs" />

<BlogVisual id="elevenstores.shape" />

The events share a shape (type, action where there is one, path, before and after) and the same kind of path: the label, then where in the value. The values differ as the libraries do: XState and XState Store keep the list under `context`, TanStack Query keeps it under the query's `data`, and Jotai's label is the atom itself. The adapter sends what the store holds, and the server works out what changed, so that part is one piece of code. One call to `find_in_state` with `text: "fuel-cell"` then returned <Fact name="elevenstores.matches" /> matches, one in each store. (Valtio's event sits among the TanStack Query ones because Valtio reports once per turn of writes and our script awaited a fetch.) This capture ran on React 19, which Recoil does not run on, so Recoil is read on React 18 at most; React's hooks have [an article of their own](/blog/debug-usestate-and-usereducer-with-mcp).

<BlogVisual id="elevenstores.console" />

For one click across several stores as a timeline, read [keep your state library and give your AI superpowers](/blog/keep-your-state-library); it shows Redux, Zustand and a pod in order.

## How do we know an adapter works on your version?

Every release that can be installed, from the oldest an adapter supports, is put in a container of its own and run against that adapter's tests. The release's code runs with no network. A scheduled workflow tests each new release the day it appears, and a failure opens an issue. Every pull request also runs each adapter against pinned releases spread across a library's major versions. The record of what passed is `compatibility/verified.json`: <Fact name="elevenstores.adapterReleases" /> library releases across the adapters' lines, and <Fact name="releases.react" /> for React itself.

<BlogFigure caption="Every release the adapters' tests passed, one mark per release, read from the record the daily check writes." wide>
  <VerifiedReleases compact />
</BlogFigure>

Releases whose author published them in a form that cannot load are left out and named with the reason: <Fact name="elevenstores.leftOut" />. XState 4 is not served by the adapter and is reported through `reportStore()`.

The record is the result of each adapter's own tests, run in our CI on every published release of its library.

## What does each adapter report?

| Library | The call | What names the cause of a change |
| :-- | :-- | :-- |
| Redux, Redux Toolkit | `reduxReporter()` | The Redux action |
| Zustand | `zustandReporter()` | The name given to `set()`; `persist` or `reset` as origin |
| MobX | `reportMobxObservable()` | The outermost action, with its arguments |
| Valtio | `reportValtioProxy()` | No action and no origin; one event per turn of writes |
| Jotai | `reportJotaiAtoms()` | The atom written |
| Recoil | `<ReportRecoilState />` | No action and no origin |
| Legend-State | `reportLegendObservable()` | No action; `sync` or `persist` as origin in version 3 |
| XState, XState Store | `xstateInspector()`, `reportXStateStore()` | The event, and the actor that sent it |
| TanStack Query | `reportQueryClient()` | The cache's action: fetch, success, invalidate; `setQueryData` and the like as origin |
| React hooks | `useState`, `useReducer` and others, given `{ identify }` | The reducer's action; for `useState` and `useReducer`, the component that called the setter (React 19.1 and later, in development) |

<BlogVisual id="elevenstores.cause" />

Any store with a `subscribe` and a `getSnapshot` reports through `reportStore()`. For MobX, Jotai and Valtio in depth, read [how to give AI visibility into MobX, Jotai and Valtio](/blog/mobx-jotai-valtio-ai-visibility).

## What was hard to build?

Making the output alike was the easy half. Finding the cause and the moment is the hard half, and each library hides them somewhere else. From the repository's architecture notes:

- **Redux** shows an action only to a middleware (code that sees every action on its way to the reducers), so the reporter is the last one. Listeners run inside `dispatch`, so an action a listener dispatches finishes first, and reporting as each dispatch returned put the outer action last. The reporter now reports in the order the reducers ran.
- **Jotai** tells a listener that an atom changed, never which write changed it, so the adapter wraps the store's `set` and attaches the write only while that call runs.
- **Valtio** is published as ES modules and CommonJS, and Node gave an `import` one and a `require` the other. An early version watched proxies with a copy that never made them; the adapter now imports Valtio the way the app does.
- **Reading a store can change it.** A Jotai subscription mounts an atom and runs its `onMount`, and MobX treats a watched value as observed, so the adapters read values only while a session is on, and you call each report where the session is turned on, in development.
- **Some details are not a public call.** Per the architecture notes, MobX's adapter reads the batch depth through `_getGlobalState().inBatch` because "no public API gives the depth", and XState's reads `handles` from "the snapshot's internal list of active state nodes". That is one reason every release is run.

## Where does this fit best?

- **When an agent reads state.** TanStack Query's [devtools](https://tanstack.com/query/latest/docs/framework/react/devtools) show the cache, its queries and mutations to a person at the keyboard, and are included only in development bundles by default. TanStack's devtools documentation also describes [WebMCP tools](https://tanstack.com/devtools/latest/docs/webmcp-tools), a helper with which a library can register tools for an agent in the browser. This server is for the case where a coding agent asks what a click did, in any of the libraries above.
- **Other MCP tools read state too.** [Playwright React Debug MCP](https://lars-albinsson.github.io/playwright-react-debug-mcp/) drives a browser, and its state tools page lists reads of Redux state with recent actions, Zustand stores, the React Query cache and Context values: browser control and state in one server. [Reactotron's MCP server](https://docs.infinite.red/reactotron/mcp/) works with React Native apps connected to its desktop app, reads their timeline, network, Redux and MobX-State-Tree state, and can dispatch Redux actions; its documentation also describes redaction on by default. We read all of these pages in full. What we add is changes in order across libraries, with before and after.
- **Adapters and the engine report different things.** An adapter reports what its library exposes, so Valtio and Recoil name neither an action nor an origin, and Legend-State and `useState` name an origin and no action. Reaction events, with the paths that woke them, come from the native engine.
- **It is for development.** Reports go to your own machine and stop behind a build-time check, and values under keys such as `password` and `token` stay in the app. It works beside network tracing, tests and a browser tool.

## What do we ask of maintainers?

If you maintain one of these libraries, connect the adapter to a store set up the way your documentation says, then to the unusual ways real apps use it, and tell us what you find. Issues go to the [repository's tracker](https://github.com/rocket-state-labs/rocket-state/issues). For how the daily check works, read [how we test every state library release, and what it proves](/blog/how-we-test-every-state-library-release).

## What should you do next?

Find your library in the [Libraries directory](/libraries/), add its one call beside your store, and run `npx rocket-state mcp`. For one library in depth, read [how to connect Redux to Claude Code, Cursor and other agents](/blog/connect-redux-to-ai-coding-agents).
