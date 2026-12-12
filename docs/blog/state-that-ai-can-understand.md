---
title: 'State That AI Can Understand: Why Engine and Adapters'
description: Why we built a state engine and also adapters for Redux, Zustand, Valtio and others, with the trade-offs and one click read from both in a single session.
date: 2026-12-11
author: rocket-state-team
topic: state-management
keywords:
  - AI-native state management
  - coding agents
  - MCP
  - adapters
  - Valtio
  - Redux
  - Zustand
  - design decisions
takeaways:
  - What a coding agent can learn from a change to your state depends on what the code that made the change reported, so a state library's design shapes what an agent can read.
  - We built an engine because who made a write and what a change woke can be recorded directly by the code that does the writing, and we built adapters so an agent does not have to wait for a rewrite.
  - An adapter reports the state after each change, the action where the library names one and an origin where the library or React can say one; what woke a reaction is the engine's.
  - In one session our script read a Valtio event and three pod events with the same two calls. The Valtio event listed the paths that changed, and the pod events added an origin and a trigger chain.
  - A session answers what one click did to your state; where the bug is not in state, a browser tool, a network trace or a profiler answers it.
faq:
  - question: Can an app move from an adapter to pods later?
    answer: Yes, one screen at a time. Pods need no provider and sit beside the library you have, and useSyncedPod() brings a value from another library's hook into a pod. The project has a "Coming from" guide for Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, and for React's own Context and useState.
  - question: Can the agent's tools change an app's state?
    answer: No. Every tool but two reads what the app reported, and start_server and stop_server only start and stop the server's own listening. No tool writes to your app, and the agent changes state the way a user does, through the app.
  - question: Does it work with a library that has no adapter?
    answer: If the store has a subscribe and a getSnapshot, reportStore() reports it, and you can say what caused each change.
order: 34
---

A coding agent is an AI that reads and edits your code. It can read every file of your app and still not know what the app did when someone clicked a button. That depends on the app's state, the information it remembers while it runs, such as the items in a cart. A state library is the code that holds it. What an agent can learn from a change to state depends on what the library, or your code, recorded about that change.

We made two decisions about that. We built a state engine, our own state library, because some facts about a change are best written down by the code that makes it. And we built adapters, small pieces of code that report the state of Redux, Zustand, Valtio and other libraries without replacing them, so an agent can read your app without a rewrite first. We build Rocket State, so the evidence is below: one click, read from both.

## What does an agent need to know about a change?

An agent that reads a change wants five facts: which store changed, what changed, from what to what, what caused it, and who made it. The first three come from comparing the state before and after. The last two have to come from the code that made the change. The agent asks through MCP, the Model Context Protocol, "an open-source standard for connecting AI applications to external systems" ([MCP introduction](https://modelcontextprotocol.io/docs/getting-started/intro)).

Libraries that name their writes make the fourth fact easy. A Redux action is "a plain JavaScript object that has a `type` field" ([Redux essentials](https://redux.js.org/tutorials/essentials/part-1-overview-concepts)). Zustand's `devtools` middleware takes a name as the third argument of `set` ([Zustand reference](https://zustand.docs.pmnd.rs/reference/middlewares/devtools)). Valtio's documentation describes changing state by writing to the proxy as to a plain object ([Valtio proxy](https://valtio.dev/docs/api/basic/proxy)), and in our adapter's table a Valtio change names no cause. That describes each design and is not a fault in it.

The fifth fact, who made the write, is in none of them. Which button called the code? The state does not say.

## Why did we build an engine?

We built the engine so that a write and a reaction carry those two answers as they happen. Two properties of its design make that possible.

Every pod, the engine's reactive value, keeps its own list of readers. A write tells the readers of the field that changed and the readers of the objects around it, not readers of untouched fields ([How it works](/learn/how-it-works#pod)). Written as paths, that list answers "what woke this reaction", and an event carries it as `triggeredBy`.

And every change is a call, such as `.set()` or `.push()`, not an assignment. A call can take a name as its last argument: `origin('SaveForLaterButton')` says where the change came from ([Name where a change came from](/learn/practice/origin)).

The costs are on the project's [trade-offs page](/why/trade-offs). The engine adds bytes: its core entry is held to <Fact name="size.rocket-state" />, and <AddedSize smaller /> of the other libraries measured add less. You change state by calling, not assigning. And it is in its pre-release series: pin the version you try, and expect the API to settle before the first full release.

## Why did we also build adapters?

An engine on its own would ask every team to pay those costs before an agent could read anything. So the same server also reads the library you already have.

<BlogVisual id="understand.ways" />

An adapter is one call per store, behind a development check ([Every library your agent can read](/libraries/)). It loads none of the engine: that rule is in the contributor guide, and a test bundles every adapter and looks for the engine in the result. The Valtio adapter's gzip limit is <Fact name="size.rocket-state/adapters/valtio" />.

What we maintain for this: the adapters are tested against every release of the libraries they read that can be installed, from the oldest each adapter supports, <Fact name="releases.redux,redux-toolkit,zustand,mobx,valtio,jotai,recoil,legend-state-2,legend-state-3,xstate,xstate-store,tanstack-query" /> so far, plus <Fact name="releases.react" /> of React. And an adapter is handed what the store holds after each change, so the server works out the changes itself ([What the agent reads back](/agent/events)). An adapter reports what the library hands it, and an origin where the library or React names one; the pods add an origin for every write you name and what woke a reaction.

## What does the same click look like in both?

One click can write to an existing Valtio store and to a new pod, and one list shows both. The example was written for this article: a cart that stays in Valtio, and a new "Saved for later" feature written as pods. A satellite is a function that re-runs when the pods it read change. The essential lines:

<<< @/../recipes/blog/state-that-ai-can-understand/orbit-app.mjs#essential{js}

The full example is in the repository. It starts the session with `rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: {} })`, the switch for an app that has pods; the Valtio report goes into that session.

<RecipeSource path="blog/state-that-ai-can-understand/orbit-app.mjs" />

<BlogVisual id="understand.flow" />

A script of ours made the agent's calls against the real server, over MCP, the way a client makes them: `status`, which returns a cursor that marks now, then `wait_for_event` with that cursor. It ran after one earlier save so each pod had reported once. This is what came back for one click on "Save for later", with ids and the cursor trimmed:

<<< @/.vitepress/theme/blog/articles/state-that-ai-can-understand/captured/wait-for-event.json

<BlogVisual id="understand.agent" />

Read it in order. The pod write carries `SaveForLaterButton` because we passed it: nothing infers a button. The computed pod ran because `Saved.items` changed, and the satellite because `Saved total` changed. The Valtio event lists the two paths that changed and nothing more: it has no action and no origin, so it does not say which button made the change. It comes last although the cart was written first, because the adapter reports once after a turn of writes ends and the pods report as each write happens ([What the agent reads of a Valtio proxy](/libraries/valtio/what-the-agent-reads)).

<BlogVisual id="understand.chain" />

Both kinds of event arrive through one session, which the pods' bridge starts and the adapter reports into ([Turn a session on](/agent/session#alongside-pods)). That is the shared workflow: the same server, calls and filters, whichever library holds the state. Where an adapter has no origin to report, `broadcast()`, an event that changes no state, can say what a change was meant to do.

## What is a session for?

A session shows what a click did to your state, as evidence: a missing event can come from a filter or from timing ([troubleshooting](/agent/troubleshooting)). If the bug is not in state, a browser tool, a network trace or a profiler is the tool. An adapter alone gives an agent the paths, the values and, where the library names it, the cause. Reporting is for development and goes to your own machine ([What never leaves the page](/agent/redaction)).

## What should you try first?

Start with the library you have. Find it in [Every library your agent can read](/libraries/), add one call to one store, and read what an agent reads. If you later want origin and trigger chains for a new feature, the [engine quickstart](/learn/quickstart) builds a small app, and nothing already in your app has to move. The fuller argument is in [State Management in the AI Era: Why We Built Rocket State](/blog/why-we-built-rocket-state), using both in one app in [Keep Your State Library. Give Your AI Superpowers.](/blog/keep-your-state-library), and the wider idea in [Beyond State Management: Building Applications That AI Can Understand](/blog/applications-ai-can-understand).
