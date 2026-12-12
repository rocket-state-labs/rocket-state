---
title: The Missing Feedback Loop in AI-Assisted Engineering
description: 'Four layers of evidence tell a coding agent what its code did: code, tests, the page and state. See, with real output, which failures each one misses.'
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - AI coding agents
  - feedback loop
  - runtime evidence
  - application state
  - MCP
  - debugging
  - testing
takeaways:
  - A coding agent gets feedback from four layers, code, tests, the page and state, and in our runs each layer saw a different set of failures.
  - 'In our test shop, a coupon kept outside every reported store and a button that was not wired gave identical state evidence: no event, and a timeout.'
  - 'Reporting that coupon with one call turned a silent failure into a readable one: the state held 15 percent while the page still showed the old total.'
  - 'A team can use the idea without any tool: name its writes, turn each ordering bug into a test, ask for the command and its output, and choose on purpose what is observable.'
faq:
  - question: Does an agent need to be told to use these tools?
    answer: According to the server's documentation, the tools describe themselves to each client that connects, so a client can use them without extra instructions. The project also ships two skills that teach the loop, installed with npx rocket-state skills.
  - question: "Can the agent change an app's state through the server?"
    answer: 'Not through its documented tools: the ones that look at state only read. A change is made the way a user makes it, through the app.'
  - question: Does this replace tests, browser tools or a debugger?
    answer: No. It is a fourth layer beside them. Tests keep a fixed finding fixed, browser tools click and read the page, and a debugger pauses code. The server returns what the app's stores did between a click and the screen.
order: 11
---

An AI coding agent works in a loop. It writes code, runs something, reads what came back, and tries again. How good the result is depends a great deal on what comes back. Most of the loop is well supplied: types, linters, tests and, for agents that drive a browser, the page itself. One step is thin: what the app did to its own state, in order, between a click and the screen. State is the information an app remembers, such as what is in a cart, and a store is the object that holds it.

This article argues for an observable feedback loop: one where each kind of failure has a layer of evidence that can see it. It sorts the evidence into four layers and runs small faults through them. We build Rocket State, an open-source MCP server that supplies the fourth layer (MCP is the protocol a coding agent uses to call outside tools), so read the example as ours. Everything shown ran. What we say about other tools comes from their documentation.

## What feedback does an AI coding agent get today?

An agent gets feedback from four layers of evidence, and each layer answers a different question.

| Layer | It answers | It cannot say | Comes from |
| :-- | :-- | :-- | :-- |
| Code | What is the program meant to do? | What it did on this run | Source, types, linter |
| Tests | Does a case someone wrote still behave? | Where the cause is, or what nobody wrote a case for | Test runner, build |
| The page | What does the user see, and what did the page log and request? | What the app remembered in between | Browser tools, a debugger |
| State | Which writes changed what the app remembers, in what order, and under what name? | Anything that is not reported to it | An MCP server such as ours |

<BlogVisual id="loop.layers" />

The first two layers are the ones agent guidance names first. The best-practices page for Claude Code says an agent stops when work looks done, so it needs something to run that returns pass or fail: a test file, a build's exit code, a linter, or a browser screenshot beside a mockup. It also recommends asking for evidence, meaning the command run and its output. Anthropic's post on building agents says the same in general terms: an agent should get ground truth from its environment at each step, such as tool results or code execution. [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices), [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents).

The third layer is larger than it was. Agents that drive a browser can read the page, its console and its network requests, and debuggers show variables at a pause: [what browser tools document, and what happens behind the UI](/blog/beyond-browser-mcp) surveys them. Those tools read the app at a moment. In the pages we read, none describes a list of every write to the app's store, in order, with the value before and after. A logpoint or a script can read a store, but someone has to choose which store and which line to watch before the event happens. A list of writes is what we mean by the fourth layer, and it is what this article tests.

## What does the whole loop look like?

The loop has eight steps, and the layers feed different ones.

1. **Prompt.** A person says what is wrong or what to build.
2. **Code.** The agent reads and changes source. (Layer: code.)
3. **Run.** The app starts, or the tests do. (Layer: tests, the build.)
4. **Interaction.** A click, a typed word or a request, made through a browser tool or by a person. (Layer: the page.)
5. **State evidence.** What that interaction did to the app's state: each write, its name, and the values before and after. (Layer: state.)
6. **Hypothesis.** Someone says which write or which line is at fault, and why.
7. **Patch.** The code changes.
8. **Test.** The finding becomes a check that fails before the patch and passes after it.

<BlogVisual id="loop.ring" />

The loop closes when the test stays: the next prompt starts with more evidence than the last one. The fifth step is the one the tools above do not supply by default. Without a list of writes, whoever debugs has to choose a store and a line to watch before the event happens, and a test only says that a guess was wrong.

With our server the fifth step is two calls around the action. The first, `status`, returns a cursor that marks now. After the interaction, `wait_for_event` with that cursor returns every event since, each with its changes: [the loop and the tools](/agent/loop). The server's tools read state and do not change it.

## What does a fault that the layers cannot see look like?

We built a small shop for this article, Orbit Supply: a search box, a cart line with "Add one" and "Remove", a total and a coupon button. Its state lives in a Zustand store (a state library), rendered by React 19 in jsdom, a simulated browser page. It is a constructed example, and a script made every tool call below. No model took part, and the hypothesis is ours.

**Prompt.** A hypothetical request: "The total stays at <Fact name="loop.walkTotal" /> after Apply LAUNCH15 is clicked. Find out why."

**Code.** Reading the file shows a coupon kept in a small store of its own, outside the Zustand store. The total reads it while rendering, and the button writes it. What the file does not show is that nothing connects that store to the server: the piece that reports a store's changes, called a reporter, was set up for the shop's store and not for the coupon.

<<< @/../recipes/blog/missing-feedback-loop-in-ai-assisted-engineering/app.jsx#coupon

**Run and test.** The test we wrote for the coupon fails, and it names the case and not the cause:

<<< @/.vitepress/theme/blog/articles/missing-feedback-loop-in-ai-assisted-engineering/captured/test-outsideStore.txt

**Interaction and the page.** The user clicks Apply LAUNCH15. Our outline of the jsdom page, written for this article, is the same before and after: `Total:` <Fact name="loop.walkTotal" />.

**State evidence.** We called `status`, the click happened, then we called `wait_for_event` with `detail: "changes"` and a timeout. The server returned:

<<< @/.vitepress/theme/blog/articles/missing-feedback-loop-in-ai-assisted-engineering/captured/wait-walkthrough.json

We also asked `find_in_state` for the text `15`, to see whether any reported state held it: `matches` came back as <Fact name="loop.walkMatches" />. And `status` listed one label, <Fact name="loop.walkLabels" />.

<BlogVisual id="loop.console" />

**Hypothesis.** No event followed the click, and nothing the server holds contains 15. The server's own instructions say what that means: the action did not reach the reported state, unless the field is not observed, the state changed in place, or another instance of the store took it ([when something does not show up](/agent/troubleshooting) lists the cases). So the evidence narrows the search to code, and it cannot say which of two things happened: the click did nothing, or it changed something that is not reported.

We could not tell them apart from the events, because the other fault gave the same answer. With "Remove" not wired (the handler returns the function instead of calling it), the same click, the same wait and the same reply: an empty list and `timedOut: true`.

**Patch for observability.** Before fixing anything, we connected the coupon store to the session with one call:

<<< @/../recipes/blog/missing-feedback-loop-in-ai-assisted-engineering/app.jsx#report

Then `get_state` for `Coupon` returned <Fact name="loop.couponState" />, while the page still read `Total:` <Fact name="loop.stillTotal" />. The server's instructions say what that means as well: if the state is right and the screen is not, the fault is in rendering. The total reads the coupon while rendering, and nothing tells React to render again when it changes. The fix is to keep the coupon in the store the page subscribes to. With that, all five of our tests pass.

<BlogVisual id="loop.coupon" />

The example shows the point of the layer and its limit. A value kept outside every reported store cannot be seen by the fourth layer, and connecting it is a change to the app, not to the tool. The full example is in the repository: the shop, its tests and the script that played the agent's side (`docs/scripts/blog-captures/missing-feedback-loop-in-ai-assisted-engineering.mjs`).

<RecipeSource path="blog/missing-feedback-loop-in-ai-assisted-engineering" />

## Which failures can each layer see?

We ran the same shop with each of four faults switched on, plus a fifth run in which the coupon is reported. Each run used the tests we wrote for the shop, a read of the page and the state tool's real calls.

- **lateAnswer:** a slow search answer for an old query overwrites the newer query's results. [From user interaction to root cause: debugging application state with AI](/blog/from-user-interaction-to-root-cause) walks through a race of this kind.
- **staleCopy:** the cart line copies its quantity into its own state when it first renders.
- **outsideStore:** the coupon is kept outside every reported store.
- **notWired:** the Remove button's handler returns the function instead of calling it.

| Fault | Test written for the case | The page after the interaction (our outline) | State events after the interaction |
| :-- | :-- | :-- | :-- |
| lateAnswer | The test for one query passes. The test for two queries fails. | Search box says <Fact name="loop.lateQuery" />; list shows <Fact name="loop.lateParts" /> | <Fact name="loop.lateEvents" /> events; the last is an answer for <Fact name="loop.lateForQuery" /> that rewrites `Shop.results` |
| staleCopy | Fails | Line says <Fact name="loop.staleQuantity" />; total says <Fact name="loop.staleTotal" /> | One event: <Fact name="loop.staleChange" /> |
| outsideStore | Fails | Total still <Fact name="loop.outsideTotal" /> | None: the wait timed out |
| notWired | Fails | Nothing changed | None: the wait timed out |
| outsideStoreReported | (as outsideStore) | Total still <Fact name="loop.reportedTotal" /> | One event: <Fact name="loop.reportedChange" /> |

<BlogVisual id="loop.faults" />

Three things stand out.

**A test passes when nobody wrote the case.** Against the lateAnswer fault, the test we wrote that types `roc` once passes. The bug shows only when two answers arrive in the wrong order, and a test for that exists after someone suspects it. Where a test failed, in the other three faults, it named the case and not the cause.

**The page shows a symptom, and sometimes a contradiction.** With staleCopy the line says <Fact name="loop.staleQuantity" /> while the total, <Fact name="loop.staleTotal" />, is for two fuel cells. Two parts of the screen disagree, and the page does not say which is wrong. The state does: the store holds <Fact name="loop.staleHeld" />, so the store is right and the fault is in rendering.

**State evidence cannot tell some faults apart.** outsideStore and notWired gave the same reply, as above. A click that went nowhere and a value kept outside every reported store looked identical to the fourth layer in these runs. What cannot be seen is partly a design choice.

## What can a team do without adopting anything?

The framework is useful before any tool.

1. **Sort your last bugs by the layer that would have seen them.** For each recent defect, ask whether code review, a test, the page or the state would have shown it. The gaps are where the agent will have little to go on.
2. **Name your writes.** A write called `search/typed` is something a person or an agent can search for and wait on. Most state libraries let you name them.
3. **Turn each ordering bug into a test.** Once the order is known, a test with a slow and a fast answer keeps it fixed.
4. **Ask for evidence, not "done".** The Claude Code best-practices page recommends asking for the command run and its output.
5. **Decide what is observable on purpose.** A value kept in a store nobody reports is invisible to the fourth layer, as the outsideStore run showed.

## When are your current tools enough, and what are the limits?

If a failure shows on the page, in the console or in a test, you may not need a fourth layer. A thrown error with a stack, a failed request, a broken layout and a wrong value in a pure function are normally found by the layers you have. The state layer helps when the cause is an order of events, or a value the screen shows wrongly, and you need to know which write did it.

Limits of what we show and of the server:

- **The app is constructed and the page read is a stand-in.** We measured no agent and no real browser tool. The example shows what each layer returns, not how often an agent succeeds with it.
- **It reads what you connect.** An adapter, a small piece of code that reports one state library's store to the server, connects a labelled store: Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks. Any store with a `subscribe` and a `getSnapshot` goes through `reportStore()`. [The libraries](/libraries/).
- **Libraries do not report the same things.** Redux, Zustand (when a write is named), MobX, Jotai, XState and TanStack Query name the cause of a change. Valtio, Recoil, Legend-State and `useState` name none, and the server shows what changed. Rocket State's own engine also reports the origin of a write and what woke each reaction, which an adapter reports where its library says so.
- **A click that changes no state leaves no event.** `broadcast()` can report such a moment.
- **An event is evidence, not proof.** It says what the store did and in what order, not whether a fix is right for your product.
- **It is for development.** The session sends to your own machine, keeps values under keys such as `password` and `token` inside the app, and is left out of a production build behind a build-time check. [Out of your production build](/agent/production), [what never leaves the page](/agent/redaction).
- **It complements the other layers.** The server has no tool to click, take screenshots, trace the network or run tests.

For an engineering lead, the libraries behind the adapters are tested release by release: <Fact name="loop.adapterReleases" /> releases and <Fact name="releases.react" /> React releases at the time of writing. That counts releases tested, not every combination.

## How do you add the state layer to an app?

In the example, the connection is two lines in the app and one for the agent's client:

```js
if (process.env.NODE_ENV !== 'production') rocketStateMcp.enable({ name: 'Orbit Supply' });
export const useShop = create()(devtools(zustandReporter({ identify: 'Shop' })(storeFunction)));
```

```bash
npm install rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

Codex, Cursor and any other MCP client start the same command. Then ask the agent what an interaction did to the state, and it can make the two calls above. The next step is the agent guide, [Give your agent your state](/agent/): the connection, the tools and what each event carries.

To see the loop on one cart, read [what happens when your AI coding agent can actually see your application state](/blog/when-your-ai-agent-can-see-application-state). For the idea behind the fourth layer, read [what runtime context is and why it matters](/blog/runtime-context-in-ai-coding). For the browser tools that sit beside it, read [beyond browser MCP: what happens behind the UI](/blog/beyond-browser-mcp). For an ordering bug taken to its root, read [from user interaction to root cause](/blog/from-user-interaction-to-root-cause).
