---
title: 'Debug App State With AI: From a Click to Root Cause'
description: 'A method for state bugs that span stores: make it repeat, order the events, find the first one where the stores disagree, then test the cause.'
date: 2026-12-12
author: rocket-state-team
topic: ai-coding
keywords:
  - debugging
  - application state
  - MCP
  - coding agents
  - Zustand
  - TanStack Query
  - race condition
  - regression test
takeaways:
  - 'A state bug that spans several stores can be found by order: make the failure repeat, list every change in the order it happened, and find the first change after which the stores disagree.'
  - 'A rule that must always hold, such as "the shipping shown is for the number of items in the cart", turns a list of events into one question: the event after which it stopped being true.'
  - The event closest in time to the failure is not proof of the cause, so test the cause by changing one thing, such as the order the answers arrive in, and see whether the symptom moves.
  - In this run, the action name of the bad write led to its one writer with a single search, and a test that settles the order by hand failed before the fix and passed after it.
faq:
  - question: Does this only work with Zustand and TanStack Query?
    answer: No. According to the docs, the server has adapters for Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks, and Rocket State's own engine reports too. What each reports differs, so read the page for your library. The method does not depend on any of them.
  - question: Does the order of events across different stores match the order the code ran in?
    answer: In this run it did. Events of one turn of the program can share a millisecond, so read the id, not the clock. The clock is stamped in the app when each change is reported, and the server numbers events as it receives them.
  - question: Can the tool change my app's state?
    answer: The tools that look at state read what the app reported, and two others, start_server and stop_server, turn the server's own listening off and on. None writes to your app. A change reaches the app the way a user's does, through the app, or through a browser or device tool.
order: 20
---

Suppose a customer adds two items to a cart and the page totals the shipping of one. Every file looks right. The fault is not in any line: it is in the order in which three pieces of state changed. State is the information an app remembers, such as what is in the cart, which step the page is on, and what the server last answered. A store is the place an app keeps one part of it. When the outcome depends on which of two things finishes first, the bug is a race condition, and code that only reads files has to guess the order.

This article gives a method that does not guess: make the failure repeat, list the state changes in order, find the first change after which the stores disagree, test your idea of the cause, read only the code behind that change, and lock the fix with a test. We run it on a small made-up checkout with three stores, and it ends at one write, <Fact name="root.badWriteMs" /> milliseconds after the first click.

We build Rocket State, an open-source MCP server (MCP is the protocol a coding agent uses to call outside tools) that lets an agent read an app's state and each change to it. The events below came from it. No model took part: a script of ours made every tool call, and the method does not depend on the tool.

## What is the method, in six steps?

Each step produces something you can check.

1. **Reproduce.** Make the failure happen the same way every time, or you cannot tell a fix from luck.
2. **Order.** List every state change from the first click to the symptom, in order, with the name of the action that made it.
3. **Find the first divergence.** Write a rule that must always hold across the stores, and find the first event after which it fails.
4. **Hypothesise and test.** Say what caused it, then change one thing that should move the symptom if you are right.
5. **Inspect the code you were pointed to.** The action name of the bad write leads to the code that made it. Read that, not the whole app.
6. **Lock it.** Write a test that fails for this bug, apply the smallest fix, and run the test and the original reproduction again.

Steps 4 to 6 follow the order of [VS Code's guide to debugging a bug with an agent](https://code.visualstudio.com/docs/agents/guides/debug-runtime-failure). We read it to compare workflows: it treats an explanation from reading code as a hypothesis, confirms it with the debugger, then asks for a regression test that fails before a minimal fix. What differs here is the evidence in steps 2 and 3.

## What is the checkout, and what goes wrong?

The example is a made-up checkout with three stores. `Cart` (Zustand, a state library) holds the items. `Ui` (also Zustand) holds what the page shows: the step and the shipping quote. `Queries` is a TanStack Query cache, a library that fetches server data and keeps it by key. Here it holds what the shipping service answered, one entry per number of items. When the number of items changes, the code asks the cache for the quote for that number and copies the answer into `Ui`. The essential lines:

<<< @/../recipes/blog/from-user-interaction-to-root-cause/checkout.mjs#ui{js}

<<< @/../recipes/blog/from-user-interaction-to-root-cause/checkout.mjs#refresh{js}

The full example is in the repository:

<RecipeSource path="blog/from-user-interaction-to-root-cause" />

The customer adds a fuel cell, adds an antenna 200 ms later, and presses "Review order" at 850 ms. The shipping service answers for one item in 900 ms and for two items in 300 ms. A "screen" function prints what the page would show. This is the screen from the same run as the events below (the screen's clock and the events' clock differ by about a millisecond):

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/screen-article.txt

Two items cost <Fact name="root.subtotal" /> and shipping for two items is <Fact name="root.rightShipping" />, so the total should be <Fact name="root.rightTotal" />. The page ends on <Fact name="root.wrongTotal" />, and nothing on the screen says which store is wrong or when.

## How do you make the failure repeat?

Pin down every input that decides the order, then run it more than once. Here the order is decided by how long each answer takes, so the demo fixes those delays at 900 ms for one item and 300 ms for two. On a real network the bug would come and go, and a fix would look like luck.

We ran the script three times. The order of the <Fact name="root.eventCount" /> events was identical, and each landed within <Fact name="root.repeatSpread" /> ms of the same offset from the first click (the last one at <Fact name="root.repeatLast" /> ms). A failure that repeats lets you compare a run before and after a change.

## What does the loop read first?

The loop starts with the `status` tool, whose cursor (a marker for "now") you keep. Then the customer acts, through a browser tool or a person, and `wait_for_event` returns what happened after the cursor. Trimmed to the fields that matter, `status` returned:

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/status-article.json

The labels are the names the stores report under (`Queries mutations` is the cache's list of mutations, empty here). Then the wait, with `detail: "changes"` so each event carries its values before and after, and `settleMs: 1500` so the call returns only after the app has been quiet that long, not at the first event:

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/wait-args-article.json

It returned <Fact name="root.eventCount" /> events. One line each, in order, with the milliseconds after the first click:

<BlogVisual id="root.events" />

Each row is one entry of the JSON the call returned. The cache entries say `inactive` because no component observes them. Events within one turn can share a millisecond, so the order is the event `id`, not the clock.

<BlogVisual id="root.console" />

## Which store is wrong?

Compare the stores against a rule, event by event. The rule here is: the shipping the page shows is for the number of items in the cart. It is our rule, chosen by reading the symptom; the server does not know it. We made the table below with a script that replays each event's `changes` and records, after each event, how many items the cart held and which count the shipping in `Ui` was for. A person, or an agent, could read the same off the list.

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/rule-article.txt

The rule holds after <Fact name="root.heldFor" /> events and fails after event <Fact name="root.badWriteNumber" />, a `ui/shippingCopied` write. That is the first divergent event.

<BlogVisual id="root.lanes" />

Then ask each store what it holds. `get_state` returned this (the two functions of `Ui`, which the server shows by name, are left out; the long keys are the paths we asked for, written as the docs write them):

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/state-article.json

`Cart` is right: two items. The `Queries` cache is right: each entry holds the answer for its own key. `Ui` is the one store that holds a value for the wrong number of items. In this run a screenshot would show only the `Ui` value.

<BlogVisual id="root.stores" />

## Does the first divergent event prove the cause?

No. Temporal order is a clue, not proof of causality. The `Ui` event just before the bad write is `ui/stepChanged`, <Fact name="root.nearestGap" /> ms earlier, when the customer pressed "Review order". It is the closest event in time on that store and it is innocent: its only change is `Ui.step`. Reading the list by "what happened right before" blames the wrong event.

What the events show is narrower. The bad write copied <code><Fact name="root.oldAnswer" /></code>, the answer cache entry `["shipping",1]` had just received (event <Fact name="root.oldAnswerNumber" />) for a request that began at the first click. The cache says what happened to a query, not why a fetch started, so a fetch has no origin and we match the copy to the answer by value. That is an inference, and we test it.

<BlogVisual id="root.nearest" />

Our hypothesis: the code that copies the answer into `Ui` accepts whichever answer arrives last, not the answer for the newest request. If so, changing only the order of the answers should move the symptom. We made the quote for two items the slow one (900 ms) and the one for one item the fast one (300 ms), and changed nothing else:

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/screen-flipped.txt

The page ends right, on <Fact name="root.flippedTotal" />, and the wrong copy has moved earlier: the answer for one item arrives first, at <Fact name="root.flippedWrongMs" /> ms, and `Ui` shows shipping <Fact name="root.wrongShipping" /> for two items until the answer for two items replaces it at <Fact name="root.flippedRightMs" /> ms. The rule check on this run fails after event <Fact name="root.flippedBreak" /> and heals at event <Fact name="root.flippedHeal" />. The symptom followed the order of the answers, in both directions. That supports the hypothesis better than the order of the first run did. It does not prove there is no second cause.

<BlogVisual id="root.flip" />

## Which code do you read?

Read the code the evidence points to. The bad write carries the action name `ui/shippingCopied`, so one search finds who writes it:

<<< @/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/grep-checkout.txt

One caller: the second line, inside `refreshShipping`. It copies the quote after the `await`, whatever the cart holds by then. The bug needed one function of the app, not a read of every file. Naming writes is worth doing in any library: a name is a string you can search for.

## How do you lock the fix with a test?

Write the test first and watch it fail for the right reason. A test on real timers would depend on the machine, so this one settles the order by hand: the two answers are promises the test resolves itself, the newest request's first. The essential lines:

<<< @/../recipes/blog/from-user-interaction-to-root-cause/checkout.test.mjs#test{js}

Run with `node --test`, it fails on the buggy file with the symptom we found, not a setup error: <code><Fact name="root.testActual" /> !== <Fact name="root.testExpected" /></code>, the shipping is for one item and the cart holds two. The smallest fix is one line: only the newest request may write, and an answer for an older cart stays in the cache, unshown:

<<< @/../recipes/blog/from-user-interaction-to-root-cause/fixed/checkout.mjs#fix{js}

The test then passes. Run the original reproduction again: the events are the same up to event <Fact name="root.oldAnswerNumber" />, because the old answer still arrives and the cache still stores it, and there is no event <Fact name="root.badWriteNumber" />. `get_state` returned `Ui.shipping` as <code><Fact name="root.fixedShipping" /></code>, the rule held after every event, and the screen log of that run ends on <code><Fact name="root.fixedLastScreen" /></code>. An alternative is not to copy the answer at all, and to read the quote for the current cart from the cache when the page needs it. That is a larger change, and which one fits depends on your app.

<BlogVisual id="root.verdict" />

## Where does this fit best, and what does it read?

This fits best when the cause spans several stores or an order of events. When the cause is in one place, a thrown error comes with a stack and a console line, and a wrong value in a pure function is found by reading it or by a test; if the failure repeats under a debugger, a breakpoint or a logpoint can answer the same question, as the VS Code guide above describes. Browser tools are the subject of [beyond browser MCP](/blog/beyond-browser-mcp). What the example is, and what it reads:

- **The demo is a small checkout.** Its delays are fixed so the order repeats; real timing varies, which is why step 1 comes first. The "screen" is a function that prints. If the stores hold the right value and the page does not show it, the fault is in rendering.
- **An event is evidence, not proof.** It says what a store did and in what order, not why the code was written that way. The rule in step 3 is yours, and a wrong rule finds the wrong event.
- **It reads what you connect.** An adapter (a small piece of code that reports one library's state) exists for each supported library, and adapters do not all report the same things. A Zustand write with no name has no action. When an event is missing, [the troubleshooting page](/agent/troubleshooting) lists the causes.
- **It is for development.** Reporting goes to your own machine, behind a build-time check that a production build removes, and a value under a key such as `password` or `token` is kept in the app. It complements tests, browser control and production monitoring. The package is at release <Fact name="root.release" />; pin the version, because the API may change before the first full release.

## How do you run it yourself?

Install the packages (we ran zustand <Fact name="root.zustand" />, @tanstack/query-core <Fact name="root.query" />, rocket-state <Fact name="root.release" /> and Node <Fact name="root.node" />), and connect your agent's client to the server:

```bash
npm install zustand @tanstack/query-core rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

Then use the files of the example. `node app.mjs` starts the checkout, waits 3 seconds (time to call `status`), and plays the customer; `SLOW_QUOTE_FOR=2 node app.mjs` flips which quote is slow; `node --test` runs the test, which needs no server. A prompt to try: "The total is wrong with two items in the cart. Find the first state change after which the shipping does not match the cart."

The next action is the tools: every argument of each one is on [The loop and the tools](/agent/loop), and [Run the server, connect your agent](/agent/connect) sets up your client. The pages for [Zustand](/libraries/zustand/) and [TanStack Query](/libraries/tanstack-query/) say what each reports. For the same loop on one store, read [what happens when your coding agent can see your application state](/blog/when-your-ai-agent-can-see-application-state); for why runtime context matters, [what runtime context in AI coding means](/blog/runtime-context-in-ai-coding); and for a cache on its own, [AI-powered debugging for TanStack Query](/blog/debug-tanstack-query-with-ai).
