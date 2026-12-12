---
title: 'AI-Native State Observability: Apps an Agent Can Read'
description: Logs, traces, snapshots and tests tell an agent a lot, but not what your state did. A four-library checkout shows the labels, redaction and limits to design in.
date: 2026-12-12
author: rocket-state-team
topic: engineering
keywords:
  - architecture
  - AI-native state observability
  - coding agents
  - MCP
  - state management
  - redaction
  - observability
takeaways:
  - Logs, traces, snapshots, tests and telemetry answer different questions; the Playwright MCP, Chrome DevTools MCP and Sentry MCP pages we read do not describe returning each store change in order.
  - AI-native state observability, our proposed name, means labelled, ordered, read-only evidence about what an app's state did, written for an agent's tool call.
  - In a checkout built on four state libraries, one ordered event list showed that the first press of Pay changed nothing and that the shipping quote was still in flight.
  - 'Redaction works by the name of a key: in our run the default list hid the access token, the card number and the CVC, and sent a bank account until we added its name to it.'
  - 'An event is evidence, not proof, and a team designs for where it stops: unnamed writes, redacted changes, missing labels and a development-only scope.'
faq:
  - question: Which libraries can an agent read through this?
    answer: Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState and XState Store, TanStack Query and React's own hooks have adapters, and any store with a subscribe and a getSnapshot can be reported with reportStore(). Rocket State's own pods report too. What each reports differs, so read the page for your library.
  - question: Does it work outside a browser?
    answer: 'Yes. The session needs no browser: a Node process reports the same way, and so does a React Native app, with the server''s address set for a phone or an emulator.'
  - question: Does the agent need to be told how to use it?
    answer: 'No. The server sends its own instructions to every client that connects, and each tool describes itself. The project also ships two skills, installed with npx rocket-state skills: rocket-state-mcp teaches the loop and how to set the server up, and rocket-state teaches the engine''s rules and API for an app that uses pods.'
order: 12
---

A coding agent can read your code, run your tests and look at your page. It cannot tell what your app's state did when a user clicked, unless the app says so in a form the agent can read. State is the information an app remembers, such as the cart or the step of the checkout, and a store is the place the app keeps it.

This article proposes a name for closing that gap: AI-native state observability. By it we mean labelled, ordered, read-only evidence about what an app's state did, written for an agent's tool call and not for a person at a panel. We propose the name for this practice.

For an architect the answer is a short list. Give every store a name where it is created. Name each change made to it. Say out loud, with one call, the moments that change no state. Keep secrets out by the name of their key, and keep all of it out of production builds. We build Rocket State, an open-source server for MCP (the protocol coding agents use to call outside tools) and a state engine. A checkout built on four state libraries shows each rule with real output.

## What is AI-native state observability?

AI-native state observability is the practice of making an application's state readable by a coding agent as structured evidence. Devtools let a person inspect state at a panel, and broader observability explains how a system behaves. This is the narrower layer between: what each store held, what changed it and in what order, in a form a tool call returns.

What Rocket State's server returns has five properties, which we use as the definition:

1. **Labelled.** Each store reports under a name the app gave it, its label, and an event's type is the library and the label, such as `redux/Cart`.
2. **Ordered.** Every event has an id, and the agent asks for everything after a cursor that marks "now".
3. **Causal where the library says so.** An event carries the action that caused it (the name a library gives a change), and an origin where something names one (the name of what made the change, such as a component or an actor). What an event carries depends on what its library names.
4. **Bounded and private.** The tools that return state or events fit their result to a size budget, and values under keys that name secrets never leave the app.
5. **Read-only and for development.** No tool writes to the app, and a production build carries none of the session, the connection through which an app's reports reach the server.

These properties do not depend on one state library: the same five hold for a Redux store and a Zustand store in the checkout below.

## How is state evidence different from logs, traces, browser snapshots, tests and production telemetry?

Each kind of evidence answers a different question, and an agent debugging a front end usually needs more than one. Here is how we separate them. The first column is the evidence, the others are what it answers and what it cannot answer by itself:

| Evidence | Answers | Cannot answer by itself |
| :-- | :-- | :-- |
| **State events** | What each labelled store held and what each change did, in order, with the action where the library names one | What the user saw, what was never labelled, anything outside the state |
| **Logs** | What the code chose to say: [OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/logs/) defines a log as a timestamped text record | What the code did not say |
| **Traces** | The path of a request through an application, built from spans, which carry attributes ([OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/traces/)) | What a client-side store held, unless someone adds it to a span |
| **Browser snapshots** | The page as it is now: [Playwright MCP](https://github.com/microsoft/playwright-mcp) returns an accessibility-tree snapshot, [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) takes snapshots and screenshots | How the state got there, as an ordered list of changes |
| **Tests** | Whether a stated expectation holds | An expectation nobody wrote down |
| **Production telemetry** | How the deployed system behaves for real users: traces, metrics and logs, and error and performance search through servers such as [Sentry's MCP server](https://mcp.sentry.dev/) | What the app's state held in one session, unless it is sent |

<BlogVisual id="aiapp.evidence" />

The definitions of logs and traces are OpenTelemetry's; the definition of a test is ours. We read each page named here, in full, for one question: does it describe returning each change to a store, in order?

- **Playwright MCP** drives a page through its accessibility tree instead of screenshots, and does that well. Its README lists `browser_snapshot`, `browser_console_messages`, `browser_network_requests` and `browser_evaluate`, which runs JavaScript in the page.
- **Chrome DevTools MCP** brings DevTools inspection to an agent. Its tool reference lists console and network tools, snapshots, screenshots, `evaluate_script`, `set_logpoints` and heap-snapshot tools.
- **Sentry's MCP server** searches errors, analyzes performance and triages issues in a Sentry account.
- **Dynatrace's article** on [observability for AI engineering](https://www.dynatrace.com/news/blog/how-observability-transforms-vibe-coding-into-ai-engineering/) draws a clear loop: plan, code, deploy, test, observe, with traces, metrics, logs, events and entity data fed back to the agent. Its worked example is a backend pagination bug.

In those pages we found no tool described as returning each store change in order, and the Dynatrace article does not mention client-side state. An agent can still ask a script to read a store, but it must know which store and which moment to look at. The layers stack: state evidence adds the ordered store changes to network tracing, tests, browser control and production monitoring.

For the loop these layers form, read [the missing feedback loop in AI-assisted software engineering](/blog/missing-feedback-loop-in-ai-assisted-engineering).

## What does a multi-store checkout look like when an agent can read it?

A checkout is a good test because its state is rarely in one place. Ours is deliberately mixed, as an app that grew over years is: four libraries, one session, one label per store. Each library gets a reporter, which is the one call that connects its store to the session. The adapter behind it reads that library's store as it is, and imports none of Rocket State's engine.

| Label | Library | What it holds | What an event carries |
| :-- | :-- | :-- | :-- |
| `Cart` | Redux Toolkit | The items and the total | The Redux action with its payload; no origin |
| `Account` | Zustand | The user, an access token, the saved card and bank account | The name given to `set`; no action if the change is unnamed |
| `Queries ["shippingQuote","90210"]` | TanStack Query | The shipping quote, which the server answers late | The cache's own action: `added`, `fetch`, `success` |
| `Checkout` | XState | The step of the flow and what each step handles | The event, who sent it, and the events the current step handles |
| `payment handed to provider` | `broadcast()` | Nothing: it changes no state | The payload and the origin we name |

<BlogVisual id="aiapp.map" />

The last row is the part architects miss. A hand-over to a payment page changes no store, so "no event followed the click" would mislead. The app says that it happened, with one call: we call that announcing the moment.

These are the lines where the app names things for the agent (abbreviated from the file):

<<< @/.vitepress/theme/blog/articles/applications-ai-can-understand/captured/naming.js

Nothing is migrated, and the adapters send nothing until `rocketStateMcp.enable()` has run. There is one session per program: an app that also has Rocket State pods turns it on with the DevTools bridge instead, and the adapters report into that.

Two rules matter here. Give every store a label of its own: the server keeps one value per label, so of two stores under one label it shows the one that changed last. And name each change: a Zustand `set` given no name is reported with no action.

## What does the agent read when the checkout misbehaves?

It reads one ordered list across all four libraries. In our run the shopper signs in, adds a fuel cell, goes on to shipping, presses Pay too early, and presses it again. A script of ours made the tool calls: `status` for a cursor, act, then `list_events` with that cursor, which returns what `wait_for_event` would, without waiting. No model took part. Condensed, the events came back like this (times are `msSinceSessionStart`):

<BlogVisual id="aiapp.events" />

<BlogVisual id="aiapp.timeline" />

The question is "the first press of Pay did nothing: why?" This is what `get_event` returns for the event at <Fact name="aiapp.firstPayMs" />:

<<< @/.vitepress/theme/blog/articles/applications-ai-can-understand/captured/get-event-default.json

<BlogVisual id="aiapp.console" />

The press reached the machine and changed nothing. The `PROCEED` event at <Fact name="aiapp.proceedMs" /> had already changed `Checkout.handles` to `PAY`, so the shipping step has a transition for `PAY`. Rocket State's XState page says that when `handles` lists an event that changed nothing, the transition was there and its guard refused it, and `handles` is read without asking any guard. The query events show why that was plausible: the quote went to `fetching` at <Fact name="aiapp.quoteFetchMs" /> and arrived at <Fact name="aiapp.quoteArrivedMs" />. At <Fact name="aiapp.secondPayMs" />, after the quote, the same event moved the flow to `payment`.

No log line was needed, and a screenshot could not show this. It is still evidence, not proof. The event does not name the guard, and it cannot tell whether refusing was intended or whether the button should have been disabled. That is a reading of the code and a decision, and both stay with the team.

For a first project built this way, read [how to build AI-friendly applications from day one](/blog/build-ai-friendly-applications-from-day-one); for where the stores go in a React app, [the best React architecture for vibe coding](/blog/react-architecture-for-vibe-coding).

## How do labels and redaction keep the checkout private?

The value under a key that names a secret is replaced in the app by `{ "__type": "Redacted" }`, before anything is sent. The server never holds it and no tool can return it. The default list covers passwords, secrets, credentials, `authorization`, API and private keys, JWTs, card numbers and their security codes, keys that end in `token`, and cookies. The match is by the name of a key. That is the design to understand before you put real data in a store.

We ran the same app twice with synthetic values: a token `synthetic-token-0001`, a card number of zeros, a CVC of `000` and a bank account `synthetic-account-0001`. In the first run `redact` was left at its default. In the second we added the one name the default does not know about, `bankAccount`. This is `Account` as `get_state` returned it, with the two function entries left out:

<<< @/.vitepress/theme/blog/articles/applications-ai-can-understand/captured/account-default.json

<<< @/.vitepress/theme/blog/articles/applications-ai-can-understand/captured/account-checked.json

The first block is the default, the second has the name added. The token was hidden both times because its key ends in `token`, and the card because the list names a card's number and its security code. The bank account was sent the first time, and not only from the store: it appeared in the `broadcast()` payload and in the charge's input, which XState reports inside the `Checkout` label. One rule covers every way out, and it is a rule about key names.

So do not trust a redaction list you have not tested. Plant a synthetic value and search every tool result for it. `find_in_state` found the bank account once in the default run, in <code><Fact name="aiapp.canaryPath" /></code>, and none in the second. It searches the state, not the events, so a count over every tool result is the fuller audit: the bank account was on <Fact name="aiapp.canaryDefault" /> lines of tool results in the default run and on none in the run with the name added (counted over every result in the capture). Treat this as a habit independent of any tool: a canary value and a search.

<BlogVisual id="aiapp.audit" />

Two more things. One `set`, named `account/paymentSaved`, wrote the card and the bank account together. In the first run its `changes` held the bank account alone, and in the second it had no `changes` at all: two redacted values are the same tag, so a change from one to another is not shown. And redaction goes by the name of a key, so a secret under a name that is not on the list, or inside a string such as a URL, is sent as it is: name secrets as secrets. Leave a store that holds one out with the session's `except` option: nothing of it is sent, no value, no change, no event. The name you list is sent as part of the session, and `status` shows it as `notReporting`.

What a tool returns is read by your agent's model. Local reporting means the data goes to your own machine, not that it can never reach a model provider, so the redaction list is the boundary of what the model sees.

## What does an event say?

Design for these edges and the evidence is complete for what it covers:

- **Libraries differ in what they name.** Redux names the action and no origin. Zustand names a change when the code gives it a name, and names `persist` and `reset` as the origin of a hydration and a reset. Valtio and Recoil name no action and no origin; Legend-State names no action, only where loaded data came from; `useState` names no action, and its origin is the component whose handler called the setter (React 19.1 and later, in development). Where there is no cause, the server shows only what changed. An adapter and Rocket State's own engine do not report the same things: the engine's writes carry an `origin()` and its reactions say which change woke them.
- **Some "no event" cases are specific to a library.** A Redux reducer that changes state in place leaves subscribers unaware, and the event is marked `changedInPlace`. A store made twice, by StrictMode or hot reload, reports under one label and shows the one that changed last. The rest of the list is on [the troubleshooting page](/agent/troubleshooting).
- **Only what has a label is reported.** A store reports when it has a label.
- **A change between two redacted values is not shown**, as the capture showed: the event is there, the change is left out on purpose.
- **The server keeps a window.** By default the last <Fact name="mcp.eventLimit" /> events and always the latest value of every label. Each result is cut to a size budget, <Fact name="aiapp.maxChars" /> characters unless the agent asks for more, and says what it cut.
- **Server rendering needs care.** A store made per request on a server should not be reported. Report the browser's store.

## Where does state evidence fit best?

State evidence fits best when the cause is not in one place. A thrown error comes with a stack, a wrong value from a pure function is found by reading it or by a test, a failing request is a job for a trace or the network log, a layout fault is in the page and a snapshot shows it, and a slow query in production is for production telemetry; these layers stack with it.

State evidence is at its strongest when the code is correct, the screen is wrong, and the cause is the order in which several things happened. If the state is right and the screen is not, the fault is in rendering.

## Where are we taking this next?

Everything in this article is development tooling, and a production build made with the build-time check carries none of the session. A production counterpart would have to meet the conditions this article already sets: the five properties above, redaction shown with a planted value before any real one, and no tool that writes. This section is a direction; nothing in it is built.

## How do you start?

Start with five habits that work with any tooling:

1. **Name each store once, where it is created.** Use the domain's word (`Cart`, `Account`), not the library's. This is our recommendation; the requirement is only that each label is unique.
2. **Name each change.** Action types, Zustand `set` names, `origin()` for the engine.
3. **Announce the moments that change no state**, such as a hand-over to a payment page, with `broadcast()`.
4. **Treat redaction as a review.** List the keys that hold secrets, and test with a canary.
5. **Put it behind a build-time check.** `process.env.NODE_ENV !== 'production'`, or the equivalent in your bundler.

Then pick a path. If you keep your libraries, find yours in [every library the agent can read](/libraries/): one adapter call per store, tested against every release of each library that can be installed, from the oldest release its adapter supports (<Fact name="aiapp.librariesReleases" /> and <Fact name="releases.react" /> of React; see [how we test every state library release, and what it proves](/blog/how-we-test-every-state-library-release)). If you are starting a feature and want writes that carry their own origin, build a first pod (Rocket State's own unit of state) in [five minutes](/learn/quickstart). The agent side is one command: [run the server and connect your agent](/agent/connect).

To try the checkout, install the packages (we ran rocket-state <Fact name="aiapp.release" />, zustand <Fact name="aiapp.zustand" />, @reduxjs/toolkit <Fact name="aiapp.toolkit" />, xstate <Fact name="aiapp.xstate" /> and @tanstack/query-core <Fact name="aiapp.query" /> on Node <Fact name="aiapp.node" />) and connect your agent:

```bash
npm install rocket-state zustand @reduxjs/toolkit xstate @tanstack/query-core
claude mcp add rocket-state -- npx rocket-state mcp
```

The full example is in the repository:

<RecipeSource path="blog/applications-ai-can-understand" />

Ask your agent to call `status`, run `node run-shopper.mjs` in a terminal, then ask: "The first press of Pay did nothing. Why?" Run `REDACT=checked node run-shopper.mjs` to see the second set of values. The table above condenses the <Fact name="aiapp.eventCount" /> events of one run, and its times will differ from yours by a few milliseconds.
