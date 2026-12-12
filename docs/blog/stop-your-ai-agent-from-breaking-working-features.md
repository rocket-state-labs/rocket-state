---
title: Stop Your AI Coding Agent From Breaking Working Features
description: A coupon change leaves the cart total wrong after an item is removed. Small diffs, a baseline, a state invariant and an event diff, each run with real output.
date: 2026-12-11
author: rocket-state-team
topic: vibe-coding
keywords:
  - coding agents
  - regressions
  - vibe coding
  - tests
  - state invariants
  - MCP
  - Zustand
takeaways:
  - "Claude Code's own guidance says an agent with nothing to run stops when the work looks done, so give it a check that says what must stay true elsewhere."
  - 'A small diff is easier to review and to undo, but it is not proof: the small coupon change in this article contains the bug.'
  - A state invariant is one rule about what the app remembers that must hold after every action, and a test that tries every short sequence of actions found the break that no single recorded click showed.
  - Replaying a recorded interaction before and after a change shows what the change moved, and the state events name the one write that broke the rule.
  - State events do not prevent a regression; the tests do, and the events say which write to read when a test fails or no test exists yet.
faq:
  - question: Does this need Rocket State?
    answer: No for the first three steps. The small diff, the baseline test and the invariant test run in any project with any state library. Rocket State adds the event replay, which shows the state changes of a real interaction in the running app and names the write that moved a value.
  - question: Should I let the agent edit the tests?
    answer: That is a judgment for your project, and we measured nothing on it. The prompt above asks it not to edit the checks and to stop and report when one fails, so that a person reads a failing check. If a check is wrong, change it yourself and say why in the commit.
  - question: What if I change behaviour on purpose?
    answer: The baseline diff will show it. Read the diff, confirm it is the change you meant, and record a new baseline in the same commit as the change.
  - question: Does the replay need a browser?
    answer: Not in our run, where a script called the store's actions. In a real app, something else clicks (you, a browser tool or a test), and Rocket State reads the state changes. It does not click.
order: 22
---

Suppose you ask an AI coding agent for one small feature. The feature works. Later you find that something that worked yesterday does not. A coding agent with nothing to run that says what must stay true has only one signal left: its own work looks done.

The remedy is a short routine to run around every change: write down what must not change, record how the app behaves before, state one rule about the app's state (the information it remembers) that must hold afterwards, and compare behaviour after. Here it is on a small cart and a coupon change, with the real output of each step. Tests do the preventing. Reading the app's state events, which we also show, tells you which write broke the rule. A script, not a model, made every tool call in this article. We build Rocket State, the open-source MCP server (MCP is the protocol a coding agent uses to call outside tools) that produced those events, so read this as a demonstration from the team that made the tool.

## Why does an AI coding agent break features that already worked?

One way an agent breaks a working feature is that it checks what it was asked to build, and nothing tells it what else must keep working. Claude Code's [best-practices page](https://code.claude.com/docs/en/best-practices), which we read in full, puts it this way: Claude stops when the work looks done, and with nothing to run that comes back pass or fail, "looks done" is all it has. Its section "Give Claude a check to run" lists a test file, a build's exit code and "a script that diffs output against a fixture" as checks, and asks for the command and its output as evidence. The baseline replay in Step 4 is that last kind.

The same pattern shows up in research. A 2026 paper, [TDAD](https://arxiv.org/abs/2603.17973), opens by noting that coding agents resolve real issues but frequently introduce regressions (a regression: something that worked before and no longer does). In its setup, a plain baseline broke previously passing tests in 6.08% of cases. The models were two small open ones, so treat the number as evidence that the problem is measurable, not as a rate for the agent you use.

State makes it easy to hit. When two pieces of state must agree, such as the items in a cart and its total, every function that writes one has to keep the other right. A change that updates some of those functions and not the others creates a mismatch that no single click reveals.

## What is the cart, and what does the coupon change?

The cart keeps its items and a running total in cents, and has two actions, `add` and `remove`. We use Zustand, a library that holds state. The `zustandReporter` line is Rocket State's reporter: a function wrapped around the store that sends each write to the MCP server, under the label `Cart`. The file is `cart.mjs`:

<<< @/../recipes/blog/stop-your-ai-agent-from-breaking-working-features/before/cart.mjs#file

The third argument of each `set` is the write's name, which the Rocket State reporter shows an agent as the event's action. The feature request is: a coupon, `ORBIT10`, takes 10% off the total.

## Step 1: How do you keep the change small and say what must not change?

Ask for one feature in one file, write what "done" means before the agent starts, and name what must stay the same. Claude Code's page recommends the same shape: name the file, describe the symptom, say what "fixed" looks like. A prompt that does this (we did not run it with a model):

```text
Add a coupon code to the cart. ORBIT10 takes 10% off the total.

Done means:
1. `node --test` passes, including every check in cart.test.mjs. Do not edit those checks.
   If one fails, stop and tell me which one and why.
2. Adding the fuel cell (4000), adding the antenna (2500) and removing the antenna
   still gives the totals 4000, 6500, 4000, as before.
3. Whatever order the user clicks in, the total is the sum of the item prices less the coupon.

Change only cart.mjs. Show the diff and list every function you touched. Show the output
of `node --test`.
```

Commit before you ask, so a bad change is one `git restore` away. Claude Code's checkpoints can also roll edits back, but its docs say they cover files its own edit tools changed, not files a shell command touched, and that they work alongside git rather than replace it.

We wrote the change below by hand, in a shape a coding agent might produce; no model was used, and we claim nothing about any model's behaviour. It adds a `totalFor` function, a `coupon` field and an `applyCoupon` action, and makes `add` use `totalFor` (unchanged lines between the hunks are left out):

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/coupon-change.diff

`git diff --stat` reports one file, <Fact name="regress.insertions" /> insertions and <Fact name="regress.deletions" /> deletion. It is easy to read, and it contains the bug. `remove` still subtracts a price from the stored total, as if no coupon existed. A small diff makes review quicker; it does not make the change correct.

<BlogVisual id="regress.writers" />

## Step 2: How do you record a baseline before the change?

A baseline is a record of what the app does today, written down before you change it, so a later run has something to be compared against. Record it twice, in two places that catch different things.

**In a test.** This check needs no Rocket State and works with any state library. It performs the interaction and asserts the totals it always produced:

<<< @/../recipes/blog/stop-your-ai-agent-from-breaking-working-features/before/cart.test.mjs#baseline

**In the running app.** With the session on, an agent's loop is two calls around an action: `status` for a cursor that marks now, then, after the action, `wait_for_event` with that cursor. [The debugging guide](/blog/debugging-vibe-coded-applications) walks through the loop; the tools are on [the loop and the tools](/agent/loop). Here our script made those calls, with its own scripted clicks: it saved each event's action, paths and values before and after, and dropped each event's id and time, which differ on every run. This is the file, one line per event, from the unchanged cart:

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/events-baseline-before.txt

`(none)` means that side did not exist, which is how the server shows an item added or removed ([What the agent reads back](/agent/events)). The first event a store sends lists everything it holds, so our script takes its cursor after that event, and the baseline starts at the first click.

## Step 3: What is a state invariant, and how do you test one?

A state invariant is a rule about the state that must be true after every action, whatever order the actions came in. Ours: the total equals the sum of the item prices, less the coupon's percentage. The baseline covers the three clicks you thought of. The invariant covers the ones you did not, by trying every sequence of up to four actions out of <Fact name="regress.actions" /> (add the fuel cell, add the antenna, remove either, apply `ORBIT10`) and checking the rule after every step. That is <Fact name="regress.sequences" /> sequences, and it runs in milliseconds:

<<< @/../recipes/blog/stop-your-ai-agent-from-breaking-working-features/before/cart.test.mjs#expected

In the loop over sequences, after each action:

<<< @/../recipes/blog/stop-your-ai-agent-from-breaking-working-features/before/cart.test.mjs#check

The same test file has a third check, the acceptance criterion: `ORBIT10` on a 40.00 cart gives 36.00. We ran all three checks against the cart before the change, after it, and after the fix (the last row, a control, comes in Step 4):

<BlogVisual id="regress.checks" />

The failing run names the shortest broken sequence:

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/invariant-failure.txt

<BlogVisual id="regress.grid" />

The check written for the feature passed. The rule written before the change is the one that failed.

## Step 4: How do you compare events after the change?

Replay the same interaction on the changed app and compare it to the saved file with `diff`. For the baseline interaction the difference is nothing:

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/diff-baseline-before-after.txt

That result is information: for those three clicks, the coupon change moved nothing that existed. To see that the comparison can fail, we broke an old path on purpose in a copy of the changed cart (a control): the default discount `?? 0` became `?? 10`, so carts with no coupon got 10% off. The baseline and invariant tests fail, and so does the diff, on every line:

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/diff-baseline-before-control.diff

The real coupon bug lives where no baseline could reach it, because the baseline was recorded before the coupon existed. So we replayed a second interaction that only exists now: add the fuel cell, add the antenna, apply `ORBIT10`, remove the antenna. This is the last of the <Fact name="regress.couponEvents" /> events the server returned, as it returned it:

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/coupon-after-last-event.json

<BlogVisual id="regress.console" />

One item of 4000 with 10% off is <Fact name="regress.fixedTotal" />. The event says <Fact name="regress.brokenTotal" />: `cart/removed` subtracted a full price from a discounted total. `get_state` returns the same <Fact name="regress.stateTotal" /> with `coupon` set to <Fact name="regress.stateCoupon" /> and <Fact name="regress.stateItems" /> item in the cart. The fix makes `remove` use the same `totalFor` as the other two writers:

<<< @/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/fix.diff

After the fix, all three tests pass, the baseline replay is still identical, and the coupon replay differs from the broken run on one line only: the last total is <Fact name="regress.fixedTotal" />.

<BlogVisual id="regress.replay" />

An intended change also shows up in such a diff. When you mean to change behaviour, read the diff, decide it is right, and record a new baseline. The diff exists to make a change visible, not to forbid it.

## What do state events not do?

State events do not prevent a regression. The tests above stopped the break; the events showed which write caused it and what it left behind. Events complement tests in three ways: they let an agent or a person see the state change of a real interaction in the running app, including clicks no test covers; they name the action and the path; and they give a baseline you can record without writing assertions. They do not decide what is correct. For that you wrote the invariant.

Limits of what we show:

- **The demo has no screen.** The replay calls the store's actions directly, as a click handler would. With a real interface, a browser tool performs the click, and Rocket State is not browser automation: it reads state while another tool drives.
- **A store reports when it has a reporter and a label.** This one is Zustand. Each library has an adapter of its own, and they do not all report the same things; a Zustand write with no name reports its changes but no action ([What the agent reads of a Zustand store](/libraries/zustand/what-the-agent-reads)).
- **The server holds a limited window.** It keeps the last <Fact name="mcp.eventLimit" /> events, and one `wait_for_event` call returns them a page at a time, so a long replay is read in pages with `list_events`.
- **Timing can reorder events.** A replay that involves a network request can finish in a different order on another run. Wait for the request to finish, or compare per label.
- **It is for development.** Reporting goes to your own machine and is left out of a production build behind a build-time check ([Out of your production build](/agent/production)).

## When is this more than you need?

You do not need the event replay when your app is small enough to click through in a minute, or when a test already covers every path. The test-only routine (small diff, baseline test, invariant test) needs no Rocket State and works in any library. A derived value also needs no invariant if it is never stored: a total computed from the items cannot disagree with them. That is a design choice, and in Rocket State's own engine a computed pod does it, following its sources ([Test your state](/learn/practice/testing)). Where the total is stored, as here, the invariant is what protects it.

## How do you run it yourself?

Install the two packages (we ran zustand <Fact name="regress.zustand" /> and rocket-state <Fact name="regress.release" /> on Node <Fact name="regress.node" />), save the `cart.mjs` above, and run the test file. The full example is in the repository: `cart.test.mjs` holds the baseline test, the coupon test and the invariant test, and `main.mjs` is the app's entry; each version of the cart has its own folder.

<RecipeSource path="blog/stop-your-ai-agent-from-breaking-working-features" />

```bash
npm install zustand rocket-state
node --test cart.test.mjs
```

The test file skips an action the cart does not have yet (`state.applyCoupon?.('ORBIT10')`), so the same file runs before the change, after it and after the fix.

With no session on, the reporter reads nothing of the store, so the tests run unchanged ([In a test](/libraries/zustand/setup#where)). To see the events yourself, connect your agent (`claude mcp add rocket-state -- npx rocket-state mcp`; other clients are on [Run the server, connect your agent](/agent/connect)), then turn the session on in your entry file in development:

<<< @/../recipes/blog/stop-your-ai-agent-from-breaking-working-features/before/main.mjs#main

Then ask your agent to call `status`, drive the three clicks (with a browser tool or by hand), call `wait_for_event` with that cursor and `detail: "changes"`, and save the result as your baseline. We did not run that request with a model. To teach an agent the loop, run `npx rocket-state skills`. For the debugging side of the same app, read [the complete guide to debugging vibe-coded applications](/blog/debugging-vibe-coded-applications). For building an app so this routine is cheap from the start, read [how to build AI-friendly applications from day one](/blog/build-ai-friendly-applications-from-day-one).

The next step is the [agent guide](/agent/): it covers the server, the tools and your state library's adapter.
