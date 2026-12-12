---
title: 'Rocket State vs. Redux Toolkit: Which Should You Choose?'
description: Keep RTK Query and intercepting middleware where they are, add one middleware for an agent, try pods on one slice. The same cart in both, with real output.
date: 2026-12-11
author: rocket-state-team
topic: state-management
keywords:
  - Redux Toolkit alternative
  - Redux Toolkit
  - RTK
  - state management
  - reducer pod
  - adapters
  - MCP
  - migration
takeaways:
  - A Redux Toolkit team can let a coding agent read its store with one development-only middleware, without moving any state or changing a reducer.
  - "Rocket State's own engine can earn a place on a new feature or a slice that wants less work per dispatch, without a rewrite: a slice's reducer runs unchanged in a reducer pod, one slice at a time."
  - In the cart we ran, the Redux reporter names each action and what it changed, and the pod also names where the write came from and what woke the derived count.
  - RTK Query, middleware that intercepts actions, an action log for audit or replay and a team convention stay in Redux Toolkit; pods and the reporter sit beside them. Pin the exact version of Rocket State, which ships as 0.1 alpha.
faq:
  - question: Does the reporter change my Redux store?
    answer: No. Per the project's documentation it reads the store you hand it, never changes a state or an action, and never throws into it. While no session is on, it sends nothing and calls none of your functions.
  - question: Can the agent dispatch actions or change state?
    answer: No. Every tool but two reads what the app reported, and those two start and stop the server's own listening; no tool writes to your app. The agent changes state the way a user does, through the app.
  - question: Do you have to remove React Redux's Provider to use pods?
    answer: No. Pods need no provider and run in the same app as Redux. Keep the Provider while other slices are still in the store.
  - question: Will the Redux DevTools extension still work?
    answer: For a Redux store, yes. The extension is not told of a store the reporter reports, so nothing there changes. Pods created with an identify label can report to the extension through a bridge you turn on.
order: 26
---

State is the information an app remembers, such as what is in a shopping cart. Redux Toolkit (RTK) is the Redux maintainers' recommended way to keep it in one store, where every change is an action (a plain object that says what happened) handled by a reducer (a function that takes the old state and the action and returns the new state). A team that uses it well can keep it and still add what it lacks, which is the question here: when does Rocket State, a newer state engine, earn a place beside it?

The short answer has three parts. If you only want a coding agent (an AI that works on your code) to read what your store did, keep Redux Toolkit and add one development-only middleware, a function every action passes through. For a new feature, you can write it as a pod, a reactive value that tells only the code that read it. RTK Query, middleware that intercepts actions and an action log for audit stay in Redux Toolkit, and pods sit beside them. Rocket State ships as 0.1 alpha pre-releases, so pin the exact version you try.

An agent reads state through MCP, the Model Context Protocol, the standard way an AI coding agent calls outside tools. We build Rocket State. Our script made the tool calls behind every output below, not a model, and a figure from our own benchmark is marked as ours.

## What does Redux Toolkit already do well?

Redux Toolkit packages what a Redux app needs, and [Redux's own documentation](https://redux.js.org/toolkit/introduction/why-rtk-is-redux-today) says so plainly. `configureStore` sets up a store in one call, with the Redux DevTools extension and the thunk middleware added for you. `createSlice` lets you write updates that look like mutation and turns them into immutable ones with Immer, and it generates the action creators. `createAsyncThunk` wraps the dispatch-before-and-after pattern of a request, `createEntityAdapter` supplies reducers and selectors for normalized data, the listener middleware runs side effects in response to actions, and [RTK Query](https://redux.js.org/toolkit/rtk-query/overview) is a data fetching and caching layer. The [Redux style guide](https://redux.js.org/style-guide/) recommends Toolkit, and asks you to treat actions as events that describe what happened rather than as setters, which gives an action log with meaningful names.

None of this is legacy. A slice written today is short, as the next section shows, and Toolkit 2.16.0 is the latest release as we write. What it asks of you is a model: one store, a <code>&lt;Provider&gt;</code>, every change an action, and a selector (a function that picks a value out of the state) in every component that reads.

## What does the same cart look like in each?

The task: add an item to a cart and show how many items it holds. In Redux Toolkit that is a slice and a selector.

<<< @/../recipes/blog/rocket-state-vs-redux-toolkit/cartSlice.ts#slice

<<< @/../recipes/blog/rocket-state-vs-redux-toolkit/reduxStore.ts#selector

In Rocket State the slice stays as it is. Its reducer runs in a reducer pod, a pod that changes only through `dispatch()` (sending an action), and the count is a computed pod, a value worked out from other pods. A satellite is a function that re-runs when the pods it read change; this one stands in for the cart badge. An origin is a name you pass with a write to say where it came from.

```ts
// excerpt of cartPod.ts
export const cart$ = reducerPod(cartSlice.reducer, cartSlice.getInitialState(), { identify: 'Cart' });
export const itemCount$ = pod(() => cart$.items.get().length, { identify: 'Item count' });
satellite(() => { badgeLog.push(itemCount$.get()); }, { identify: 'Cart badge' });

// what the Add button does: the slice's own action creator, and an origin
cart$.dispatch(() => added(item), origin('AddButton'));
```

<BlogVisual id="rtk.sameSlice" />

The full example is in the repository.

<RecipeSource path="blog/rocket-state-vs-redux-toolkit" />

Both type-check under `strict` with TypeScript <Fact name="rtk.typescript" />. The pod version keeps the explicit action, `cart/added`, and the reducer Immer wrote. What changes is around it: no store to configure, no provider, and a count that records what it read instead of being handed the root state. The differences that matter to a Redux team, criterion by criterion:

| Criterion | Redux Toolkit | Rocket State |
| :-- | :-- | :-- |
| Explicit actions | Every change is a serializable action in one store, which is what makes an audit trail and replay possible | A reducer pod keeps actions. A plain pod changes by calls and names no action |
| Reducers | `createSlice` with Immer | The slice's own reducer runs unchanged, or write one that returns the next state |
| Middleware | Can transform, delay or stop an action; sagas and observables build on it | `middleware` observes each action after it is applied. A Redux middleware passed there is refused with an error |
| Derived values | Selectors, `createSelector` | Computed pods, which track what they read |
| Server data | RTK Query: cache, deduplication, invalidation | `asyncPod()` is one request. RTK Query keeps working beside pods |
| Release series | Years in production | 0.1 alpha pre-releases; pin the exact version, as the API may change before the first full release |

## What does a coding agent read from each?

For Redux, the view comes from one middleware, `reduxReporter`, placed last in the chain. An adapter is Rocket State's connection to a library you already use, and the reporter is the Redux adapter's middleware. Nothing about the slice changes.

<<< @/../recipes/blog/rocket-state-vs-redux-toolkit/reduxStore.ts#reporter

The file puts this behind a `NODE_ENV !== 'production'` check, so a production build carries none of the package ([Out of your production build](/libraries/redux/setup#production)). In the app's entry, `rocketStateMcp.enable({ name: 'Orbit Supply' })` behind the same check starts the session, and `claude mcp add rocket-state -- npx rocket-state mcp` connects an agent to it; the setup is in [How to Connect Redux to Claude Code, Cursor and Other AI Coding Agents](/blog/connect-redux-to-ai-coding-agents). The `selectors` option reports each selector's result under a second label. After one warm-up click, our script dispatched `add antenna` (price 15), then called `wait_for_event` with `detail: "changes"`:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-redux-toolkit/captured/events-redux.json

The event carries the action as dispatched, the paths it changed with before and after, and the derived count under a second label, `Shop selectors`, with the same action. It carries no origin: Redux records what happened, not where it was dispatched from, and the reporter adds none.

Running the pod cart through the same server with the same click gave three events instead of two:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-redux-toolkit/captured/events-pod.json

<BlogVisual id="rtk.console" />

The first has what Redux gave plus `origin: "AddButton"`, the name passed with the dispatch. The second says the count was recalculated because `Cart.items` changed. The third says the badge ran because `Item count` changed. The chain from click to screen is in the list. A pod written by calls with no action (`plainCart$.items.push(item, origin('AddButton'))`) gave `pod/PlainCart` events with the origin and no `action`, one per write, so a plain pod trades the action name for a call that says which field changed.

Two differences to keep in view. The adapter and the native engine do not report the same things: origin and reaction attribution belong to the engine, and the Redux reporter reports what Redux can know. And the reporter has features of its own for a Redux app: it marks a reducer that changed state in place, which subscribers miss, and it reports a dispatch that threw. The first report of any label is the whole label, which is why both runs warm up with one click before the one shown.

## What does each cost to run?

React Redux's [documentation](https://redux.js.org/react-redux/api/hooks) says `useSelector()` runs your selector whenever an action is dispatched, and re-renders the component only if the result differs by `===`. We counted what that means for one cart action, with twenty components that each show another field and one that shows the cart's item count (React 19 in jsdom, under `act`, with <code>&lt;Profiler&gt;</code>):

| After one `cart/added` | Field readers that ran | Field components re-rendered | Count component re-rendered |
| :-- | :-- | :-- | :-- |
| Redux Toolkit and React Redux | <Fact name="rtk.fieldReadsRedux" /> | <Fact name="rtk.fieldRendersRedux" /> | <Fact name="rtk.countRendersRedux" /> |
| Pods, each field read as a pod, or as a function | <Fact name="rtk.fieldReadsPods" /> | <Fact name="rtk.fieldRendersPods" /> | <Fact name="rtk.countRendersPods" /> |

<BlogVisual id="rtk.dispatchWork" />

The renders are the same, so React Redux is not doing needless rendering. The difference is the work before the render: twenty selector calls against none. These are counts from our run, not timings.

For speed and size we use our own benchmark, with every input public and one command, `pnpm bench:report`, to run it again. It builds the same table app in each library, in real Chrome on <Fact name="rtk.machine" />, with Redux Toolkit <Fact name="rtk.benchToolkit" /> and React Redux <Fact name="rtk.benchReactRedux" /> (the Redux Toolkit app was written for the comparison from the official Redux app). Of <Fact name="rtk.results" /> results, Rocket State is ahead of Redux Toolkit on <Fact name="rtk.ahead" />, tied on <Fact name="rtk.tied" /> and within noise of Redux Toolkit on <Fact name="rtk.behindNoise" />: script bootup time (our mean is <Fact name="rtk.bootupRatio" /> of its) and main thread work (<Fact name="rtk.mainThreadRatio" />). One row it leads, updating every tenth row of a thousand, reads <Fact name="rtk.partialRocket" /> against <Fact name="rtk.partialToolkit" />. That is a thousand-row table on one machine.

In bytes, the apps add, over the same app written with React alone, <Fact name="rtk.addedRocket" /> for Rocket State, <Fact name="rtk.addedToolkit" /> for Redux Toolkit and <Fact name="rtk.addedRedux" /> for Redux. If you take the adapter route, the Redux adapter is held to a limit of <Fact name="size.rocket-state/adapters/redux" />, imports nothing of Redux, and in a build behind a `NODE_ENV` check leaves nothing in production.

## What changes when you move?

Most of what a mature Redux app leans on stays on the Redux side, and [Coming from Redux Toolkit](/from/redux-toolkit) says so. These are the trades, with the way round each one:

- **One log of every change.** In Redux every change is a serializable action in one store. In Rocket State every labelled change is reported, with who made it and what it woke. A recipe gives one list of all of them.
- **Middleware that intercepts.** A reducer pod's middleware sees each action after it is applied. If you stop, delay or rewrite actions, or run sagas, that stays in Redux, or follows a recipe.
- **RTK Query.** An async pod is one request, deliberately. RTK Query keeps working beside pods, and the Redux adapter reads its cache as state and its requests as actions.
- **Entity helpers and a shared convention.** `createEntityAdapter`, the serializability checks and the style guide give a large team one agreed way to write state. Rocket State's own guide describes its convention as three things a team agrees on: a pod, how it is written, and what reacts to it.
- **Time travel in Redux DevTools.** Redux DevTools lets you step back through actions. Rocket State's tools read state and write nothing to your app, so going back is code you write, with `.snapshot()` and `.restore()`.
- **A long record in production.** Redux has one. What Rocket State brings in its place is checks run on every change: the test suite, the React and adapter compatibility checks, and the build checks.

## How do you move one slice at a time?

The first step is the one above: add the reporter to the store you have. An agent can now read every action with no change to a reducer, a selector or a component.

The second step is optional, and you take it when a slice would gain from it. Pick a small slice that few others depend on, give its reducer to `reducerPod()` as it is, and keep the Redux <code>&lt;Provider&gt;</code> while other slices stay in the store. Its components read the fields they show with `usePodValue()`. When an app has both, the session is started by the bridge the pods use, and the store keeps its reporter. We ran that: an account in Redux, the cart as a pod, one click that signs in and adds an antenna.

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-redux-toolkit/captured/events-both.json

<BlogVisual id="rtk.oneList" />

One list holds the Redux action and the pod's chain, in the order they ran, read with the same tools. Moving a slice is a step you can undo: a pod holds your plain values, and a satellite can write a pod's value back into a store. The bridge in both directions, and what each Redux Toolkit piece becomes, are in [Coming from Redux Toolkit](/from/redux-toolkit).

## Where does Redux Toolkit fit best?

Redux Toolkit fits best, with the reporter added, when:

- you rely on an action log for auditing or replay;
- you use middleware that intercepts actions, or sagas and observables built on it;
- your server data is in RTK Query and you want its cache, invalidation and polling;
- you want one convention shared across a large team, with entity adapters and the style guide;
- you want a release marked stable in the part of the app that matters most (Rocket State ships as 0.1.0-alpha pre-releases, so pin the exact version you try).

Consider pods for a new feature, or for a slice where an ordered view of writes and reactions, or fewer calls per dispatch, would help. If your question is about React Context rather than Redux, read [React Context vs. External State Management: When Should You Switch?](/blog/react-context-vs-external-state-management) For a benchmark of Redux Toolkit, Redux and the other libraries measured side by side, read [the full benchmark, with the other libraries measured](/blog/react-state-management-benchmark).

## What should you do first?

Add the reporter to one store, run your app, and ask your agent what an action did. The setup, the middleware order that matters and what never leaves the app are in the [Redux guide](/libraries/redux/). If you then want to try the engine, read [what the engine adds for a Redux app](/libraries/redux/engine) and move one small slice. Pin the exact version you try, because the API may change before the first full release.
