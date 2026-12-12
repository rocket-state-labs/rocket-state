---
title: How to Build AI-Friendly Applications From Day One
description: 'Five habits that let a coding agent check its own work: owned state, named actions, synthetic data, visible errors, tests. Real output and a no-migration route.'
date: 2026-12-11
author: rocket-state-team
topic: vibe-coding
keywords:
  - AI-friendly architecture
  - coding agents
  - vibe coding
  - app state
  - MCP
  - synthetic data
  - testing
  - Zustand
takeaways:
  - An AI-friendly app is one where a coding agent can find who owns each piece of state, change it in one place, and check what happened without guessing.
  - 'Five habits cover it from day one: owned and labelled state, named domain actions, synthetic local data, errors that leave a trace, and a check the agent must run.'
  - "In the pages we read, a session that shows an agent your state reports what you gave a label, so it works on top of this architecture: the habits give each label something to say."
  - If your state is already in Zustand, Redux or another supported library, the same habits apply and an adapter reports the store without moving it.
faq:
  - question: Can I make an app AI-friendly with the state library I already use?
    answer: Yes. The habits are about ownership, named actions, safe data, visible errors and a check to run. They apply to Zustand, Redux and other stores, and adapters report those stores to the same server without moving them.
  - question: Can the agent change my state through the server?
    answer: No. Every tool but two reads what the app reported; the other two, start_server and stop_server, start and stop the server's own listening. No tool writes to your app. The agent changes state the way a user does, through the app.
  - question: Does the session ship in my production app?
    answer: Behind a build-time check such as process.env.NODE_ENV !== 'production', a production build carries no session and no sender; our bundle check above counts the sender's path, the address and the redaction code, and finds none of them. In development nothing is read until a session is on.
  - question: Why synthetic data if secrets are redacted?
    answer: Redaction works by the name of a key. A secret under another name, or inside a string, is sent as it is, and the agent reading it is usually a model. Data that was never real cannot leak.
order: 25
---

A coding agent is an AI that reads your project's files and edits them for you. It knows what your app is meant to do. It does not see what the app did when someone clicked, and it stops when the work looks done. If nothing in the project lets it check, "looks done" is all it has.

The fix is not a prompt. It is five decisions you make on the first day, while the project is small: who owns each piece of state (state is the information an app remembers, like what is in a cart), what changes it, what stays private, how a failure shows, and what the agent must run before it says it is finished.

We build Rocket State, the open-source tool that produced the output below. The habits work without it, and section 6 shows them on a Zustand store you may already have. For one worked architecture, see [the best React architecture for vibe coding](/blog/react-architecture-for-vibe-coding); this page is the checklist.

## What makes an application AI-friendly?

An AI-friendly application is one where a coding agent can answer three questions from the project itself: who owns this piece of state, what can change it, and what happened when it did. Nothing has to be written for a model. It has to be written so the answer is in one place and can be checked.

That matters because an agent that drives your app through a browser mostly sees the screen. The Rocket State documentation puts it plainly: such an agent sees pixels. Its server, a Model Context Protocol (MCP, the way a coding agent calls outside tools) server that ships with the package, lets the agent read what each click did to your state instead. It can show only what the app names, so the five habits come first and the session comes last.

All tool calls below were made by our own script, which plays the agent's side over the real server. No model took part. The demo is a small cart in plain TypeScript, with no screen: two functions that re-run when the cart changes stand in for it. The full example is in the repository:

<RecipeSource path="blog/build-ai-friendly-applications-from-day-one" />

<BlogVisual id="friendly.habits" />

## 1. Does every piece of state have one owner and a name?

Give each feature one module that owns its state: the writable value is private, everyone else gets a read-only view, and every value has a label. A label is the name the server reports a value under, so an unlabelled value is invisible to the agent. These are the essential lines of the cart module. A pod is Rocket State's reactive value, and `identify` is its label:

<<< @/../recipes/blog/build-ai-friendly-applications-from-day-one/src/cart/state.ts#owner

Two choices carry the weight. The writable pod is not exported, so every change has one place to look. And the item count is derived from the lines, not stored beside them, so it cannot disagree with them.

To see what that buys, we ran the same cart grown without them: two places can write the cart's state, and a second pod, which tracks recently viewed products, has no label. The cart page moves an item to "saved for later" correctly. A "save" heart on the product page copies the item into the saved list and forgets to remove it. The server's reply after the heart, with ids and timings left out:

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/events-heart.json

`get_state` then returns `"lines"` as <Fact name="friendly.sprawlLines" /> and `"savedForLater"` as <Fact name="friendly.sprawlSaved" />: the antenna is in both. Reading the events, two things are missing. There is no removal from `lines`, which shows the write was a copy. And there is no `origin`, so nothing says which of the two writers did it. The unlabelled pod was written too, and produced no event and no entry in `status`. The session shows what a design did; the habits are what repair it.

<BlogVisual id="friendly.sprawl" />

The takeaway that needs no Rocket State: one owner per piece of state, and derive instead of copy.

## 2. Should changes go through named domain actions?

Yes: write state only inside functions named for what the user is doing (`addItem`, `saveForLater`, `checkout`), and have each one name itself as the source of its writes. A domain action is a function that stands for one thing the business does. An agent that reads `origin: "saveForLater"` knows which function ran without opening a file.

<<< @/../recipes/blog/build-ai-friendly-applications-from-day-one/src/cart/state.ts#action

`launchPods` groups the writes into one batch, and the `origin()` passed to it, which names where a write came from, is given to every write inside. We called `saveForLater('fuel-cell')` on a cart holding a fuel cell and an antenna, then asked the server for what changed. The server returned these <Fact name="friendly.saveEvents" /> events, in this order:

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/events-save.json

Read it as a chain. The first event looks odd because the lines have no `id` or `key`, so the server compares them by position: the antenna slid into slot 0 and slot 1 is gone. Both writes carry the action's name. The count and total recalculated because `Cart.lines` changed (`triggeredBy` lists the paths a reaction had read that changed), and the two satellites, functions that re-run when what they read changes, ran because those values did.

<BlogVisual id="friendly.chain" />

Two things to know. An origin covers synchronous code: a write after an `await` inside the batch carries none, so pass one to that write. And a computed pod is lazy: one that nothing reads reports nothing. The total appeared because a satellite read it.

## 3. How do you keep local data safe?

Use synthetic data from the first commit, keep the session off in production, and let redaction be the backstop, not the plan. Synthetic data means made-up values: a person who does not exist, an address on a reserved test domain, a token that opens nothing. The demo's `seed.ts` holds `ada@example.test` and `synthetic-token-0001`.

The reason is where the data goes. The app reports to `127.0.0.1` on your own machine, and the server keeps what it receives in memory. But the agent that reads it is usually a model, and local reporting does not mean a value can never reach the model's provider. A value that was never real cannot leak.

Redaction is the second layer: a value under a key that names a secret is replaced in the app, before it is sent. We signed in with a synthetic token and the server returned:

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/events-sign-in.json

The token is kept, and the email is not: the default list covers passwords, tokens, keys and cookies, and does not include `email`. To keep it too, extend the list with `mcp: { redact: [...defaultRedactedKeys, 'email'] }`. Redaction works by the name of a key. A secret under another name, inside a URL string, or passed as a bare argument with no key is sent as it is. That is why the data is synthetic in the first place.

The session lives in one file, behind a check the bundler settles when it builds:

<<< @/../recipes/blog/build-ai-friendly-applications-from-day-one/src/dev.ts#enable

We bundled the demo twice with esbuild, as development and as production. The development bundle contains the sender's path (`/events`), `127.0.0.1` and the redaction code; the production bundle contains none of them (an empty `if (false)` shell stays when unminified). The check must be known at build time. [Out of your production build](/agent/production) lists it for each bundler.

<BlogVisual id="friendly.boundary" />

## 4. How should errors show up?

Make a failure visible in the state, in an event of its own, or in the error stream. An error that is only printed to a console the agent does not read leaves no trace: the documentation describes an agent that drives an app in a simulator, or in a browser whose console it does not read, and sees a screen that did not change.

For a failure the user caused, write the reason into state and say so with an event. `checkout()` on an empty cart does both, and `broadcast()` reports a moment that changes no state:

<<< @/../recipes/blog/build-ai-friendly-applications-from-day-one/src/cart/state.ts#refuse

The server returned both. The first event shows the whole `Cart` as new because it is that label's first report:

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/events-refused.json

For what nobody planned, call `reportErrors()` once, beside the session. We ran an app whose timer callback read a property of `undefined`; `list_events` with `error: true` returned:

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/events-crash.json

The name and message are sent, not the stack. That app kept its own last-resort handler, as many servers do, so the process stayed up long enough to report. A process that exits at the crash (code <Fact name="friendly.crashExit" /> in our run) leaves before the report does, so for fatal errors pair `reportErrors()` with your server's own log.

## 5. What should you tell the agent to check?

Give it a test to run and a scenario to drive, and ask for evidence, not a verdict. Claude Code's [best-practices page](https://code.claude.com/docs/en/best-practices), which we read in full, puts this well: an agent stops when the work looks done, a check that comes back pass or fail lets it close the loop itself, and you should ask for "the command it ran and its output". [AGENTS.md](https://agents.md), a plain Markdown file many coding agents read, is the place to keep the commands; the page we read suggests build and test commands among its sections.

Start with tests that read like the behaviour they protect. The cart's <Fact name="friendly.testsTotal" /> tests, run with `node --test src/cart/state.spec.ts` (Node runs the TypeScript itself), pass (we left out the timings Node prints):

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/tests.txt

The last test passes because `afterEach` calls `restorePods()`, which puts every pod that was written back to the value it was created with. Without a reset, a pod at module level carries one test's writes into the next.

Then write the prompt once, in `AGENTS.md`, and reuse it. A prompt for `AGENTS.md`:

```text
When you change anything in src/cart/:
1. Run `node --test src/cart/state.spec.ts` and show me the output.
2. Call `status` on the rocket-state server and keep its cursor (a bookmark for "now").
   Drive the app through the scenario in docs/scenarios/save-for-later.md. Call
   `wait_for_event` with that cursor and detail "changes".
3. For each requirement, quote the event that shows it: type, origin, path, before
   and after. If there is no such event, say so. Do not infer one.
4. If a value is Redacted, or an event has no origin, say that. Do not guess.
```

Step 2 is the loop the server describes to every client; [the complete guide to debugging vibe-coded applications](/blog/debugging-vibe-coded-applications) walks through it. `npx rocket-state skills` writes two skills: `rocket-state-mcp` teaches an agent that loop with the server's tools, and `rocket-state` teaches the engine's rules and API for an app that uses pods. An event is evidence of what changed: with no event after an action, the action did not reach the reported state, unless it changed the state in place, the field is not observed, or another instance of the store took it.

## 6. What if your state is already in Zustand or Redux?

The checklist is the same and nothing moves: connect the store you have to an adapter, a small piece of Rocket State that reports a store from another library under a label. We rebuilt the cart as a Zustand store with the reporter, Zustand middleware (a wrapper around the store's setup function) that reports the store, and a name on each `set`:

<<< @/../recipes/blog/build-ai-friendly-applications-from-day-one/zustand/cartStore.ts#store

The session is `rocketStateMcp.enable()` from `rocket-state/adapters`, behind the same check. After two adds and one save, the server returned, for the save:

<<< @/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/events-zustand-save.json

The name given to `set` became the action, so habit 2 holds, and the single `set` made it one event instead of two. "Derive, don't copy" holds as selector functions (a selector is a plain function that reads a value out of the state). <Fact name="friendly.zustandTotal" /> of the <Fact name="friendly.testsTotal" /> tests are the same and pass, reset with `cartStore.setState(cartStore.getInitialState(), true)`.

<BlogVisual id="friendly.foundations" />

An adapter and the engine do not report the same things. Here the derived count is a function, so it is not an event of its own: you read the lines change and work out the count. A write with no name shows its changes without an action. The engine reports an origin for each write you name, labelled derived values, and what each reaction was triggered by. Redux, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks have adapters too; each library's pages say what its adapter reports.

## Where does each habit pay most?

The habits pay most in an app that will grow past one file of state. For a prototype you will throw away, or an app small enough that one file holds all the state, a thrown error with a stack reaches an agent that reads the console, and a plain test catches a wrong value in a pure function; where your browser tool, debugger and tests already let the agent check its work, the session adds what the app did while it ran.

What the demo covers:

- **It runs in development and reads what you label.** If a label is missing or an event does not arrive, the [troubleshooting page](/agent/troubleshooting) lists the causes.
- **One server shows one app.** The project is in alpha, so pin the version you try: until the first full release a version may change the API.
- **The demo has no interface.** With one, state that is right and a screen that is not point at rendering.
- **Architecture decides what the events mean.** An event shows what your code did; the five habits decide who should own that state.

## Where to start

Build the first feature with the five habits in place, and run its tests before you add the second. The quickstart builds a small todo list with a pod, a derived count and a side effect, and its last step labels the state and turns the session on: [Build something in 5 minutes](/learn/quickstart). Then [connect your agent](/agent/connect), or, if your state is elsewhere, [find your library](/libraries/).

For the definition of the category, read [beyond state management: building applications that AI can understand](/blog/applications-ai-can-understand).
