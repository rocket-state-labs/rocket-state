---
title: 'The End of Blind Debugging: AI Agents and Running Apps'
description: 'AI agents read code, screens and logs. One bug shows what they miss: the order an app''s state changed in. What works today, and a clearly marked direction.'
date: 2026-12-12
author: rocket-state-team
topic: ai-coding
keywords:
  - coding agents
  - runtime evidence
  - MCP
  - debugging
  - app state
  - Zustand
  - privacy
takeaways:
  - 'Debugging with a coding agent gets stronger when the agent reads several kinds of evidence together: the source, the screen, the app''s state changes and a test.'
  - In the captured bug the screen showed one order confirmation while the store held two orders, so a look at the screen would pass and the data was wrong.
  - A list of state events shows how many writes one click made and in what order, which a view of the page or of the store at one moment does not.
  - Everything shown runs in development on your own machine; a production version is a direction, and the article lists the conditions it would have to meet.
faq:
  - question: Does it work with the state library an app already uses?
    answer: 'Yes, for Zustand, Redux and Redux Toolkit, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React''s own hooks: each has an adapter. What each adapter reports differs, so read the page for your library.'
  - question: How is this different from a breakpoint in a debugger?
    answer: A breakpoint pauses the program and shows its variables at that moment. A list of state events shows each write across moments without pausing. They answer different questions and work together.
order: 41
---

A coding agent can read every file of your app and still not know what the app did when someone clicked. "Blind" is a metaphor, not a claim: a screen, a console and a network log show a lot. What they do not show is the app's state (the information it remembers between clicks, such as the orders it holds) as it changed, write by write.

The argument: the next step in debugging with an agent is not a better guess but more kinds of evidence, read together. We show it on one bug where the screen is right, the data is wrong and the code looks fine. Then we mark what runs today, on your machine in development, and what is a direction: a deployed app.

We build Rocket State, whose open-source MCP server produced the events below (MCP is the protocol a coding agent uses to call outside tools).

## What does a coding agent see when it debugs a running app?

An agent works from four kinds of evidence, and each answers a different question.

| Evidence | It answers | It cannot tell the agent |
| :-- | :-- | :-- |
| Source and docs | What the code is meant to do | What ran, and in what order |
| Screen, console, network (a browser tool) | What a user saw and requested | What the app remembered |
| State changes (a state tool) | Which store changed, by which action, in order | Why the code is written that way |
| A test | Whether a behaviour holds | What is wrong before the test exists |

<BlogVisual id="eob.evidence" />

A store is the object that holds an app's state. For what browser tools read and miss, see [what happens behind the UI that browser MCP misses](/blog/beyond-browser-mcp).

Reading runtime evidence helps agents in research, too. The authors of [Debug2Fix](https://arxiv.org/abs/2602.18571), a Microsoft paper, add Java and Python debuggers to coding agents and report an improvement of more than 20 percent for certain models on two benchmarks. That is their result, for debuggers on Java and Python bugs, not evidence about state events.

## What does one bug look like across all four?

Suppose a report says a customer was charged twice after one click on "Place order". This bug was written for this article, in a small store built with Zustand (a library that holds state) and called `Orders`. The page is one form. These are the lines that matter:

<<< @/../recipes/blog/end-of-blind-debugging/app-before/Checkout.tsx#page{tsx}

The full example is in the repository:

<RecipeSource path="blog/end-of-blind-debugging" />

**The screen.** We clicked the button once with a script over jsdom, a simulated web page in Node. It stands in for a browser tool; it is not a browser. The page went from "<Fact name="eob.screenBefore" />" to "<Fact name="eob.screenAfter" />", with one confirmation element. Looking at the screen, nothing is wrong.

**The state.** Our script, not a model, made every tool call here. It called `status` and kept the cursor (a marker for "now"), clicked, then called `wait_for_event` with that cursor and `detail: "changes"`. The server returned, trimmed:

<<< @/.vitepress/theme/blog/articles/end-of-blind-debugging/captured/events-before.json

<BlogVisual id="eob.console" />

The page was right and the store held two orders. One click made two writes, <Fact name="eob.writeGap" /> ms apart.

<BlogVisual id="eob.twoWrites" />

**The source, with a lead.** Two writes from one click suggest two callers. Searching the file for the function returned three lines: the definition, the form's `onSubmit` and the button's `onClick`.

<<< @/.vitepress/theme/blog/articles/end-of-blind-debugging/captured/grep-checkout.txt

Both place the order, and a click on a submit button runs both. The events said where to look.

**The test and the fix.** The test asserts that one click leaves one order:

<<< @/../recipes/blog/end-of-blind-debugging/app-before/checkout.spec.tsx#assert{tsx}

It failed first (<code><Fact name="eob.ordersBefore" /> !== 1</code>). Removing the `onClick` made it pass, and the same calls then returned one event.

<BlogVisual id="eob.fix" />

Each layer did a job the others could not: the screen showed what the user saw, the state how many writes, the source why, the test that it stays fixed. An event is evidence, not proof: the source, not the timestamp, confirmed that one click made both.

## What does the evidence cover?

Four things describe it:

- **It reads what you connect.** Only a store with a label and an adapter (the piece of code that reports a library's state) reports, and libraries differ: a Zustand write with no name reports its changes but no action.
- **Acting is a browser tool's job.** The server's tools read what the app reported, and two of them turn its own listening off and on; none writes to your app, so an agent acts through a browser or simulator tool.
- **The demo shows the evidence, not a model.** A script made the calls, so it shows what each kind of evidence returns.
- **Pin the version.** The package is a 0.1 alpha release, and the documentation says a new version may change the API until the first full release.

## What would a deployed app have to promise?

A customer's browser does not run a local server, so a deployed app is a different problem from the one above. **This section is where we are taking it.** Nothing in it is shipped yet.

If this is ever extended beyond development, we would hold it to these conditions:

- **Opt-in**, per app and session, never on by default. Today reporting starts only after you turn a session on.
- **Redaction where the data starts.** Today the app writes the value under a key such as `password` or `token` as `Redacted` before sending. That works by key name: a secret under another name is sent.
- **A list of what may be reported.** Today a session can send only, or everything but, the labels you name; what is left out sends no value, no change and no event, and the list you give is the only trace of it.
- **Read-only.** No tool may change the app.
- **The model is a reader.** In MCP the client passes a tool's result to the language model, so what the server returns can reach a model provider.

<BlogVisual id="eob.gates" />

Today the server listens on <Fact name="eob.host" /> and a production build behind a build-time check carries none of the session. A production version is not shipped; the conditions above are what it would have to meet.

## Where do state events fit best?

State events fit best when the bug is in the number or order of writes. A thrown error comes with a stack the agent already reads, a bug at one moment is what a breakpoint is for, and a broken layout needs a screenshot; a test that counts orders after one click catches this bug once it is suspected, and the events say where to start before it is.

## How do you try it?

Install the package and add the server to your agent. In Claude Code:

```bash
npm install rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

In the app, behind a development check, turn a session on (the demo's store is labelled with `zustandReporter({ identify: 'Orders' })`):

<<< @/../recipes/blog/end-of-blind-debugging/app-before/orders.ts#session{ts}

Start at [Give your agent your state](/agent/). Then read [what happens when your agent can see your application state](/blog/when-your-ai-agent-can-see-application-state), [the missing feedback loop in AI-assisted software engineering](/blog/missing-feedback-loop-in-ai-assisted-engineering) and [building applications that AI can understand](/blog/applications-ai-can-understand).
