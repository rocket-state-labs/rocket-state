---
title: Your AI Coding Agent Is Programming Blind
description: A coding agent reads what your code means to do, not what it did. One cart bug, three suspects in the file, and the one state event that names the culprit.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - coding agents
  - runtime visibility
  - MCP
  - app state
  - Zustand
  - debugging
  - race condition
takeaways:
  - A coding agent that only reads code knows what an app is meant to do, and has to guess what it did when a user clicked.
  - Some bugs live in the order things ran, not in any one line. A late server answer can overwrite what a click just added.
  - Agents that drive a browser already read the screen, console and network, but those tools do not return each write to a store in order.
  - A state event shows which write added the item, which one removed it, and when, so a hypothesis is settled by reading, not by guessing.
faq:
  - question: Does this only work with Zustand?
    answer: No. The server has adapters for Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks, and Rocket State's own state engine reports too. What each reports differs, so read the page for your library.
  - question: Does an agent need to be told to use it?
    answer: The tools describe themselves to every client that connects, so an agent can use them without extra instructions. The project also ships two skills, installed with npx rocket-state skills. One teaches the loop and how to connect a store, and the other teaches Rocket State's own engine.
  - question: Can the agent change my app's state through it?
    answer: No. No tool writes to your app. Six read what the app reported, and two start and stop the server's own listening. The agent changes state the way a user does, through the app.
order: 1
---

A coding agent reads your code, so it knows what your app is meant to do. It does not see what the app did when someone clicked. Most of the time that gap costs nothing. Sometimes it is the whole bug: every file is correct, and the result is wrong because of the order things ran in.

This article shows one such bug in a small cart we built for this article on Zustand, a library that holds state (the information an app remembers). Reading the file leaves three suspects in the code, and a fourth outside it: a click that never reached the store. One state event names the culprit. We build Rocket State, the open-source MCP server that produced those events (MCP is the protocol a coding agent uses to call outside tools). The code to run it yourself is at the end.

The short answer to the title: an agent that can click through your app and read each change to its state does not have to guess the order. One that can only see the screen has to.

## What does a coding agent already see in a running app?

Agents that drive an app already see a good deal, so "blind" needs a qualifier. Playwright MCP gives an agent the page as an accessibility snapshot, plus console messages and network requests. Chrome DevTools MCP lists console messages and network requests, takes snapshots and screenshots, and runs scripts in the page. React's experimental DevTools for agents adds the component tree, props, hooks and render timing. VS Code's debugger lets an agent read variables while execution is paused at a breakpoint.

Those tools show the screen, the console, the network and the components, at one moment or on one pause. In the documentation we read, none of them is described as returning each write to a store in order, with the value before and after. An agent can still try: set a logpoint, or run a script that reads the store. But it has to know which store and which moment to look at first. That is the gap here. The agent is not blind to the app. It is blind to the order the app's state changed in.

<BlogVisual id="blind.tools" />

## Which bug can reading the code not settle?

A user opens the page and clicks "Add a fuel cell". The badge flickers to 1 and ends at 0. Here is what the screen showed, as a log:

<<< @/.vitepress/theme/blog/articles/your-ai-coding-agent-is-programming-blind/captured/screen-replace.txt

A screenshot taken at the end shows the last line, <Fact name="blind.finalBadge" />. The store has three writers that touch the cart's items:

<<< @/../recipes/blog/your-ai-coding-agent-is-programming-blind/cart-app.mjs#writers

Each is reasonable alone. Each fits the symptom:

1. **`add` refuses the item.** Its duplicate check could be wrong. A click that never reached the store would look the same on screen.
2. **`checkStock` removes it.** It drops anything not on the in-stock list.
3. **`loadSavedCart` overwrites it.** The page asked the server for the saved cart when it opened, and the answer replaces `items`.

<BlogVisual id="blind.suspects" />

A careful reader may guess the third. A guess is still a guess: the file says what each writer does, not which one ran, or when. That depends on how long the server took to answer, and no file contains that.

## What does one state event settle?

An agent connected to the Rocket State server asks what the app reports, then lists the cart's events. A script of ours made these calls over MCP, the way a client makes them: they are the calls the server tells an agent to make, and what follows is what the server returned.

<<< @/.vitepress/theme/blog/articles/your-ai-coding-agent-is-programming-blind/captured/list-events-replace.json

<BlogVisual id="blind.console" />

Each suspect is settled by reading:

- **Not `add`.** Its event put `fuel-cell` at `Cart.items[0]`. The click reached the store and the item went in.
- **Not `checkStock`.** Its event has no `changes`. A named write that changed nothing is still an event, and it shows the item survived the check.
- **`loadSavedCart`.** Its event, <Fact name="blind.loadedAfterClick" /> milliseconds after the click, has `Cart.items[0]` with a `before` and no `after`: the item was removed. The server's answer arrived last, after the click and the stock check, and replaced the cart.

<BlogVisual id="blind.timeline" />

The fix is to merge the saved cart with what is already there. After it, the same calls return a third event that changes only `Cart.loaded`, and the screen log ends on <Fact name="blind.fixedBadge" />:

<<< @/../recipes/blog/your-ai-coding-agent-is-programming-blind/cart-app-fixed.mjs#fix

<BlogVisual id="blind.versions" />

An event is evidence of what the store did and in what order. Whether merging is right for your product stays your decision, and the event gives you the facts to make it.

## Where does a state event fit best?

State events fit best when the cause is an order of events, not one line. When the cause is in one place, the tools you have already read it: a thrown error comes with a stack and a console line the agent reads, and a wrong value in a pure function is found by reading it or by a test. A test that waits for the saved cart and then asserts catches this bug too, once someone suspects the race, and the state event is what tells you which race to test.

What the demo covers:

- **The demo keeps to the store.** The "screen" is a function that prints the badge when the store changes. A real component adds a rendering question, and the server answers that too: if the state is right and the screen is not, the fault is in rendering.
- **It reads what you connect.** A store given a label and an adapter reports. This one is Zustand. Redux, MobX, Jotai and others have adapters of their own, and each reports what its library names. A Zustand write with no name reports its changes but no action.
- **It is for development.** Reporting goes to your own machine and keeps values under keys such as `password` and `token` in the app. With the session behind a build-time check, nothing reports in a production build.
- **It works with the other tools.** The browser, network and debugger tools above and your tests keep their jobs; this adds the order in which state changed.

## How do you run it yourself?

Install the two packages (we ran zustand <Fact name="blind.zustand" /> and rocket-state <Fact name="blind.release" /> on Node <Fact name="blind.node" />), and connect your agent to the server:

```bash
npm install zustand rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

Save this as `cart-app.mjs`. It is the exact file we ran; the page's timeline is a timer so the order is the same every run:

<<< @/../recipes/blog/your-ai-coding-agent-is-programming-blind/cart-app.mjs#file

Run `node cart-app.mjs`, then ask your agent: "What happened to the fuel cell that was added?" It should call `status`, then `list_events`, and read the three events above. Change the `cart/loaded` line to the merge to check the fix.

To see an agent read a store on the live site, watch the replay on [Give your agent your state](/agent/). It is replayed from real server results, and it is the project's own demo. For why an agent can fail on the same bug repeatedly, read [why your AI coding agent keeps failing to fix the same bug](/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug). For the full argument, read [the missing feedback loop in AI-assisted software engineering](/blog/missing-feedback-loop-in-ai-assisted-engineering). For what browser tools see and miss, read [what happens behind the UI that browser MCP misses](/blog/beyond-browser-mcp). To connect your own state library, start from [Run the server, connect your agent](/agent/connect).
