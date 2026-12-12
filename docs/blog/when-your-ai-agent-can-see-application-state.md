---
title: What Changes When an AI Agent Can See Your App State
description: 'One cart badge stuck at 0, and one loop: act, read the state event, find whether the store or the screen is wrong, fix, test. Real output, step by step.'
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - AI coding agents
  - application state
  - MCP
  - debugging
  - Zustand
  - React
  - regression tests
takeaways:
  - An agent that reads only code and the screen has to guess whether a wrong display comes from wrong data or from a component that did not update; a state event narrows it to one of the two.
  - 'The loop has four steps: act, observe the state change, form a hypothesis, verify. Two server calls bracket the action: status for a cursor, wait_for_event for what came after.'
  - In the Orbit Supply cart, the click put the item in the store and the badge still read 0, so the fault was in the component, not the data; the fix and a test followed from that one event.
  - "In our run, a click that wrote nothing gave an empty answer, which pointed at the button's handler; the server's troubleshooting page lists the other causes to rule out first."
  - No tool writes to your app, and the server runs in development on your machine, so it works beside browser tools, tests and your own reading of the code.
faq:
  - question: Do you have to use Zustand?
    answer: No. The shop uses Zustand because it is common, and the loop is the same for Redux, MobX, Jotai and the others. An adapter reports each library's changes to the same server with the same tools, though what is reported differs by library, so read the page for yours.
  - question: Does the agent need to be told to use these tools?
    answer: The tools describe themselves to every client that connects, and the loop is in their descriptions. The project also installs two skills with npx rocket-state skills. One teaches the loop and how to connect a store, and the other teaches Rocket State's own engine.
  - question: Can the agent change your state through the server?
    answer: No. No tool writes to your app. Six read what the app reported, and two start and stop the server's own listening. An agent changes state the way a user does, through the app.
  - question: "What if your state is in Rocket State's own pods rather than a library?"
    answer: 'Pods report too, with the origin of each write and what each reaction woke. That is the engine adding to what an adapter reports, and it is optional: nothing here needs a migration.'
order: 4
---

When a screen looks wrong, there are two possible faults. The data behind it can be wrong, or the data can be right and the display did not follow it. An AI coding agent, a program that reads your code and runs commands for you, cannot tell which, because it cannot see state: the information an app remembers, such as which items are in a cart. This article shows what changes when it can. A small shop's cart badge stays at 0 after "Add to cart". One event, a short record of one change to the state, shows the data was right and the badge was wrong. Then the loop runs to the end: act in the app, observe, form a hypothesis, fix, and verify with a test. The same loop adds a feature.

We build Rocket State, the open-source project whose server produced every result below. The server speaks MCP (the Model Context Protocol, the standard way an agent calls outside tools). The shop is modelled on the one the project's [agent page](/agent/) replays, built for this article and run again.

**What is real here.** Our script made the tool calls, over standard input and output to the real server, as an agent's client does, and what follows each call is exactly what the server returned. Our script also made the click, in jsdom (a DOM for Node), standing in for the browser an agent would drive. Every result is the server's, so the run repeats exactly. The sentences that read the results are ours.

## What does a coding agent see in your running app today?

An agent that drives your app in a browser sees the page, the console and the network. Browser tools differ in what they document beyond that, and [beyond browser MCP](/blog/beyond-browser-mcp) reads their documentation page by page. What this article adds is the layer under the page: what each click did to the app's state, in order, with the value before and after.

## What is the loop, and which calls run it?

The loop is four steps, and two calls to the server bracket the action:

| Step | What happens | Call |
| :-- | :-- | :-- |
| Act | Mark "now", then do what the user did | `status`, which returns a `cursor` that marks now; then a click |
| Observe | Read what the state did since that moment | `wait_for_event` with the cursor and `detail: "changes"`: each change with its value before and after |
| Hypothesize | Decide where the fault is | Read the event; `get_state` or `get_event` for more |
| Verify | Change the code, then prove it | A test, then the same click and the same event |

<BlogVisual id="see.loop" />

`wait_for_event` returns the moment the first event arrives, or, with `settleMs`, once the app has been quiet that long, so a click, its request and the answer come back in one call. It says so when nothing came, so nothing sleeps for a fixed time. No tool writes to your app: a click is how state changes. The tools are described in [The loop and the tools](/agent/loop).

## What does the shop look like?

The shop keeps its state in one Zustand store (Zustand is a library that holds an app's state). The store is wrapped in a reporter, Rocket State's middleware (a wrapper around the store) that sends each write to the server under a label, here `Cart`. The line that matters is the reporter around the store:

<<< @/../recipes/blog/when-your-ai-agent-can-see-application-state/app-before/cart.ts#store

The last argument of `set`, `'addItem'`, names the write; the server shows it as the event's action. The page has a button that adds a fuel cell, a badge that shows the count, and a total. The badge is the bug:

<<< @/../recipes/blog/when-your-ai-agent-can-see-application-state/app-before/Shop.tsx#badge

The app turns the session on in development only, and the agent's client starts the server (`claude mcp add rocket-state -- npx rocket-state mcp` for Claude Code):

```ts
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

The full example is in the repository: the shop in each version we ran, its regression tests, and the script that played the agent's side (`docs/scripts/blog-captures/when-your-ai-agent-can-see-application-state.mjs`).

<RecipeSource path="blog/when-your-ai-agent-can-see-application-state" />

The [connect page](/agent/connect) has the setup for Cursor, Codex and other clients.

## What does the loop look like when the badge stays at 0?

The question we start from: "The cart badge stays at 0 after Add to cart. Why?"

### Step 1, act: where is "now"?

The first call is `status`. It says whether the app is connected and which labels it reports, and returns the cursor. Trimmed to the fields that matter:

<<< @/.vitepress/theme/blog/articles/when-your-ai-agent-can-see-application-state/captured/status-bug.json

`eventsHeld` is already <Fact name="see.eventsHeld" /> before any click. That one event is the store's first report, sent when the app started, which carries the whole starting state. Then our script clicked "Add to cart". Read from the page after the click, the screen says: badge <Fact name="see.badgeAfter" />, total <Fact name="see.totalAfter" />.

### Step 2, observe: what did the click do to the state?

<<< @/.vitepress/theme/blog/articles/when-your-ai-agent-can-see-application-state/captured/wait-bug.json

That is `wait_for_event` with the cursor, `detail: "changes"` and `settleMs: 300`, so it returned once the app had been quiet for 300 milliseconds. The event says three things the screen did not. The click reached the store, under the label `Cart`. The write was named `addItem`. And it changed one path, `Cart.items[0]`, which had no value before and now holds the fuel cell: a missing side means the thing did not exist.

<BlogVisual id="see.storeAndScreen" />

### Step 3, hypothesize: is the store wrong, or is the screen?

Our reading of the event:

- The store is right: the item is in `Cart.items`. So the fault is not in `addItem`, the click or the store.
- The screen is half right: the total updated to <Fact name="see.totalAfter" />, and the badge did not. Both read the same store, so something is different about how the badge reads it.

That narrows the search from the whole app to one component. The server's own guidance says the same: if the state is right and the screen is not, the fault is in rendering.

### Step 4, inspect the code: why did the badge not move?

With one component to read, the file settles it. `CartBadge` reads `useCart.getState().items.length` while rendering. `getState()` returns the cart as it is at that moment and does not subscribe, so the badge is drawn once and not again. `Total` and the button use the hook with a selector (a small function that picks one piece of the state and re-renders the component when that piece changes). The fix is one line:

<<< @/../recipes/blog/when-your-ai-agent-can-see-application-state/app-fixed/Shop.tsx#fix

### Step 5, verify: a test first, then the same click

We wrote a regression test before trusting the fix: render the page, click the button as a user would, read the badge.

<<< @/../recipes/blog/when-your-ai-agent-can-see-application-state/app-before/cart.spec.tsx#click

Against the code before the fix, it fails, which proves it catches the bug:

<<< @/.vitepress/theme/blog/articles/when-your-ai-agent-can-see-application-state/captured/test-before.txt

After the one-line fix, it passes (<Fact name="see.fixedPass" />, <Fact name="see.fixedFail" />). We then repeated the loop on the fixed page. The event is the same, with the same `addItem` and the same `Cart.items[0]`, and the screen now reads badge <Fact name="see.fixedBadge" />, total <Fact name="see.fixedTotal" />. The state did not change; the display now follows it. Both checks matter: the test keeps the bug from coming back, and the unchanged event shows the fix touched the display and nothing about the data.

<BlogVisual id="see.redGreen" />

## How do you tell a wrong store from a wrong screen?

Read what followed the action. The same symptom, a number on screen that is wrong, leaves one of three traces, and each points to a different place to look. Each row below is a run we made:

| What the server returned | What the screen showed | What it means | Where to look |
| :-- | :-- | :-- | :-- |
| One `addItem` event put the item in `Cart.items[0]` | badge <Fact name="see.badgeAfter" />, total <Fact name="see.totalAfter" /> | The store is right and the display is wrong | The component that reads the state |
| Two clicks gave two `addItem` events; the second has no `changes` | badge <Fact name="see.storeBadge" />, total <Fact name="see.storeTotal" /> | The store is wrong and the screen shows it faithfully | The action that wrote the state |
| `events: []`, `timedOut: true` | badge <Fact name="see.buttonBadge" />, total <Fact name="see.buttonTotal" /> | The click did not reach the reported state | The handler wired to the button |

<BlogVisual id="see.places" />

Row two is a second change to the shop: `addItem` was written `set(() => ({ items: [line] }), ...)`, which replaces the list where it should append. Two clicks should give a badge of 2. The second event is a named write that changed nothing, which Zustand's reporter still shows as an event with no `changes`, so the screen and the store agree on the wrong number. Row three is a third change: the button's handler was written `onClick={() => addItem}`, which names the function and never calls it. That run used the same calls with a two-second `timeoutMs`, and `status` afterwards showed `eventsHeld` at <Fact name="see.buttonEventsHeld" /> (again, the first report), `errorEvents` at <Fact name="see.buttonErrorEvents" /> and `connected` at <Fact name="see.buttonConnected" />: nothing was written after the app started.

An empty answer is evidence, not proof. Zustand has its own ways to be silent: a `set` that returns the very state it was given makes Zustand tell no listener, so no event follows, and a write with no name reports its changes but no action. The rest of the list, from filters that hid the event to a second copy of the store, is on [When something does not show up](/agent/troubleshooting). `status` tells which of those can be ruled out.

## Does the same loop build a feature?

Yes, with the order changed: we write first, then act and read. The request is "Add a coupon field. ORBIT10 takes 10% off." We added two lines to the store, with a name for the write so it can be found:

<<< @/../recipes/blog/when-your-ai-agent-can-see-application-state/app-feature/cart.ts#coupon

We added a form and a total that takes 10% off when the coupon is `ORBIT10`. Then our script did what a user would, with one fuel cell already in the cart: `status` for a cursor, type `ORBIT10`, click Apply, and wait for that write only, with the filter `action: "coupon/"`:

<<< @/.vitepress/theme/blog/articles/when-your-ai-agent-can-see-application-state/captured/wait-feature.json

The event shows the coupon went in as `ORBIT10` and nothing else changed: the cart's items are not in the list. Page reads: total <Fact name="see.featureBefore" /> before the click, <Fact name="see.featureAfter" /> after. The total is not stored in the state, since the page computes it from the items and the coupon, so the event shows the input and the screen shows the result. Both are needed. Two regression tests we wrote, one for the badge and one for the discount, pass.

<BlogVisual id="see.feature" />

## Where does a state event fit best?

A state event answers questions about order and values in state. A thrown error, a broken layout, a disabled button, a failed request and a wrong value in a plain function are read where they show: the stack, the page, the network log and a unit test.

- **A thrown error.** The stack and the console line already name the file.
- **A broken layout, a disabled button, a failed request.** The page, a snapshot and the network log hold the answer.
- **A wrong value in a plain function.** A unit test finds it faster than a session.

A test written once the cause is suspected also catches the bug above. What the event adds is the step before the suspicion: it narrows the cause when reading the code leaves several candidates.

## What does it cover?

- **It reads state, and a browser tool or a person drives the app.** The server does not click, take screenshots or read the DOM, so it sits beside the tool that does.
- **It reads what you connect.** A store reports under a label and through its adapter (a small piece of code that lets the server read one library's store). Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks have adapters, and each reports what its library names.
- **Rocket State's own engine adds more.** Its pods (the engine's own units of state) report the origin you give a write and what woke each reaction. An adapter reports an origin where its library names one, and no reaction, since a store of another library has none.
- **It is for development.** Reporting goes to <Fact name="see.host" />, which is your own machine, and keeps values under keys such as `password` and `token` in the app. With the session behind a build-time check, nothing reports in a production build. The server keeps events in memory only, and shows one app at a time.
- **Local does not mean private from your model.** What the server returns goes to the agent that asked, and from there to whatever model provider that agent uses. Use synthetic data in development.
- **Pin the version.** Rocket State is a pre-release until its first full release, and its API can still change between versions.
- **The demo is scripted, so it repeats exactly.** In a real app the event list is longer, and the filters (`label`, `action`, `path`, `source`) keep it short; the loop is the same.

## How do you try it yourself?

Run the three steps on a real store: install `rocket-state`, give the store a label with its adapter, turn reporting on behind a development check, and add the server to your agent. Then ask it something the screen cannot answer: "Add a fuel cell to the cart and tell me what that changed." The [agent guide](/agent/) has the setup, the tools and a replay of a shop like this one, captured from the real server and played back on the page. Each library has its own page under [every library your agent can read](/libraries/).

For the argument behind this loop, read [the missing feedback loop in AI-assisted software engineering](/blog/missing-feedback-loop-in-ai-assisted-engineering). For a Claude Code setup from scratch, read [how to debug React with Claude Code and MCP](/blog/debug-react-with-claude-code-and-mcp). For the same method on a larger checkout with several stores, read [from user interaction to root cause](/blog/from-user-interaction-to-root-cause).
