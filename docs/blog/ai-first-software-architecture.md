---
title: Why AI-First Software Architecture Will Look Different
description: 'An opinion on how software changes when coding agents work in it: one meaning per field, named writes, a privacy line per domain, with a real before and after.'
date: 2026-12-11
author: rocket-state-team
topic: engineering
keywords:
  - software architecture
  - coding agents
  - state management
  - observability
  - MCP
  - privacy
  - opinion
takeaways:
  - The architecture an agent needs is mostly what good teams already build. One meaning per field, writes with names, and state in small domains.
  - In a real run, a shared store returned three correct events and none named the feature that wrote the field that broke the page; naming the writes located it, and splitting the domains removed it.
  - A privacy boundary for agents is a design decision per domain, because the documented guard matches key names and a secret under another name is sent.
  - Whether coding agents do better in software shaped like this is unmeasured. We did not run a model on it, and stronger models may need less of it.
faq:
  - question: Does this need Rocket State's own engine?
    answer: No. The adapters report a store from Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's hooks, and the app keeps its library. The engine's pods add origin and what woke a reaction, which an adapter does not report.
  - question: Can the agent change my state through the server?
    answer: Per the docs, every tool that looks at state only reads. The agent changes state the way a user does, through the app.
  - question: Does a production build send state?
    answer: Not when the session is behind a build-time development check. Per the docs, a production build then carries none of the session or its sender, except React's hooks adapter, which stays because the hooks are your own components' state.
order: 39
---

A coding agent can read every line of your app and still not know what the app did. It costs most in one common design: a shared store, the single place an app keeps what it remembers (its state), that many features write into. The agent sees the writers in the code and the result on the screen, and nothing about who wrote what in between.

This essay is opinion. It argues that software built for coding agents will keep its state in small named domains, give every field one meaning, name every write, and draw an explicit line around what an agent may read. The short answer to the title: it will look like what good teams already build, with one change. The reader is now a program that cannot ask a colleague.

We build Rocket State, an open-source MCP server (MCP, the Model Context Protocol, is how an agent calls outside tools) that returns each change to an app's state, so read this as an argument from the team that makes one such tool. What we ran is marked Fact, what we expect Prediction. A script of ours, not a model, made every tool call below.

## What does "AI-first architecture" mean here?

Several of the pages we found use the phrase for software that contains AI. O'Reilly Radar's July 2025 piece, for one, is about systems built around AI, with APIs that describe themselves to agents. This essay is about the other direction: the code base an agent edits and debugs. It has less evidence behind it, so it is an opinion.

## What can an agent read in a shared store?

A shared store hides who wrote a value. Fact, from a constructed example: a checkout, Orbit Supply, keeps its state in one Zustand store (Zustand is a state library), `Shop`. The product page reads `selected` as a product id. Two features write it, the catalog with an id and the cart's line inspector with a line number:

<<< @/../recipes/blog/ai-first-software-architecture/shop-before.mjs#writers{js}

The shopper opens the fuel cell, adds it, and inspects line 0 of the cart. The product page reads "<Fact name="architecture.firstTitle" />", "<Fact name="architecture.secondTitle" />", then "<Fact name="architecture.brokenTitle" />". Our script called `status` and `wait_for_event`, and the server returned:

<<< @/.vitepress/theme/blog/articles/ai-first-software-architecture/captured/events-before-anon.json{json}

<BlogVisual id="architecture.consoleAnonymous" />

The values are right and in order, and `selected` went from an id to a number. None of the three events names the feature that wrote it. An agent could infer `inspectLine` from the number, which is inference from a value's type.

The cheapest change is a name. Giving each `set` one (its third argument) adds <code><Fact name="architecture.namedAction" /></code> to the third event, so the cause is found by reading. The page is still wrong.

<BlogVisual id="architecture.consoleNamed" />

## What changes when each field has one meaning?

Small domains give every field one meaning. Fact, same example: two stores, `Catalog` and `Cart`, where the catalog owns `selectedProductId` and the cart owns `inspectedLine`, each write named:

<<< @/../recipes/blog/ai-first-software-architecture/shop-after.mjs#stores{js}

The same three actions now leave the page on "<Fact name="architecture.afterTitle" />", and the session lists one event per domain:

<<< @/.vitepress/theme/blog/articles/ai-first-software-architecture/captured/events-after.json{json}

<BlogVisual id="architecture.shapes" />

<BlogVisual id="architecture.timeline" />

The bug went away because the inspector can no longer write the field the page reads, not because it became visible. Prediction: this pays off more with an agent than a person, because a smaller domain gives a smaller event, and a label can be included or left out.

Rocket State's own engine reports more than an adapter does (an adapter is the code that reports another library's store). Its state lives in pods, values the engine tracks. A computed pod is a value worked out from other pods, a satellite is a function that re-runs when what it read changes, and an origin is a name passed with a write. In our run the select event names its origin, and the reactions name what woke them (`triggeredBy`):

<<< @/.vitepress/theme/blog/articles/ai-first-software-architecture/captured/events-pods.json{json}

The last event, from `LineRow`, woke nothing: the product page was never touched. Origin and trigger are the engine's; adapters report what their library names.

## Where is the privacy boundary?

The boundary is a design decision per domain. Per the docs, only state with a label is reported, a value under a key whose name is on a list (such as `accessToken`) is kept in the app, and the match is by key name, so a secret under another name is sent. [Beyond State Management: Building Applications That AI Can Understand](/blog/applications-ai-can-understand) runs that case. The architectural answer is to draw the line by domain: a session started with `except: ['Payment']` leaves that whole store out, its name included.

<BlogVisual id="architecture.privacy" />

The server listens on <Fact name="architecture.host" />, keeps events in memory, and a production build behind a build-time check carries none of it. Local is not private, though. In MCP the client passes a tool's result to the model, so what a tool returns can reach your model provider, depending on your client. Prediction: teams will keep a short list of domains an agent may read, as they keep one of environment variables.

## What is the strongest case against?

**Models will absorb this.** A stronger agent can add a log line, rerun the app and read what it printed. An architecture shaped around today's weakness may expire. An August 2026 arXiv paper points the same way: over 90 trials of five formats for architecture specifications, across six models, format barely mattered for the strongest models and a lot for weaker ones. It tested specifications, not runtime state, so it is an analogy. Our reply is partial: the order in which writes ran is in no file, so some of the gap is information, not reasoning. But an agent can recover it by running the app, so what you save is a loop, not a capability, and we have not measured it.

**This is just good engineering.** Largely, yes. One meaning per field and named writes predate agents. The new part is a reader who pays per token and cannot ask a colleague.

**Tests already close the loop.** A test that selects a product, inspects a line and checks the page title would have failed, once someone suspects the bug. Events help find which test to write; tests keep it fixed.

**More reporting is more to leak and more to read.** A name-based guard misses secrets under unusual names, and results are cut to a size budget, so a very large state is read in parts.

**It is unmeasured.** We have not run a model on this bug. Saying anything about outcomes needs a study with seeded bugs, several models and failures reported.

## When do you not need this?

You do not need it in a small app where one person holds the whole state in their head, or where the cause is a thrown error with a stack. You do not need Rocket State to adopt the ideas: they are habits in any library, and the adapters keep the library you have.

## How do you try it?

We ran zustand <Fact name="architecture.zustand" /> and rocket-state <Fact name="architecture.release" /> on Node <Fact name="architecture.node" />. The full example is in the repository:

<RecipeSource path="blog/ai-first-software-architecture" />

To connect your own agent:

```bash
npm install zustand rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

To connect the library you already have, start at [the libraries directory](/libraries/); for the loop, [Give your agent your state](/agent/). For origins on pods, read [Name where a change came from](/learn/practice/origin). For the practical version read [How to Build AI-Friendly Applications From Day One](/blog/build-ai-friendly-applications-from-day-one), and for the React case [The Best React Architecture for Vibe Coding](/blog/react-architecture-for-vibe-coding).
