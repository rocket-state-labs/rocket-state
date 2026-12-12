---
title: 'Redux DevTools for AI Agents: What an Agent Reads'
description: Redux DevTools is built for people who scroll a list. What would the same timeline be if the reader were a coding agent? A cart bug, real queries, real output.
date: 2026-12-12
author: rocket-state-team
topic: integrations
keywords:
  - Redux
  - Redux Toolkit
  - Redux DevTools
  - MCP
  - coding agents
  - debugging
  - devtools design
takeaways:
  - 'Redux DevTools is built for a person: a list of actions to scan, a diff to read and, when switched on, a stack trace that shows where an action was dispatched.'
  - 'A timeline built for a program keeps the same facts as questions: a cursor that marks now, a wait for the next event, filters in the call, and each change as data with its value before and after.'
  - In one run of our script, most actions after the first cursor were heartbeats, and one filtered call returned the last two cart events, which show a discount taken off twice.
  - The server's tools read what the app reported, so time travel, replay and the stack of a dispatch stay in the extension; the server offers a cursor, a wait, filters and each change as data.
faq:
  - question: Can an agent read the Redux DevTools extension itself?
    answer: The extension's documentation describes a panel for a person and no call for an agent. An agent can read the page through a browser tool, or read a store through a server built for it, such as the one in this article.
  - question: Does this need Redux Toolkit?
    answer: No. The reporter is a middleware for plain Redux and Redux Toolkit alike, and goes last in the chain.
  - question: Can the agent dispatch an action to test a fix?
    answer: 'No tool of this server writes to your app: six read what the app reported and two turn its own listening off and on. Reactotron and redux-mcp, named above, can dispatch. With this server, the agent acts the way a user does, through the app, a browser tool or a test.'
order: 37
---

Redux is a library that keeps an app's state (the information it remembers, such as the items in a cart) in one store, and changes it only when code dispatches an action: a plain object that says what happened, such as `cart/couponApplied`. To read that history, people use the Redux DevTools extension. It lists every action, shows what each one changed and, when switched on, the stack that dispatched it. That list is made for eyes. A coding agent, an AI that edits and runs your code, works through tools it calls, not by looking at a panel. What would the timeline be if its reader were a program?

The answer in one sentence: the same facts, kept as questions a program can ask. A cursor that marks "now". A wait for the next event. Filters inside the call. Each change as data, with its value before and after. We build Rocket State, an open-source server that offers that for a Redux store (MCP, the Model Context Protocol, is how a coding agent calls outside tools). Redux DevTools belongs to the Redux project, and the two work side by side.

## What does Redux DevTools do well for a person?

It turns a store's history into something you can see. Redux's ecosystem page describes the extension as showing dispatched actions and state diffs, and letting you time-travel through state history. Redux's own tutorial walks through three tabs: Action shows the dispatched object, Diff shows what it changed, and Trace shows the function stack, with the line that dispatched the action highlighted. Trace is off until you set `trace: true`, and `configureStore` connects the extension in development by default.

None of what follows takes that away.

## What can a coding agent read of it today?

The extension's documentation describes no way for an agent to read its action list. An agent that drives a browser sees the page: a total that reads <Fact name="reduxagent.finalTotal" />. Other tools take other routes. [Reactotron](https://docs.infinite.red/reactotron/mcp/) runs an MCP server inside its desktop app, for React Native apps; its documentation says it reads a Redux state snapshot, a timeline and the network with redaction on by default, and can dispatch Redux actions. [redux-mcp](https://github.com/n1snt/redux-mcp) gives an MCP client tools to read state, a state diff and the action list, and to dispatch.

## Why does a cart end at 32 instead of 36?

The cart holds a fuel cell (25) and an antenna (15). A SAVE10 coupon takes 10 percent off, so the total should be 36. A page that shows the total logs this:

<<< @/.vitepress/theme/blog/articles/redux-devtools-for-ai-agents/captured/screen-bug.txt

A reducer is a function that returns the next state from the current state and an action. Here it applies the coupon. A listener, code that runs when a given action is dispatched, also reacts to `cart/couponApplied` and dispatches a recalculation that applies it again:

<<< @/../recipes/blog/redux-devtools-for-ai-agents/store.ts#reducers

<<< @/../recipes/blog/redux-devtools-for-ai-agents/store.ts#listener

The full example is in the repository:

<RecipeSource path="blog/redux-devtools-for-ai-agents" />

A heartbeat action, `ui/heartbeat`, also fires every 50 ms, as a telemetry tick or a timer might. Everything below was run against the real server by our script, which made each tool call; no model was involved. Between the script's first call and the end, <Fact name="reduxagent.actions" /> actions reached the store. Of them, <Fact name="reduxagent.heartbeats" /> were heartbeats.

<BlogVisual id="reduxagent.readers" />

How would a person find the bug? Following Redux's tutorial, you open the panel, scroll past the heartbeats, select `cart/couponApplied`, read its Diff (<Fact name="reduxagent.appliedBefore" /> to <Fact name="reduxagent.appliedAfter" />), select the next action, read its Diff (<Fact name="reduxagent.appliedAfter" /> to <Fact name="reduxagent.recalculatedAfter" />), and turn on Trace to find who dispatched it.

## What would the same timeline be for a program?

It would stop being a view and become five things a caller can ask for. Each is a real tool of `npx rocket-state mcp`, and the setup is in [how to connect Redux to Claude Code, Cursor and other agents](/blog/connect-redux-to-ai-coding-agents).

1. **A "now" it can hold.** `status` returns a cursor. The caller keeps it before the app acts.
2. **A wait, not a watch.** `wait_for_event` returns when something after the cursor happens, and `settleMs` keeps collecting until the app is quiet, so a click and everything it caused return together.
3. **Filters inside the call.** `source`, `label`, `path`, `action`, `error`, `match` and `except` say which events count.
4. **Changes as data.** `detail: "changes"` returns each path with its value `before` and `after`. A side that is missing did not exist.
5. **A result that fits.** A result that reads events or state has a budget of <Fact name="reduxagent.resultBudget" /> characters by default (`maxChars`, <Fact name="reduxagent.resultBudgetLargest" /> at most), because a model pays for every token it reads.

<BlogVisual id="reduxagent.loop" />

Our script kept a cursor, waited for the next event that was not a heartbeat, and applied the coupon 300 ms later. The call, and what the server returned (trimmed to the two events, nothing edited):

<<< @/.vitepress/theme/blog/articles/redux-devtools-for-ai-agents/captured/wait-args-bug.json

<<< @/.vitepress/theme/blog/articles/redux-devtools-for-ai-agents/captured/wait-result-bug.json

<BlogVisual id="reduxagent.console" />

The coupon worked: <Fact name="reduxagent.appliedBefore" /> became <Fact name="reduxagent.appliedAfter" />. Then a second action, dispatched by the listener in the same millisecond, took <Fact name="reduxagent.appliedAfter" /> to <Fact name="reduxagent.recalculatedAfter" />. The events come in the order the reducers ran them, so the listener's dispatch follows the action that woke it. Compute the recalculation from the items, not from the total, and the same call returns the same two events with no `changes` on the second: it ran and changed nothing, and the total ends at <Fact name="reduxagent.fixedTotal" />.

<<< @/../recipes/blog/redux-devtools-for-ai-agents/store-fixed.ts#fix

<BlogVisual id="reduxagent.fix" />

In the same run, `path: "Shop.cart"` left <Fact name="reduxagent.cartEvents" /> of the <Fact name="reduxagent.actions" /> events: the two additions and these two.

## What does each reader cover?

<BlogVisual id="reduxagent.compare" />

The extension is built for a person at a panel; the server is built for a program that asks. Where the two differ:

- **The origin of a Redux action.** Trace shows the stack that dispatched an action. A Redux event from Rocket State carries the action and what it changed, not a file, component or stack, so you search the code for `cart/totalsRecalculated`, as you would anyway.
- **Reading, not travelling.** No tool of the server writes to your app: six read what the app reported and two turn its own listening off and on. Time travel and replay stay in the extension.
- **Development.** It reports to your own machine, and the server keeps the latest <Fact name="mcp.eventLimit" /> events by default (`lru` sets it).
- **An event is evidence.** It says what the store did and in what order; why the code was written that way is for the reader to find.

When you debug alone with the extension, it is the right panel; when a unit test of the reducer pins the fault, the test is the fix. A test of `couponApplied` plus the listener's effect would also catch this bug once someone suspects it. The server is for the case where an agent reads the timeline.

## Does it work beside the extension?

Yes. `reduxReporter`, a middleware (code that sees each action on its way to the reducers) that you add last, does not change what the extension shows, and its quieting options use the extension's own names, so one `actionsDenylist` can serve both. For state kept in Rocket State's own pods instead of a Redux store, the engine sends its changes to the extension itself, and to the server when `mcp` is set: [the reference](/reference/devtools) lists each action type. An adapter and the engine do not report the same things; [keep your state library and give your AI superpowers](/blog/keep-your-state-library) shows both in one app.

## What should you try next?

Add `reduxReporter` to one store, connect your coding agent, and ask it what a click did. The [Redux guide](/libraries/redux/) has the setup and [the loop and the tools](/agent/loop) lists every call used here. For Redux Toolkit against the engine, read [Rocket State vs. Redux Toolkit](/blog/rocket-state-vs-redux-toolkit).
