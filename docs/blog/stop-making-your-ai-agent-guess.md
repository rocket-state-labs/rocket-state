---
title: Stop Making Your AI Coding Agent Guess
description: 'One prompt that makes your coding agent reproduce, observe, hypothesize, patch and verify, shown on a bug: a shop total stuck at $80 after a $15 fee.'
date: 2026-12-12
author: rocket-state-team
topic: ai-coding
keywords:
  - AI coding
  - debugging
  - prompts
  - coding agents
  - MCP
  - Zustand
  - app state
  - vibe coding
takeaways:
  - Telling an agent only "fix the bug" leaves the cause to be inferred; a five-step prompt (reproduce, observe, hypothesize, patch, verify) asks for evidence before any edit to application code.
  - 'A failing test is both the reproduction and the proof: it fails for the reason you describe before the patch, and it is the check that must pass after.'
  - In our example the events and state showed the tick reached the store with the right value, so the fault was in the page, and the same events appeared before and after the patch.
  - 'An event is evidence, not proof, and the test decides. If two patches fail, stop and compare what each one changed.'
faq:
  - question: Do I need Rocket State to use the prompt?
    answer: No. Step 2 says to use a tool that shows state changes if one is connected, and otherwise to add temporary console.log lines. The server supplies the observation as structured events.
  - question: Does this only work with Zustand?
    answer: 'No. Adapters exist for Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React''s own hooks. What each reports differs: a Redux event carries the action, while a Valtio event names no action and no origin. Read the page for your library.'
  - question: Does the agent need to be told to use the tools?
    answer: 'The server sends its own instructions to every client that connects, and each tool describes itself, so an agent can use them without extra instructions. The project also ships two skills, installed with npx rocket-state skills: rocket-state-mcp teaches the loop and how to set the server up, and rocket-state teaches the engine''s rules and API for an app that uses pods.'
  - question: Can the agent change my app's state through the server?
    answer: No. The tools that look at state read what the app reported, and two others, start_server and stop_server, turn the server's own listening off and on. None writes to your app. The agent changes state the way a user does, through the app.
order: 38
---

You tell your coding agent "the total is wrong". It changes something, and the total is still wrong. A symptom with nothing else leaves the cause to be inferred, and a wrong inference looks like a right one until you check.

The way out is a process, not a cleverer sentence: reproduce the bug, look at what the app did, name the possible causes, patch one and prove it. Below is that process as one prompt you can paste, and one bug it settles. The key input is state, the information an app remembers while it runs, such as whether the shopper ticked a box. We build Rocket State, an open-source server that lets an agent read how state changed, through MCP (the protocol a coding agent uses to call outside tools). The prompt works without it; the example uses the server to show what step 2 returns.

## What is the five-step prompt?

The prompt asks for evidence at each step and allows no application edits before step 4. Fill in the brackets:

<BlogVisual id="guess.prompt" />

Each step removes a guess: a failing test replaces "it seems wrong", observed values replace reading code for a cause, ruled-out suspects replace the first plausible patch, a check replaces "done". [Claude Code's best-practices page](https://code.claude.com/docs/en/best-practices) backs steps 1 and 5: it shows a prompt that asks for a failing test that reproduces the bug, advises a pass-or-fail check, and asks for the command and its output as evidence. It also suggests that after two failed corrections you start over with a better prompt, which is the last line here.

<BlogVisual id="guess.steps" />

The prompt is a checklist that asks for evidence at each step; the example below shows what each step produces on one bug.

## What does a wrong total look like?

A shop page lists two fuel cells at $40 and shows <code><Fact name="guess.stuckTotal" /></code>. The shopper ticks "Express shipping", a $15 fee. The total should read <Fact name="guess.dueAmount" /> and still reads <Fact name="guess.stuckAmount" />.

The store (built with Zustand, a library that holds state) keeps `quantity` and `express`. The page works the total out from them. This is the line that does it:

<<< @/../recipes/blog/stop-making-your-ai-agent-guess/app/OrderSummary.tsx#total{tsx}

Reading it leaves three suspects: the tick never reached the store, the store holds a wrong value, or the store is right and the page does not work the total out again. Each fits the screen.

## Step 1: how do you reproduce it?

Write the clicks as a test that fails for the reason you gave. This one mounts the page in jsdom (a browser simulated in Node) and does what the shopper did:

<<< @/../recipes/blog/stop-making-your-ai-agent-guess/order.spec.tsx#test{tsx}

Before any fix it fails on the second assertion: <code>'<Fact name="guess.stuckTotal" />' !== '<Fact name="guess.dueTotal" />'</code>. The first passes, so the page starts right.

## Step 2: how do you observe only what matters?

Ask for the events that touched the control that was used, not for everything. The loop is `status` first (keep its `cursor`, which marks "now"), then the click, then the reads. A script, not a model, made the calls below, with the server's own tools; the output is what it returned.

`get_state` for two paths:

<<< @/.vitepress/theme/blog/articles/stop-making-your-ai-agent-guess/captured/state-app.json

Then `list_events` with `path: "Order.express"` and `detail: "changes"`. The `path` filter returns events that changed something at, below or above that path. <Fact name="guess.eventCount" /> events came after the cursor (a saved gift note, the details panel, the tick). One touched `Order.express`:

<<< @/.vitepress/theme/blog/articles/stop-making-your-ai-agent-guess/captured/express-events-app.json

(Trimmed: each result's `cursor` and each event's `msSinceSessionStart` are left out; no value was edited.)

<BlogVisual id="guess.events" />

## Steps 3 and 4: which cause is it, and what is the smallest patch?

Hold each suspect against what was read:

<BlogVisual id="guess.suspects" />

<BlogVisual id="guess.chain" />

The server's own instructions say the same: if the state is right and the screen is not, the fault is in rendering. The server cannot see the page's `useMemo`, so the evidence points at where to read, and the test decides. React's documentation says `useMemo` returns the value it already has when no dependency changed, comparing each with `Object.is`. The array held `subtotal`, which did not change when the box was ticked. The patch adds the missing dependency:

<<< @/.vitepress/theme/blog/articles/stop-making-your-ai-agent-guess/captured/fix.diff

## Step 5: how do you know it is fixed?

Run the test, then repeat the observation. The test passes and the page reads <code><Fact name="guess.dueTotal" /></code>. The events from the patched run are the same: one `order/expressChanged`, `false` to `true`. That is the check for a bug in the page: the state side did not change, because it was never wrong, and the screen did. The prompt's last line asks for what was not checked: one test covers one click, so run the whole suite.

<BlogVisual id="guess.versions" />

The full example is in the repository:

<RecipeSource path="blog/stop-making-your-ai-agent-guess" />

## Where does this fit best?

- **It fits when the cause is not in one place.** If the cause is in one place, such as a thrown error with a stack or a wrong value in a pure function, the test and the code are enough, and a temporary `console.log` answers step 2.
- **An event is evidence, not proof.** It says what a store did and in what order, not why the code was written that way or what your product should do.
- **The example is a small, repeatable bug.** It was written for this article, the "browser" is jsdom driven by a script, and the calls come from a script, not an agent.
- **It reads what you connect, and each adapter says what its library names.** A store without a label is not reported, and what an adapter (the piece that connects a library to the server) reports depends on the library. A Zustand write with no name reports its changes but no action; Valtio and Recoil name no action and no origin; Legend-State names no action, only where loaded data came from; `useState` names no action, and its origin is the component whose handler called the setter (React 19.1 and later, in development).
- **It is for development.** Reporting goes to your own machine, and values under keys such as `password` and `token` stay in the app. With the session behind a build-time check nothing reports in a production build; put the reporter behind it too and the build carries none of the package.
- **It complements other tools.** Browsers, tests, the network panel and error trackers answer other questions. When the server returns no event for an action, [the troubleshooting page](/agent/troubleshooting) lists the causes.

## What should you do next?

Paste the prompt into your next stubborn bug. To let an agent read state changes, connect the server once; for Claude Code:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Then see [give your agent your state](/agent/) for the line your app needs. For why fixes keep failing, read [why your AI coding agent keeps failing to fix the same bug](/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug). For a whole app, read [the complete guide to debugging vibe-coded applications](/blog/debugging-vibe-coded-applications). To keep a fix from breaking something else, read [how to stop your AI coding agent from breaking working features](/blog/stop-your-ai-agent-from-breaking-working-features).
