---
title: What Is Runtime Context in AI Coding, and Why It Matters
description: Runtime context is the data a running app holds and what changed it. How it differs from prompt context, a repository index and test runs, shown on a cart.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - runtime context
  - coding agents
  - MCP
  - app state
  - Redux Toolkit
  - debugging
  - context engineering
takeaways:
  - Runtime context, as this article uses the term, is the data a running app holds and the changes made to it, read from the app while it runs.
  - 'In the example, the prompt, the code and a fresh run could not say what the app held when the user clicked: reading the code gave a cart total of 40, and the running app reported 36.'
  - The snapshot showed a saved coupon the code never states, and an event showed the total changing from 0 to 36 after the click.
  - 'An event is observation, not proof of cause: the cause was confirmed by running the same click again with the coupon removed, which gave 40.'
  - In this setup a store is reported only when it is labelled and connected, so someone still decides where an agent can look.
faq:
  - question: Is runtime context the same as logging?
    answer: No. A log records what someone chose to print. In this setup, each change to a labelled store is reported with the paths it changed and their values before and after, and the current value of any label can be asked for. A log line can still be the cheapest way to see one value at one moment.
  - question: Does this only work with Redux?
    answer: No. The server has adapters for Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks, and Rocket State's own engine reports too. What each reports differs, so read the page for your library.
  - question: Does an agent need to be told how to use it?
    answer: "The tools describe themselves to every client that connects. The package also ships two skills, installed with npx rocket-state skills: rocket-state-mcp teaches the loop, and rocket-state teaches the engine for apps that use pods."
  - question: Can the agent change your app's state through it?
    answer: "No. No tool writes to your app: six read what the app reported, and two, start_server and stop_server, turn the server's own listening off and on. The agent changes state the way a user does, through the app."
order: 17
---

When an app shows a cart total of $36 and its code says $40, which one is right? Both, about different things. Reading the code gives a total worked out from the code's own starting values: 40. The running app holds values the code does not contain, here a coupon an earlier visit saved, and reports 36.

Runtime context is the second kind of knowledge: the data a running app holds, and the changes that produced it, read from the app while it runs. State, in this article, means the information an app remembers, such as what is in the cart. We define runtime context, separate it from three other kinds of context an AI coding agent uses (the prompt, a repository index, and what it learns by running code), and follow one cart total through all four. The team behind Rocket State, an open-source MCP server that reports this data, wrote it. MCP, the Model Context Protocol, is an open standard for connecting AI applications to external systems.

## What is runtime context in AI coding?

Runtime context is the data a running application holds and the changes made to it, read from the application while it runs. That is the meaning used here: the term has no standard definition yet.

Nearby ideas exist. IBM's page on context awareness in coding describes how codebase indexes find code, and adds that runtime configuration and dynamically loaded components "may need another source to explain their connections" ([IBM, context awareness in coding](https://www.ibm.com/think/topics/context-awareness-in-coding)). An arXiv preprint asks whether retrieved code still applies to a given deployment's configuration; its authors call this "operational context validity" and say their small evaluation shows feasibility, not better agent correctness ([arXiv 2610.38800](https://arxiv.org/abs/2610.38800)). Both point the same way: source code is not the whole picture of a running system.

Four kinds of context differ by where the information comes from. The last is the subject of this article:

| Kind              | The question it answers                              | Where it comes from                                                                           | What bounds it                                             |
| :---------------- | :--------------------------------------------------- | :-------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| Prompt context    | What was the agent asked, and told?                  | The model's context window: instructions, the conversation, files you reference, tool results | It holds what someone put there                            |
| Repository index  | Where in the code is this, and what refers to it?    | A searchable index of the code: meaning-based search, symbols, imports                        | It describes the code, not what the code did               |
| Runtime execution | What happens when this is run?                       | The output of commands, tests and scripts the agent starts                                    | It is one run, in the agent's environment, not the user's session |
| Runtime context   | What does the running app hold, and what changed it? | The app itself, reported while it runs                                                        | What the app reports under a label                         |

<BlogVisual id="runtime.kinds" />

The first three rows follow documentation. VS Code's page on agent context lists the parts of a request (instructions, the user message, history, referenced files, and tool outputs such as file reads, terminal commands and codebase searches) and says they share one context window. It describes a semantic index that finds code "by meaning rather than only by exact keywords" ([VS Code, Understand context in AI agents](https://code.visualstudio.com/docs/agents/concepts/context)). By that model, anything an agent learns reaches it through the prompt context. Runtime context is a source of that information, and the question is which source filled the window.

## What does reading the code say about a cart total?

Reading the code gives a total computed from the code's own starting values. The cart below uses Redux Toolkit, a library that holds an app's state in a store and changes it through reducers: functions that take the current state and an action (a description of what happened) and return the next state. These are the lines that matter:

<<< @/../recipes/blog/runtime-context-in-ai-coding/cart-slice.mjs#total

<<< @/../recipes/blog/runtime-context-in-ai-coding/cart-slice.mjs#reducers

A reader starts from `initialState`, where `percentOff` is `0`, and works out what `added` does. Our script `static-reading.mjs` does that working-out by running the reducer on its own initial state:

<<< @/.vitepress/theme/blog/articles/runtime-context-in-ai-coding/captured/static-reading.txt

That is the static, inferred answer: 40. It is a good answer to "what does this code do from a fresh start". It is silent about what the app held when the user clicked.

## What does the running app say about the same click?

The running app reports a total of 36, and the reason sits in data the code never states. Suppose a tester reports that the total reads $36 after a fuel cell was added. (This report is hypothetical. The cart is a demo we built for this article.)

The demo app connects its store to the Rocket State server. A reporter, a function added to the store, sends each change to the server under a label, here `Shop`:

<<< @/../recipes/blog/runtime-context-in-ai-coding/shop.mjs#store

Every tool call below was made by a script of ours over MCP, the way a client makes them. They are the calls the server tells an agent to make: `status` first, whose cursor marks "now", then the click, then `wait_for_event` with that cursor.

<<< @/.vitepress/theme/blog/articles/runtime-context-in-ai-coding/captured/added-coupon.json

<BlogVisual id="runtime.console" />

That is an event: one change to one store, with the action that made it and each path it changed, before and after. It says the click reached the store and the total went from 0 to 36. It does not say why 36. For that, `get_state` with an exact path returns a snapshot, the value of part of the state at one moment:

<<< @/.vitepress/theme/blog/articles/runtime-context-in-ai-coding/captured/cart-coupon.json

There is the missing value: `percentOff` is `10`, not the `0` the code starts with. `find_in_state` with the text `ORBIT10` returns one match, `Shop.cart.coupon`, and `list_events` shows where it came from: an event <Fact name="runtime.restoredMs" /> milliseconds into the session, `cart/couponRestored`, with `Shop.cart.coupon` going from `null` to `"ORBIT10"` and `Shop.cart.percentOff` from `0` to `10`. It happened before the click, in the same store.

|                         | Reading the code                | Reading the running app                                                   |
| :---------------------- | :------------------------------ | :------------------------------------------------------------------------ |
| Total after the click   | 40                              | 36                                                                        |
| Coupon                  | `null`, from `initialState`     | `"ORBIT10"`, restored <Fact name="runtime.restoredMs" /> ms into the session |
| What it is based on     | The reducers and their defaults | An event and a snapshot from the app                                      |

<BlogVisual id="runtime.fortyOr36" />

Neither source is the "real" one. The code tells you what can happen. The running app tells you what did.

## Does the event prove why the total is 36?

No. An event is observation, and observation is not causation. It shows what changed and in what order. It does not show why the code produced that value, and it is not proof that one part of the app is at fault. Three levels of claim are worth keeping apart:

| Level    | What it is                                                         | In the cart example                              |
| :------- | :----------------------------------------------------------------- | :----------------------------------------------- |
| Inferred | Worked out from code or from memory, never checked against the app | "The total is 40"                                |
| Observed | Read from the running app: an event, a snapshot                    | "The total became 36, and `percentOff` was 10"   |
| Tested   | A change was made on purpose and the result read                   | "With no saved coupon, the same click gives 40"  |

<BlogVisual id="runtime.ladder" />

The coupon came first, and the `added` reducer reads `percentOff`, so the story fits. A fit of time and code is still a hypothesis. To test it, we ran the page again with no saved coupon (`SAVED_COUPON=none`) and made the same click. The event for `cart/added` then read:

<<< @/.vitepress/theme/blog/articles/runtime-context-in-ai-coding/captured/total-noCoupon.json

and `find_in_state` for `ORBIT10` returned no matches. One thing changed, the saved coupon, and the total moved from 36 to 40. That is the causal evidence for this demo, and it is a test, not an event. It does not say whether a coupon should have been restored, why an earlier visit saved it, or whether 36 is the right price. Those are questions about the product.

## How do you tell what an agent inferred from what it observed?

Ask which of the three levels each claim belongs to before acting on it. That works with a debugger, a log line or a browser console as well as with an MCP server. In the cart, "the total is 40" was a fluent inference, and only the observation exposed it.

A prompt you can paste into an agent's instructions:

```text
When you report a value, say whether you inferred it from the code, observed it in the running app, or tested it by changing one thing. If you only inferred it, say what you would read to observe it.
```

An agent with no runtime source may say "inferred" more often, and that is the point.

## Is all of an app's state exposed automatically?

No. In this setup nothing is reported unless the store is labelled and connected, and the server sees only what the app sends. The demo shows each edge:

- **Unconnected memory is invisible.** `shop.mjs` also holds a `visitLog` object (visits, last page, referrer `newsletter`) that nothing reports. `find_in_state` for `newsletter` returned `"matches": []`, and `status` listed one label, `Shop`.
- **Keys that name secrets stay in the app.** The demo signs a user in with a synthetic token. `get_state` on `Shop.session` returned `{ "user": "ada", "accessToken": { "__type": "Redacted" } }`. The match is by the name of the key, so a secret under another name, or a bare value passed on its own, is sent as it is ([What never leaves the page](/agent/redaction)).

<BlogVisual id="runtime.reported" />

- **It runs in development.** Reporting starts only when the app turns a session on, goes to `127.0.0.1` on your own machine unless you set a host, and sits behind a build-time check that removes it from a production build ([Out of your production build](/agent/production)). The server keeps the latest value of each label and the newest events (by default <Fact name="mcp.eventLimit" />) in memory, and nothing on disk.
- **The changes the library reports are the ones seen.** A Redux store mutated in place is reported and marked `changedInPlace`; in a library whose subscribers are not told of an in-place change, no event follows. [When something does not show up](/agent/troubleshooting) lists the cases.
- **Each library reports what it names.** A Redux event names the action but carries no `origin` (a name for where the change came from); some adapters give one where their library does (the component behind a React hook, the actor behind an XState event). Valtio, Recoil, Legend-State and `useState` name no action ([what the agent reads back](/agent/events#action)), and Rocket State's own engine adds the origin you pass with `origin()`.

So runtime context is selective by design. Someone decides which stores are labelled, and an agent not told where to look can read the labels `status` lists and nothing else.

## Where does runtime context fit best?

Runtime context fits best when the answer depends on what the app remembered; when the cause is in one place the agent can already read, that place answers first. A thrown error comes with a stack and a console line. A wrong value in a pure function is found by reading it or by a test: `static-reading.mjs` is such a test of the code's own behaviour. Layout, a failed request and a disabled button are on the page or in a browser's tools; [what a browser tool shows and what it leaves out](/blog/beyond-browser-mcp) compares them with state evidence.

Runtime context answers when the cause is what the app remembered: a restored coupon, a stale cache, a request that answered late. It works with all of them: tests, a debugger and production monitoring.

## How do you run it yourself?

Install the packages (we ran @reduxjs/toolkit <Fact name="runtime.toolkit" /> and rocket-state <Fact name="runtime.release" /> on Node <Fact name="runtime.node" />), connect your agent to the server, and run the shop:

```bash
npm install @reduxjs/toolkit rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
node shop-live.mjs     # press Enter in this terminal to click "Add a fuel cell"
```

The full example is in the repository: `cart-slice.mjs`, `shop.mjs` and `shop-live.mjs`, which keeps the shop running and clicks once when you press Enter.

<RecipeSource path="blog/runtime-context-in-ai-coding" />

Ask your agent: "Call status and keep the cursor. Wait until the user has pressed Enter in the shop's terminal, then say what the click did to the cart total and where the number came from." If it follows the loop, it calls `wait_for_event`, `get_state` and `list_events`. To run the test, stop the shop and start it with `SAVED_COUPON=none node shop-live.mjs`.

The tools, every argument and the loop they work in are on [The loop and the tools](/agent/loop). For a client other than Claude Code, see [Run the server, connect your agent](/agent/connect); for a library other than Redux, start from [every library your agent can read](/libraries/).

For how to keep the evidence small, read [how to give an agent application context without stuffing its context window](/blog/application-context-without-stuffing-the-context-window). For the full argument about why an agent needs a feedback loop, read [the missing feedback loop in AI-assisted software engineering](/blog/missing-feedback-loop-in-ai-assisted-engineering). For an ordered path from a click to a root cause, read [from user interaction to root cause](/blog/from-user-interaction-to-root-cause).
