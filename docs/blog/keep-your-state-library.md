---
title: Keep Your State Library. Give Your AI Superpowers.
description: Keep Redux and Zustand and still let a coding agent read your app's state over MCP. See one click traced across both stores and one new pod, with real output.
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - MCP
  - Redux
  - Zustand
  - adapters
  - coding agents
  - incremental adoption
  - React
takeaways:
  - An adapter reports a store you already own to a coding agent without replacing it, so keeping Redux or Zustand and letting an agent read your state do not conflict.
  - In our run, one click that wrote to a pod, to Redux and to Zustand came back as four events, in the order the code ran them, from a single wait_for_event call.
  - "The adapters and the engine do not report the same things: in our run a pod's write carried an origin and its reaction said what woke it, while the Redux and Zustand events carried an action and the changed paths."
  - "A team can adopt this in steps: a reporter on each store, one development-only session switch, and a pod only for a feature written from now on."
  - The adapter route fits best where an agent drives the app and has to read what each click did; tests, logs, browser tools and Redux DevTools keep working beside it.
faq:
  - question: Does an agent change an app's state through the MCP server?
    answer: No tool writes to your app. Each one reads what the app reported, or starts and stops the server's listening. A user, or a test, changes state through the app.
  - question: What if a library has no adapter?
    answer: Any store with a subscribe and a getSnapshot is reported with reportStore(), and several libraries report into one session, each under its own label.
  - question: Can one app run two sessions, one for Redux and one for pods?
    answer: No. There is one session per program. An app with pods starts it with rocketStateReduxDevTools.enable({ mcp }), and the adapters report to it; calling rocketStateMcp.enable() while a session is on joins that one.
order: 3
---

A coding agent is an AI that reads, edits and tests your software. When it drives your app in a browser, it sees what you see: the page. It does not see the app's state, the information the app remembers, such as what is in the cart or whether a drawer is open. Many apps keep that information in a state library, a package such as Redux or Zustand that holds it in one place. You do not have to replace that library to let an agent read it.

Rocket State is an open-source project, and we build it. Its server speaks MCP, the Model Context Protocol, an open standard for connecting AI applications to outside systems. A reporter, a few lines that watch one store and send what changes to that server, goes on each store you already have. For a new feature you can add a pod, a value of Rocket State's own state engine. This article shows one small shop app with Redux, Zustand and one pod, with the real output.

## Do you have to change your state library to let an AI agent read your state?

No. Giving an agent your state and owning your state are two separate jobs, and only the first is needed to start. Rocket State is also a state engine, but most teams who want an agent to see their state already have a store and a working app, and asking them to rewrite it first would put the cost before the benefit.

So the project keeps the two apart. An adapter, the part that reports one library's stores, is instrumentation: it watches a store and the store stays yours. The engine is ownership: if you build something new on pods, it reports more, because it is built to. Our own page puts it the same way: [you do not have to move to give your agent your state](/from/), and moving is for what the engine adds on top.

<BlogVisual id="keepLibrary.instrument" />

[What happens when your coding agent can actually see your application state](/blog/when-your-ai-agent-can-see-application-state) walks through the loop an agent follows. This article is about what you change in your app for that loop to work.

## What does a reporter change in a store, and what does it leave alone?

A reporter is handed your store, reads it, and sends what it reads to the session. It never changes a state or an action and never throws into your code ([Redux](/libraries/redux/), [Zustand](/libraries/zustand/)). For Redux it is a middleware: code that sits between a dispatch (sending an action, a plain object saying what happened) and the reducers (the functions that work out the next state). It goes last in the chain, under a label:

<<< @/../recipes/blog/keep-your-state-library/shop.ts#reporter

For Zustand it wraps the function that makes your state, inside your other middleware:

<<< @/../recipes/blog/keep-your-state-library/ui.ts#reporter

The `'cart/opened'` is the name Zustand's `devtools` middleware takes as the third argument of `set` ([Zustand's documentation](https://zustand.docs.pmnd.rs/reference/middlewares/devtools)). The reporter reads the same name, so a write you already named for Redux DevTools is named for the agent too. A write with no name is still reported, with what it changed and no action.

One switch, in development only, turns the session on:

<<< @/../recipes/blog/keep-your-state-library/shop-adapters-only.ts#switch

Until it runs, the reporters send nothing: the Redux reporter passes each action on and compares the state before and after, and the Zustand reporter adds one listener (a function a store calls when it changes) and notes each write's name ([Redux](/libraries/redux/privacy-and-cost#cost), [Zustand](/libraries/zustand/privacy-and-cost#cost)). The adapters load none of Rocket State's engine; our build check bundles each one and looks for a pod, a satellite or tracking code.

The full setup is in [How to connect Redux to Claude Code, Cursor and other AI coding agents](/blog/connect-redux-to-ai-coding-agents) and [How to debug Zustand state with AI and MCP](/blog/debug-zustand-with-ai-and-mcp). The full example is in the repository:

<RecipeSource path="blog/keep-your-state-library" />

The shop is a small app written for this article, not our own Orbit Supply demo.

## What does an MCP client read after one click?

It reads one event per store the click touched. A coding agent's client makes two calls around an action: `status`, whose cursor marks "now", and, after the action, `wait_for_event` with that cursor. No model ran in our captures. A script of ours started the `rocket-state mcp` server built from this repository and made the tool calls over MCP, as a client does, so the output below is what the server returned. First, a click on "Add to cart" in the app with no pods: it dispatches to Redux and opens the cart drawer in Zustand. This is the whole result of that `wait_for_event` call, from `shop-adapters-only.ts`:

<<< @/.vitepress/theme/blog/articles/keep-your-state-library/captured/wait-adapters-1.json

(Line breaks are ours; every field is as the server returned it.) Both events have the same shape. `type` is the library and the label you chose, `action` is what the library says caused the change, and `changes` lists every path that holds another value, before and after, worked out by the server from what the store holds. That is why the paths read alike for Redux and for Zustand. Read the result like this: if the cart on screen is still empty after these events, the stores are right and the fault is in the component that reads them; if no event followed the click, the click did not reach the state. Our [troubleshooting page](/agent/troubleshooting) lists the other reasons an event may be missing.

## How does a pod fit in without a migration?

You add a pod only to a feature you are writing anyway, and report it into the same session. Suppose the shop gets a "Saved for later" list. It is new code with no history, so it is the cheapest place to try Rocket State's engine. Its essential lines (`saved.ts`) create the pod, a satellite (a function that re-runs when the pods it read change) and a write that carries an origin (the name of the code that made the write):

<<< @/../recipes/blog/keep-your-state-library/saved.ts#pod

An app with pods turns the session on with the bridge it would use for Redux DevTools, and the adapters report into that session. One session runs per program, so the app leaves `rocketStateMcp` out ([Turn a session on](/agent/session#alongside-pods)):

<<< @/../recipes/blog/keep-your-state-library/shop-with-pod.ts#switch

The two stores are untouched. In `shop-with-pod.ts`, the first click is "Save for later". This is the result of its `wait_for_event` call:

<<< @/.vitepress/theme/blog/articles/keep-your-state-library/captured/wait-pod-1.json

The pod event changes the whole label because the first report of a label does. The reaction event says what woke it: `triggeredBy` lists the paths it had read that changed. The second click, "Move to cart", takes the item out of the saved list, dispatches to Redux and opens the drawer in Zustand. This is the result of its `wait_for_event` call, a separate result:

<<< @/.vitepress/theme/blog/articles/keep-your-state-library/captured/wait-pod-2.json

<BlogVisual id="keepLibrary.oneClick" />

One click wrote to a pod, to Redux and to Zustand, and the server returned one ordered list that says so. The same tools work across all three. Between the clicks, `find_in_state` with the text `fuel-cell` returned <code><Fact name="keepLibrary.foundBefore" /></code>; after the second click it returned <code><Fact name="keepLibrary.foundAfter" /></code>: one search across stores that belong to different libraries.

## Do the adapters and the engine report the same things?

No, and the difference is visible in the output above. An adapter reports what each library says about a change; the engine reports more because it controls how state is written and read.

| What can be read | Redux (`reduxReporter`) | Zustand (`zustandReporter`) | A pod (native engine) |
| :-- | :-- | :-- | :-- |
| What changed, path by path, before and after | Yes | Yes | Yes |
| The action that caused it | The Redux action, as it reached the reducers | The name given to `set`, if the write has one | A reducer pod's action, or an async pod's status and arguments; a plain pod's write has none, and names its origin instead |
| An origin: who made the write | None: Redux records what happened, not where it was dispatched from | `persist` (a hydration) and `reset` only, where Zustand can say so | The `origin()` you pass, or the labelled reaction that wrote |
| What woke a reaction | Not reported | Not reported | `triggeredBy`: the paths the reaction had read that changed |
| Which component rendered | Not reported | Not reported | A labelled `usePodValue` or <code>&lt;Satellite&gt;</code> reports when it re-renders and why (documented in the engine's pages) |

<BlogVisual id="keepLibrary.reports" />

Redux records what happened and not where it was dispatched from ([Redux: no origin, no stack](/libraries/redux/what-the-agent-reads#no-origin)), and the Zustand reporter names no file or component either ([Zustand: what the report names](/libraries/zustand/privacy-and-cost#limits)). To find the code behind a Redux event, go by the action's type. A pod's reaction event, `satellite/Saved badge` above, says which path woke it; that is the engine's, and it comes with pods. The last row is from the engine's documentation: a labelled `usePodValue` or <code>&lt;Satellite&gt;</code> reports when it re-renders and why. Redux and Zustand report their state and their writes.

## How does a team adopt this a step at a time?

In three steps. The first two give an agent your Redux and Zustand state; the third is optional.

1. **A reporter on each store you care about, and one development-only switch.** Nothing else in the app changes. Each library has its own adapter, and they all report into one session under labels of their own ([Several libraries at once](/agent/session#several-libraries)). For a store you cannot add a middleware to, `reportReduxStore()` and `reportZustandStore()` take the store itself, without an action.
2. **Connect the agent's client** to `npx rocket-state mcp`. Claude Code, Cursor, Codex and other clients take the same command ([Run the server, connect your agent](/agent/connect)).
3. **A pod for a new feature, if you want what the engine adds.** Switch the session to the bridge, as above. The project documents moving existing screens over one at a time, with bridges that work in both directions, and each step is complete on its own.

<BlogVisual id="keepLibrary.steps" />

Values under keys that name a secret, such as `accessToken`, are replaced with `{ "__type": "Redacted" }` in the app before anything leaves; it works by the name of a key, so name secrets as secrets ([What never leaves the page](/agent/redaction)).

## What does it cost, and what stays out of production?

In development the entries are small, and in production, behind one check, they are absent. A reporter left in ships, at most its size below, and never starts a session. The size limits the project enforces for each entry, gzipped: the Redux adapter <Fact name="size.rocket-state/adapters/redux" />, the Zustand adapter <Fact name="size.rocket-state/adapters/zustand" /> and the switch with its sender <Fact name="size.rocket-state/adapters" />. Put the reporter and the session behind `process.env.NODE_ENV !== 'production'`, and our build check, which bundles an app of every adapter that way, finds nothing of the package in the production build ([Out of your production build](/agent/production)).

The pod is different. A pod is how a feature stores its state, so the engine ships in production: the core entry's limit is <Fact name="size.rocket-state" />. Only the reporting is development-only. A pod spends those bytes in production and buys what the engine adds; steps one and two spend none there.

Every adapter is run against every release of its library that can be installed, from the oldest release the adapter supports: <Fact name="releases.redux" /> releases of Redux, <Fact name="releases.redux-toolkit" /> of Redux Toolkit and <Fact name="releases.zustand" /> of Zustand, with a daily check for each new one ([Every release of every library, tested](/why/adapter-compatibility)). A release its author published without loadable files is left out and named on the library's releases page ([Zustand's](/libraries/zustand/releases)). Each library is tested one release at a time, and the project is a <Fact name="keepLibrary.release" />: pin the version you install, so your build stays as you tested it. How the testing works is its own story: [How we test Rocket State against <Fact name="releases.all" /> state library releases](/blog/how-we-test-every-state-library-release).

## Where does the adapter route fit beside your current tools?

It fits best when an agent drives the app and needs to read what each click did. If your team debugs state yourselves with Redux DevTools and your agent works from tests, logs and the source, both keep working beside it. [Redux DevTools](https://github.com/reduxjs/redux-devtools), as its README describes it, is developer tooling for Redux or any architecture that handles state change, and runs as a browser extension, a standalone app or a React component. It is made for people, and the reporters hand every write on unchanged, so it keeps working beside them.

[Playwright React Debug MCP](https://lars-albinsson.github.io/playwright-react-debug-mcp/tools/state-management) is another route. Its tools page lists tools that return Redux state with recent action types and timestamps, and find Zustand stores in the running page with their place in the component tree.

The adapter route trades a few lines in your app for events with the action and the change, and for the same tools across libraries. It sits beside your tests, your browser tools and production monitoring. It runs in development and reports to your own machine by default, and a connected model may still receive what the agent reads, so keep real secrets and personal data out of state you point it at.

## What should you do next?

Open the [libraries directory](/libraries/), pick the library you use, and add its reporter to one store. The same app can then report Redux, Zustand and a first pod side by side.
