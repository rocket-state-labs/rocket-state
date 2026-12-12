---
title: "AI Coding's Limit Isn't Only Intelligence: It's Visibility"
description: A coding agent can reason well and still be unable to choose between two causes. One empty product list, two fixes that fit it, and the event that decides.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - coding agents
  - runtime visibility
  - MCP
  - app state
  - Redux Toolkit
  - debugging
  - AI limitations
takeaways:
  - Reasoning is what an agent concludes from the facts it has, and visibility is which facts it has; a better model changes the first, and the second depends on what the agent is given to read.
  - 'When two causes fit one symptom and the code is correct for one of them, reasoning from the code alone cannot choose between them: the choice is made by what the running app did.'
  - In one product list, an empty answer from the server and a renamed field left the same screen, and one state event told them apart by the contents of its payload.
  - 'Evidence does not do the thinking: an event can show that a total went from 40 to 31 and still not say whether 31 is right, which takes the rule and the reasoning to apply it.'
faq:
  - question: Is this saying model intelligence does not matter?
    answer: No. In the examples above, a model still has to read the payload, notice the field name and apply the rule for the discount. The argument is that intelligence and visibility are separate limits, and that adding one does not remove the other.
  - question: Does this article report how often an agent fixes the bug?
    answer: It reports what the evidence is, not a success rate. The tool calls came from a script, not from a model, so the article makes no claim about any model.
  - question: Does this only work with Redux?
    answer: No. The server has adapters for Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks, and Rocket State's own engine reports as well. What each reports differs, so read the page for your library.
order: 36
---

Two different limits can stop a coding agent. One is how well it reasons. The other is what it is able to see. From outside they look the same, because both end in a wrong fix or the same fix tried again. A better model changes the first, and the second depends on what the agent has been given to read.

This article argues that missing evidence limits even a strong model, shows one bug where two causes fit the same symptom and a single event separates them, and says where better reasoning is the thing you need. We build Rocket State, an open-source MCP server (MCP is the protocol a coding agent uses to call outside tools) that lets an agent read the changes to an app's state, which is the information the app remembers while it runs. We ran no model: our script made the tool calls below.

## Is the limit intelligence or visibility?

Reasoning is what an agent concludes from the facts in front of it, and visibility is which facts are in front of it. They fail differently. A reasoning failure is a wrong conclusion from sufficient facts. A visibility failure is two conclusions that both fit the facts, with nothing left to choose between them.

Anthropic's guide to building agents says it is crucial for agents to gain "ground truth" from their environment at each step ([Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)). For one bug, we ask two questions: could the agent reason better, and could any reader decide this from what it has been given?

<BlogVisual id="vis.limits" />

## What does a bug with two plausible causes look like?

Take an Orbit Supply product list built on Redux Toolkit, a library that holds an app's state in one store. The page opens, asks the server for the products and shows what comes back. The screen reads:

<<< @/.vitepress/theme/blog/articles/ai-coding-visibility-problem/captured/screen-renamed.txt

Two causes fit that. The server may have answered with an empty list, and the app is right to say "No products found". Or the server answered with products, and the app threw them away. A reducer, the function that decides how the state changes for each action (a named message saying what happened), stores the answer. It is the same in both cases:

<<< @/../recipes/blog/ai-coding-visibility-problem/shop-app.mjs#reducer{js}

<BlogVisual id="vis.worlds" />

Reading it settles little. Under the first cause, this code is correct. Under the second, it is wrong only if the server spells the field differently, and the server's reply is not in the repository. A capable model can see that the filter depends on a field name it cannot check. That is good reasoning, and it ends in a question the file cannot answer. The remedy is to look at the reply, not to reason harder. The screen log is the same either way, so the screen cannot answer it.

## What evidence tells the two causes apart?

The answer is in what the server sent, and the store's events record it. Our MCP server shows each action Redux ran, in order, with what it changed. A reporter, a small piece we ship that you add to the store, sends those events to it. We called `status` and `list_events` from our script, against the same app file twice, changing only what the stand-in server answered. (The server's own loop is `status`, act, then `wait_for_event`; `list_events` returns the same events without waiting, which suits a script that has already finished its action.) Here is the `fulfilled` event of each run (the request's `meta` is left out for length; nothing else is changed).

When the server answered with an empty list:

<<< @/.vitepress/theme/blog/articles/ai-coding-visibility-problem/captured/fulfilled-empty.json

When the server answered with three products:

<<< @/.vitepress/theme/blog/articles/ai-coding-visibility-problem/captured/fulfilled-renamed.json

<BlogVisual id="vis.console" />

The `changes` are identical: only `loading` moved, and `Shop.products.list` never changed. The `payload` is what differs. The first shows an empty answer, so the app was right. The second shows products with an `in_stock` field, while the reducer reads `inStock`, so it filtered out every product. Change that one name and the same run ends with a `fulfilled` event that adds <code><Fact name="vis.fixedFirst" /></code> and <code><Fact name="vis.fixedSecond" /></code>, and the screen reads <code><Fact name="vis.fixedScreen" /></code>.

<BlogVisual id="vis.payloads" />

A Redux event carries the action and its payload, so the reply is visible here. Other libraries name an action where they have one, so what an event carries differs; the [events page](/agent/events) lists it.

## Where is reasoning the real bottleneck?

Even in the example above, the last step was reasoning: noticing `in_stock` beside `inStock` and connecting a payload to a line in a reducer. A model that reads the event and misses that has a reasoning problem, and more visibility would not help it.

Here is a case where the evidence is complete and still decides nothing. We wrote a rule for it, for this article. A promotion applies to a cart of <Fact name="vis.promoBefore" />, and our server returned:

<<< @/.vitepress/theme/blog/articles/ai-coding-visibility-problem/captured/promo.json

The write is reported exactly, but whether <Fact name="vis.promoAfter" /> is right depends on the rule we wrote. If it says to take 5 off first and then 10 percent, the answer is <Fact name="vis.promoByRule" />, and the reducer, which takes 10 percent first, is wrong. The event does not hold that rule. Someone has to state it and reason from it.

<BlogVisual id="vis.promo" />

A pure function that returns the wrong value for a given input is the same: a reader or a test finds it, and a state event helps little.

## Where does this fit best?

This fits best when the bug lives in what happened at runtime and the question is whether the agent can read that. A thrown error arrives with a stack and a console line, a run of your tests shows a failing assertion, and a tool that reads network traffic may show the server's answer directly, which is the same kind of evidence from a different place.

What the example is, and what it reads:

- **The demo is small and repeatable.** The server is two canned answers, so the same app file runs twice and only the answer changes; the screen is a function that prints.
- **It reads what you connect.** A store reports when it has a label and its adapter. A Redux event carries the action and its payload, and no `origin`, the name of what made a change; other libraries and Rocket State's own engine report different things.
- **It is for development.** You put it behind a build-time check, and a production build carries nothing of it.

## How can you check it yourself?

Install the packages and connect Claude Code (other clients are in the [connect guide](/agent/connect)):

```bash
npm install @reduxjs/toolkit rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

The essential lines of the app we ran (Node <Fact name="vis.node" />, @reduxjs/toolkit <Fact name="vis.toolkit" />, rocket-state <Fact name="vis.release" />) are the session switch, the request and the store with its reporter:

<<< @/../recipes/blog/ai-coding-visibility-problem/shop-app.mjs#session{js}

<<< @/../recipes/blog/ai-coding-visibility-problem/shop-app.mjs#store{js}

The full example is in the repository:

<RecipeSource path="blog/ai-coding-visibility-problem" />

Run it once per server answer, then ask your agent: "The list says no products found. Why?" The events it can read through `list_events` are the ones above. To fix the second cause, change `product.inStock` to `product.in_stock`.

The next step is the guide to the server and its tools: [Give your agent your state](/agent/). For the loop of acting and observing, read [the missing feedback loop in AI-assisted software engineering](/blog/missing-feedback-loop-in-ai-assisted-engineering). For what runtime context is, read [what runtime context in AI coding is](/blog/runtime-context-in-ai-coding). For a second bug where reading the code leaves three suspects, read [your AI coding agent is programming blind](/blog/your-ai-coding-agent-is-programming-blind).
