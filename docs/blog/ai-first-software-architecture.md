---
title: Why AI-First Software Architecture Will Look Different
description: 'An opinion on how software changes when coding agents work in it: one meaning per field, named writes, a privacy line per domain, with a real before and after.'
date: 2026-12-12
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
  - This essay argues from one real run read by a script; a study with seeded bugs and several models would turn the argument into a measurement.
faq:
  - question: Does this need Rocket State's own engine?
    answer: No. The adapters report a store from Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's hooks, and the app keeps its library. The engine's pods add an origin for every write you name and what woke each reaction. An adapter reports an origin only where its library or React can say one, and never what woke a reaction.
  - question: Can the agent change my state through the server?
    answer: No. Every tool but two reads what the app reported, and start_server and stop_server only start and stop the server's own listening. No tool writes to your app, and the agent changes state the way a user does, through the app.
  - question: Does a production build send state?
    answer: Not when the session is behind a build-time development check. Per the docs, a production build then carries none of the session or its sender. React's hooks adapter keeps its hooks in the build, because they are your own components' state, and sends nothing.
order: 39
---

A coding agent can read every line of your app and still not know what the app did. It costs most in one common design: a shared store, the single place an app keeps what it remembers (its state), that many features write into. The agent sees the writers in the code and the result on the screen, and nothing about who wrote what in between.

This essay is opinion. It argues that software built for coding agents will keep its state in small named domains, give every field one meaning, name every write, and draw an explicit line around what an agent may read. The short answer to the title: it will look like what good teams already build, with one change. The reader is now a program that cannot ask a colleague.

We build Rocket State, an open-source MCP server (MCP, the Model Context Protocol, is how an agent calls outside tools) that returns each change to an app's state, and this essay argues from that tool. What we ran is marked Fact, what we expect Prediction. A script of ours made every tool call below, over MCP, the way a client makes them.

## What does "AI-first architecture" mean here?

Several of the pages we found use the phrase for software that contains AI. O'Reilly Radar's 2025 piece, [From REST to reasoning](https://www.oreilly.com/radar/from-rest-to-reasoning-a-journey-through-ai-first-architecture), for one, is about systems built around AI, with APIs that describe themselves to agents. This essay is about the other direction: the code base an agent edits and debugs. It argues from one run, so it is an opinion.

## What can an agent read in a shared store?

A shared store hides who wrote a value. Fact, from an example written for this article: a checkout, Orbit Supply, keeps its state in one Zustand store (Zustand is a state library), `Shop`. The product page reads `selected` as a product id. Two features write it, the catalog with an id and the cart's line inspector with a line number:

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

The same three actions now leave the page on "<Fact name="architecture.afterTitle" />", and each event names its domain:

<<< @/.vitepress/theme/blog/articles/ai-first-software-architecture/captured/events-after.json{json}

<BlogVisual id="architecture.shapes" />

<BlogVisual id="architecture.timeline" />

The bug went away because the inspector can no longer write the field the page reads, not because it became visible. Prediction: this pays off more with an agent than a person, because a smaller domain gives a smaller event, and a label can be included or left out.

Rocket State's own engine reports an origin for every write you name and what woke each reaction (an adapter is the code that reports another library's store). Its state lives in pods, values the engine tracks. A computed pod is a value worked out from other pods, a satellite is a function that re-runs when what it read changes, and an origin is a name passed with a write. In our run the select event names its origin, and the reactions name what woke them (`triggeredBy`):

<<< @/.vitepress/theme/blog/articles/ai-first-software-architecture/captured/events-pods.json{json}

The last event, from `LineRow`, woke nothing: the product page was never touched. Origin on every named write, and trigger chains, are the engine's; adapters report what their library names, and an origin where it can say one.

## Where is the privacy boundary?

The boundary is a design decision per domain. Per the docs, only state with a label is reported, a value under a key whose name is on a list (such as `accessToken`) is kept in the app, and the match is by key name, so a secret under another name is sent. [Beyond State Management: Building Applications That AI Can Understand](/blog/applications-ai-can-understand) runs that case. The architectural answer is to draw the line by domain: a session started with `except: ['Payment']` leaves that whole store out: its values never leave the page, and the name you list shows in `status` as not reporting.

<BlogVisual id="architecture.privacy" />

The server listens on <Fact name="architecture.host" /> and keeps events in memory, and with the session behind a build-time check a production build reports nothing. A tool's result goes to the model through your client, so choose the domains an agent may read with that in mind. Prediction: teams will keep a short list of domains an agent may read, as they keep one of environment variables.

## What are the objections, and what answers them?

**Stronger models need less help.** A stronger agent can add a log line, rerun the app and read what it printed. What named writes and small domains save it is the loop: the order in which writes ran is in no file, so some of the gap is information, not reasoning. A 2026 arXiv paper, [Architecture as Capability Equalizer for Coding Agents](https://arxiv.org/abs/2608.21747), points the same way: over 90 trials of five formats for architecture specifications, across six models, format barely mattered for the strongest models and a lot for weaker ones. It tested specifications, not runtime state, so it is an analogy.

**It is good engineering made explicit.** One meaning per field and named writes predate agents. The new part is a reader who pays per token and cannot ask a colleague.

**Tests already close the loop.** A test that selects a product, inspects a line and checks the page title would have failed, once someone suspects the bug. Events help find which test to write; tests keep it fixed.

**Reporting is a boundary to draw.** The default guard matches key names, so keep a store with secrets under other names out with `except`; results are cut to a size budget, so a very large state is read in parts.

## Where does it pay off first?

It pays off first in an app where several features write one store and no one person holds the whole state in their head; where the cause is a thrown error with a stack, the stack already answers. The ideas are habits in any library, and the adapters keep the library you have.

## How do you try it?

We ran zustand <Fact name="architecture.zustand" /> and rocket-state <Fact name="architecture.release" /> on Node <Fact name="architecture.node" />. The full example is in the repository:

<RecipeSource path="blog/ai-first-software-architecture" />

To connect your own agent:

```bash
npm install zustand rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

To connect the library you already have, start at [the libraries directory](/libraries/); for the loop, [Give your agent your state](/agent/). For origins on pods, read [Name where a change came from](/learn/practice/origin). For the practical version read [How to Build AI-Friendly Applications From Day One](/blog/build-ai-friendly-applications-from-day-one), and for the React case [The Best React Architecture for Vibe Coding](/blog/react-architecture-for-vibe-coding).
