---
title: Why Your AI Coding Agent Keeps Failing to Fix the Same Bug
description: An AI coding agent repeats a failed fix when one symptom has many causes. See five bugs behind one cart badge, the evidence that separates them, and a prompt.
date: 2026-12-12
author: rocket-state-team
topic: ai-coding
keywords:
  - AI coding agents
  - debugging
  - MCP
  - Redux
  - React
  - runtime evidence
  - prompts
takeaways:
  - A coding agent often repeats a failed fix when one symptom has several plausible causes and nothing in front of it says which one is real.
  - In our small cart app, five different bugs each leave the badge at 0, and each patch changed the badge for its own bug and for none of the other four.
  - 'Before any edit, ask what was dispatched, what the store holds afterwards, and what the screen shows: in this run the five bugs answered those three differently.'
  - A correct fix can leave the screen unchanged, so a fix needs a check that shows progress when the screen does not.
faq:
  - question: Should you start a new chat after two failed attempts?
    answer: "Anthropic's best-practices page for Claude Code recommends it: after two failed corrections, run /clear and write a better prompt instead of a third correction, because the conversation then holds two failed attempts for the agent to keep re-reading. Fold into the new prompt what the evidence showed."
  - question: Does the server change your app?
    answer: "No: every tool that looks at state only reads, and the agent changes state the way a user does, through the app. Two tools, start_server and stop_server, turn the server's own listening on and off and change nothing in the app."
  - question: Does it work with Cursor or Codex, not only Claude Code?
    answer: The server is started with npx rocket-state mcp, and its documentation lists setup for Claude Code, Cursor and Codex, and a JSON entry for other clients that speak MCP. The captures call the server through a plain MCP client, the same calls every client makes.
  - question: Does anything leave your machine?
    answer: "The app sends reports to a server on 127.0.0.1 by default, in development only. What a tool returns goes to your agent's model like any other tool output, so keep secrets out of reported state: values under keys that name a secret are replaced by a Redacted tag in the app, but a secret under another name is not."
order: 15
---

You tell your AI coding agent (a program that reads and edits your code for you) that the cart badge still says 0 after you click "Add to cart". It edits some code and says the bug is fixed. The badge still says 0. You ask again, it edits something else, and a few rounds later you are back where you started.

This loop often starts when one symptom has several plausible causes and nothing in front of the agent tells them apart. The screen shows the same 0 whether the click never reached your code, the app's _state_ (the information it remembers, such as the items in a cart) was changed wrongly, or the page drew it wrongly. An agent that picks the likeliest cause is guessing, and a wrong guess looks like a right fix that did not work. The way out is to collect evidence about what the app did before anyone edits, then check the fix against the same evidence. Below: five bugs that leave one badge at 0, what each looks like in real output, and a prompt you can reuse.

We build Rocket State, an MCP server (MCP, the Model Context Protocol, is the standard way an agent connects to a tool) that lets a coding agent read an app's state. The evidence here comes from it, and every tool call here was made by a script of ours over MCP, the way a client makes them, so the outputs are the server's real responses. The method works with any source of evidence.

## Why does a fix attempt fail?

A fix attempt fails for a handful of reasons, and most failed loops combine several of them.

### Why can one symptom have so many causes?

A screen shows only the last step of a long chain, so many different faults end in the same picture. Between a click and a number on screen sit a handler (the code that runs on the click), a call that changes state, the code that works out the new state, the place the state is stored, the code that reads it and the component that draws it. A fault in any link leaves the number unchanged. If the agent cannot see the links, it picks one by plausibility, and each pick costs a round.

<BlogVisual id="samebug.chain" />

### Why does an earlier guess keep steering the agent?

Every failed attempt stays in the conversation, and the agent keeps reading it. Anthropic's best-practices page for Claude Code says that after you correct the same thing twice, a third correction mostly adds to a conversation that already holds two failed attempts, and recommends `/clear` plus one new prompt that folds in what you learned.

### Why does a missing reproduction hurt?

If the agent never reproduces the bug, it fixes the description of the bug. The same page says to describe the symptom and say what "fixed" looks like up front. "The badge says 0" is a symptom. "Click the button in the header, expect 1" is a reproduction with a pass condition.

### What is a wrong state boundary?

A wrong boundary means the fix lands in a different layer than the fault. A badge that says 0 invites an edit to the badge. If the store (the one place the app keeps its state) was never told about the click, that edit cannot help. The bugs below sit in four different places: the handler, the reducer, the shape of the state and the component.

### Why do unverified fixes cause repeat failures?

An agent that cannot check its own work reports "done" on a guess. The same page lists this as a common way a session goes wrong: Claude said it was done and it was not, usually because it had no way to check, and it recommends asking for evidence, such as the command run and its output. A study of about 33,000 agent-written pull requests on GitHub (arXiv 2601.15195) reports that bug-fix and performance tasks have the lowest merge success of the categories it examined; its abstract gives no cause, so we claim none.

## What does one cart badge with five bugs look like?

The example is a small shop, written for this article, with a header badge that should show how many items are in the cart. It is a made-up app, not a customer's. It uses Redux, a state library, and five bugs that we can switch on one at a time. Four words come up: the **store** holds the state; **dispatch** sends the store an _action_, a small message such as `cart/added`; a **reducer** is the function that takes the current state and an action and returns the new state; a **selector** is the function a component uses to pick a value out of the store.

| Bug               | The faulty line                                                      | Where the fault sits      |
| :---------------- | :------------------------------------------------------------------- | :------------------------ |
| 1 `noDispatch`    | `onClick` is `() => add` (the call has no parentheses)               | The handler               |
| 2 `wrongType`     | The button dispatches `cart/add`, the reducer handles `cart/added`   | Handler and reducer disagree |
| 3 `inPlace`       | The reducer does `state.items.push(item)` and returns `state`        | The reducer               |
| 4 `staleCount`    | The badge reads `cart.count`, which no reducer updates               | The shape of the state    |
| 5 `noSubscribe`   | The badge reads `store.getState()` while rendering and never subscribes | The component          |

Bug 5, a badge that never subscribes, is the one the site's own demo shows, and [what happens when your agent can see your application state](/blog/when-your-ai-agent-can-see-application-state) walks through it and through bug 1, a button that is not wired, with the full loop. This article leads with the other three, because they are the ones a screen hides best.

Each bug alone leaves the badge at 0 after one click. We ran five copies of the app, one bug each, one click each (a DOM click in jsdom, a simulated browser), and read the badge text. All five read 0, and a control copy with no bug read 1. We also applied each of the five patches to each buggy app: a patch changed the badge for its own bug only, and the other four stayed at 0. The screen cannot rank the causes.

## What does the evidence say before anyone edits code?

Three observations separate the five bugs: what was dispatched, what the store holds afterwards, and what the screen shows. A screenshot gives only the last. A failing test, a `console.log` in the handler and the reducer, or [Redux DevTools](https://github.com/reduxjs/redux-devtools) (its README says it monitors a store's actions and state) can give the other two, if the agent can read them.

Our script called the Rocket State MCP server the way a coding agent's client does. The loop is two calls around the action: `status` returns a cursor that marks now, the action happens (here, the click), then `wait_for_event` with that cursor returns what happened since, with `detail: "changes"` adding each value before and after. `get_state` reads the store. The tools read what the app reported and never write to your app; two of them, `start_server` and `stop_server`, turn the server's own listening on and off. Redux reports to the server through a _middleware_ (code that sees every action on its way to the reducers), added with one line: `reduxReporter({ identify: 'Shop' })`. Below is what the server returned, as returned (the long `status` replies are left out here and kept in the raw transcripts).

**Bug 2, `wrongType`: the action arrived and changed nothing.**

<<< @/.vitepress/theme/blog/articles/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/captured/wait-wrongType.json

The event has an action and no `changes`. The reducer ignored `cart/add`, and `get_state` still shows `"items": []`.

**Bug 3, `inPlace`: the store changed, and Redux was not told.**

<<< @/.vitepress/theme/blog/articles/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/captured/wait-inPlace.json

The store holds the item, and the event carries `changedInPlace: true`: the state is the same object as before the action, so components that compare objects were never told. Redux's style guide puts it this way: mutating state "is the most common cause of bugs in Redux applications".

**Bug 4, `staleCount`: the store is right, and a copy of the number is not.**

<<< @/.vitepress/theme/blog/articles/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/captured/wait-staleCount.json

Only `items[0]` changed. `get_state` for `Shop.cart` returns `{ "items": ["fuel-cell"], "count": 0 }`: the count sits next to a list that now disagrees with it.

Bug 1 gave no event at all: the wait ran out with `timedOut: true`, and `status` after the click still said `connected: true`, so the silence was not a broken connection. Bug 5 gave the same event as bug 4, with a store that holds `{ "items": ["fuel-cell"] }` and no `count`. Read together:

<BlogVisual id="samebug.evidence" />

Two notes on reading these events. An event is evidence, not proof: bugs 4 and 5 produce the same event, and only the store's shape (`count: 0`) separates them. And "the store is right and the screen is wrong" narrows the search to rendering without naming the component, so the agent still reads code, but it reads the right code.

## Why can a correct fix look like a failed one?

A correct fix can leave the screen unchanged when a second bug sits behind the first. We built that case, an app with bugs 1 and 4, and ran it three times, as three reloads: with both bugs, after the handler patch, after the count patch.

<BlogVisual id="samebug.rounds" />

Between rounds 1 and 2 the badge did not move, so a person or an agent judging by the screen may conclude that the first patch failed and undo it. The evidence says otherwise: the click now reaches the store. Only the evidence shows the patch worked, and it points to the next fault.

"Done" should mean that the same steps, run again, change the observations in the expected direction, and that a test that failed before now passes. The Claude Code best-practices page recommends the same shape: give the agent a check it can run, and ask for the output as proof.

## What prompt makes an agent collect evidence first?

A prompt can ask for a reproduction, rival causes and evidence before any edit. This one is independent of any tool:

```text
Bug: after the user clicks "Add to cart", the header badge still shows 0. Expected: 1.

Do not edit any code yet.

1. Reproduce it. Give the exact steps and what you saw: the screen text and any console output.
2. List every cause you consider plausible, at least three. For each one, name the file and line,
   one observation that would confirm it and one that would rule it out.
3. Collect those observations before editing. At minimum: what was dispatched or called on the
   click, what the state holds afterwards, and what the component received. Report the actual
   values, not a summary of them.
4. Say which causes the evidence rules out. If more than one remains, collect more evidence.
5. Change only what the remaining cause needs.
6. Verify: repeat step 1, show the same observations again, and add a test that fails without
   your change and passes with it. If the screen did not change, say whether the observations did.

If two attempts fail, stop and send a summary: what you tried, and what each attempt changed
in the observations.
```

<BlogVisual id="samebug.prompt" />

With the Rocket State server connected, step 3 becomes `status`, the click, `wait_for_event` with `detail: "changes"`, and `get_state`. `npx rocket-state skills` writes two skills into the project: `rocket-state-mcp` teaches an agent that loop, and `rocket-state` teaches the engine's rules for apps that use pods.

The prompt follows the reasons above: a reproduction (step 1), rival causes (step 2), evidence beyond the screen (step 3), a fix in the right layer (steps 4 and 5) and a check that works when the screen does not (step 6). Its last paragraph stops after two failed attempts instead of adding a third.

## Where does this fit, and what does it read?

A failing test that reproduces the bug, your console and Redux DevTools are strong sources of evidence, and the prompt above works with all of them. The server adds the changes between two moments, read from the store's own reports, without adding log lines.

What it reads, stated plainly:

- **It reads what a library reports, and the page shows how it draws.** Redux events show actions and state. Which component re-rendered is read in the page, with a browser tool or a test.
- **Adapters and the engine report what each can name.** This article used the Redux adapter (the one-call connector for that library). A Redux event has an action and no origin (a name for where the change came from). Some adapters report an origin where their library names one (the component behind a React hook's setter, the actor behind an XState event), and Rocket State's own engine adds the origin you pass with `origin()` and the cause of each reaction.
- **A write its library tells nobody about makes no event.** A Zustand `set` that returns the state it was given tells no listener, so no event follows; the next write that makes a new object shows it. A Redux action that changes nothing is still an event, as bug 2 showed.
- **It runs in development.** Put the session behind a build-time check, such as `process.env.NODE_ENV !== 'production'`, and nothing reports in a production build; put the reporter behind it too and the build carries none of the package.
- **What it returns goes to your agent.** Values under keys such as `password` or `accessToken` are kept in the app and shown as `Redacted`. A secret kept under another name is sent as it is, so name that key in `redact` or leave the store out.
- **When no event follows an action,** the action did not reach the reported state, unless it changed the state in place, the field is not observed, or another instance of the store took it. `status` tells a stopped server, an app that has not connected and a label left out by a filter apart, and the [troubleshooting page](/agent/troubleshooting) lists the cases.
- **How the capture was made.** The page ran in jsdom with a DOM click, and a script made every call; the outputs are the server's real responses. The agent loop described here is the failure mode these outputs explain.

## What should you do next?

Read the [agent guide](/agent/) for the server, the two-call loop and every tool. Connect the server once (for Claude Code, `claude mcp add rocket-state -- npx rocket-state mcp`), add the reporter for your store in development ([every library has a page](/libraries/)), then give your agent the prompt on your next stubborn bug.

For the full loop on one cart, read [what happens when your agent can see your application state](/blog/when-your-ai-agent-can-see-application-state); for the idea behind it, [what runtime context is and why it matters](/blog/runtime-context-in-ai-coding). If you build mostly by prompting, [the complete guide to debugging vibe-coded applications](/blog/debugging-vibe-coded-applications) starts from zero, and [how to stop your agent from breaking working features](/blog/stop-your-ai-agent-from-breaking-working-features) covers the other side of the loop.

### The essential lines of the example

The five bugs live in a few lines of one file, `shop-app.mjs` (React <Fact name="samebug.react" />, redux <Fact name="samebug.redux" />, react-redux <Fact name="samebug.reactRedux" />). A bug is on while its name is in `faults`; removing the name is the patch.

<<< @/../recipes/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/shop-app.mjs#reducer

<<< @/../recipes/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/shop-app.mjs#button

<<< @/../recipes/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/shop-app.mjs#store

The full example is in the repository.

<RecipeSource path="blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug" />
