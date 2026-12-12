---
title: 'State Management in the AI Era: Why We Built Rocket State'
description: A coding agent can read all your code and still not see your app's state. Why we built Rocket State, with a cart you can run and the real events it returns.
date: 2026-12-12
author: rocket-state-team
topic: state-management
keywords:
  - state management
  - AI coding agents
  - MCP
  - React
  - observability
  - Rocket State
  - adapters
takeaways:
  - In our cart run, the screen showed a plausible $5.00 shipping fee at a $50 total, and neither the source code nor the screen said whether the rule or the display was at fault.
  - 'Reporting every state change as an event you can query answers that in two calls per action: one to mark now, one to read what changed since, with each value before and after.'
  - Rocket State's own engine adds who made a write and which change set off each reaction, because it already tracks who reads what; an adapter for a library such as Zustand reports the state and the action it names.
  - In our run, a component that read only the field it showed was rendered only when that field changed, and the same per-field bookkeeping lets an event name the exact path that woke a reaction.
  - "You do not have to adopt the engine to let an agent read your state: an adapter reports the store you already have."
faq:
  - question: Does the server show everything in an app, or only what is labelled?
    answer: Only what is labelled. A pod is reported when it has an identify label, a store when you connect it under a label, and an event when you call broadcast(). Nothing without a label is sent by default, and the mcp option's only list sends just the labels you name while its except list leaves out the ones you name.
  - question: Which agents and editors work with it?
    answer: Any client that speaks MCP can start npx rocket-state mcp. The documentation shows Claude Code, Cursor and Codex, and a client that connects by URL can use http://127.0.0.1:7717/mcp.
  - question: Which React versions does the engine support?
    answer: 16.8 through 19. The core never imports React and runs in Node scripts, workers and tests.
  - question: What does a production build carry?
    answer: "Rocket State ships as 0.1.0-alpha pre-releases, so pin the exact version you try. The reporting is for development: behind a build-time check, a production build carries none of it (see the section on what stays on your machine)."
order: 2
---

A coding agent is an AI program that reads and changes code for you. It can read every line of your app and still not know what the app is doing. It sees your source code and, if it drives a browser, the screen. It does not see your state: the information an app remembers while it runs, such as which items are in a cart and what the shipping fee is. When the fee on screen looks wrong, the source and the screen do not say which of three things failed: the click never reached the state, the state was changed to a wrong value, or the state is right and the screen did not show it.

We build Rocket State to take that guesswork away. Every change to state you give a label is reported as an event you or an agent can ask for: what changed, with each value before and after. If your state lives in a library such as Redux or Zustand, a small piece of code called an adapter reports it, and nothing has to be migrated. Rocket State's own engine adds more, which we show with a cart you can run. We build Rocket State, and every output below comes from a script in the repository that you can run yourself.

## What can a coding agent not see in your app?

Source code says what state could be, and the screen shows one rendering of it. Neither says what the state is now, or what changed it a moment ago.

Other tools narrow the gap from other sides, and we read each one's own page to say what it covers. [Chrome DevTools for agents](https://github.com/ChromeDevTools/chrome-devtools-mcp) lets a coding agent control and inspect a live Chrome: it records performance traces, analyzes network requests, takes screenshots and reads console messages. [React Developer Tools](https://react.dev/learn/react-developer-tools) lets a person inspect components, edit their props and state, and find performance problems. [Redux DevTools](https://github.com/reduxjs/redux-devtools) works as a browser extension, a standalone app or a React component, for Redux or any architecture that handles state changes. Each answers a real question. This essay is about a narrower one: what did that click do to the state, as data an agent can ask for?

## What does a tool call show when the screen looks fine?

It shows what changed and what set it off, which the screen cannot. Here is a small cart with a bug we wrote on purpose. The rule is that shipping is free from $50. The cart's state is a pod, Rocket State's reactive value; a computed pod is a pod worked out from other pods; a satellite is a function that re-runs when the pods it read change; the `identify` label names each so it can be reported.

<<< @/../recipes/blog/why-we-built-rocket-state/cart-buggy.ts#cart

Adding an item calls `cart$.items.push(item, origin('AddButton'))`. An origin is a name passed with a write that says where it came from. The full example is in the repository.

<RecipeSource path="blog/why-we-built-rocket-state" />

Reporting starts with one line in development: `rocketStateReduxDevTools.enable({ name: 'Orbit Supply', mcp: {} })`, behind a `process.env.NODE_ENV !== 'production'` check. The reading side is `npx rocket-state mcp`, a server that speaks MCP, the Model Context Protocol, an open standard for connecting AI applications to outside tools ([Run the server, connect your agent](/agent/connect)). It lists <Fact name="why.toolsInWords" /> tools, <Fact name="why.readOnlyTools" /> of them read-only.

To make this repeatable, a script of ours made every tool call below; no model was involved. It follows the loop an agent's client follows: call `status` and keep its `cursor`, which marks now; click; then call `wait_for_event` with that cursor. The script ran the cart in jsdom, a browser simulated in Node, and clicked "Add fuel cell" ($30) once to start the session and then "Add antenna" ($20). The screen after the second click read:

<<< @/.vitepress/theme/blog/articles/why-we-built-rocket-state/captured/screen-buggy.txt

<BlogVisual id="why.twoViews" />

Nothing looks broken, and the screen cannot say whether $5.00 is right. Our script's `wait_for_event` call, with `{"since": <cursor>, "detail": "changes", "settleMs": 200}`, returned these three events (reformatted onto fewer lines, nothing else changed):

<<< @/.vitepress/theme/blog/articles/why-we-built-rocket-state/captured/events-buggy.json

<BlogVisual id="why.chain" />

Read it in order. The click reached the state, under the name `AddButton` (the origin), and the cart holds two items. `Total` was recalculated from 30 to 50 because `Cart.items` changed; `triggeredBy` lists the pods a reaction had read that changed. The satellite `Shipping fee` ran because `Total` changed. Then nothing: there is no `pod/Shipping` event, so the satellite wrote a value that was already there. A call to `get_state` for `Total` and `Shipping` agrees: the total is 50 and the fee is still 5.

So the click reached the state, the screen faithfully shows the state, and the rule that decided the fee ran and kept $5. The fault is in that rule: `>` where `>=` was meant. The events do not name the line. They narrow the search from "somewhere" to "the code that reacts to `Total`", and the reader of the code does the rest. Had no event followed the click, the click would not have reached the reported state, unless it changed the state in place, the field is not observed, or another instance of the store took it ([When something does not show up](/agent/troubleshooting)).

We changed `>` to `>=` and ran the same two calls. The screen read `Total $50, shipping $0.00`, and the events gained a fourth, which is the provenance in full:

<<< @/.vitepress/theme/blog/articles/why-we-built-rocket-state/captured/events-fixed-last-two.json

<BlogVisual id="why.afterFix" />

Nobody passed an `origin()` for that last write: a write made inside a labelled satellite names the satellite by itself.

Two things to know. The first report of a label shows the whole label as the change, which is why the script clicked once before the second click: to read a clean before and after. And only what you label with `identify` is reported.

## Why did we build the engine around being observed?

We built the engine so that a write and a reaction already carry the facts an agent needs, instead of asking an outside tool to rebuild them. Two pieces make that possible.

The first is that every pod keeps its own list of readers. A write tells the readers of the pod that changed and of each object that contains it, and never the readers of untouched keys ([How it works](/learn/how-it-works#pod)). The engine therefore knows which pods a reaction read; `triggeredBy` is that knowledge written as paths such as `Cart.items`.

The second is that writes are calls: `.set()`, `.push()`, `.remove()`. A call tells the library exactly which field changed, and it can carry a name as its last argument, `origin('AddButton')` ([Name where a change came from](/learn/practice/origin)). In return, you write state with calls rather than assignment, and that is what lets each write say which field changed ([Trade-offs, and why we made them](/why/trade-offs#writes)).

An adapter sees a store from outside: it is handed what the store holds after each change, and the server works out what changed. What woke a reaction, as paths, and an origin for every write you name, are what the engine's own reports add ([What the engine adds for a Zustand app](/libraries/zustand/engine)).

## What does a component that reads one field look like?

A narrowly subscribed component reads only the field it shows, so React renders it only when that field changes. The per-field bookkeeping that lets an event name `Cart.items` is what makes this possible. We rendered the cart with three components, each wrapped in React's `<Profiler>`, and counted updates after each write. These are counts, not timings.

```tsx
const itemCount = usePodValue(() => cart$.items.get().length); // CartBadge
const total = usePodValue(total$); // TotalLabel
const coupon = usePodValue(cart$.coupon); // CouponField
```

<BlogVisual id="why.renderTree" />

| Write | `CartBadge` | `TotalLabel` | `CouponField` | `Shop` |
| :-- | --: | --: | --: | --: |
| after mount | <Fact name="why.countMountCartBadge" /> | <Fact name="why.countMountTotalLabel" /> | <Fact name="why.countMountCouponField" /> | <Fact name="why.countMountShop" /> |
| `addToCart` (fuel cell) | <Fact name="why.countFuelCartBadge" /> | <Fact name="why.countFuelTotalLabel" /> | <Fact name="why.countFuelCouponField" /> | <Fact name="why.countFuelShop" /> |
| `addToCart` (antenna) | <Fact name="why.countAntennaCartBadge" /> | <Fact name="why.countAntennaTotalLabel" /> | <Fact name="why.countAntennaCouponField" /> | <Fact name="why.countAntennaShop" /> |
| `applyCoupon('ORBIT10')` | <Fact name="why.countCouponCartBadge" /> | <Fact name="why.countCouponTotalLabel" /> | <Fact name="why.countCouponCouponField" /> | <Fact name="why.countCouponShop" /> |

Cumulative updates, with `Shop` counted by its own renders. Adding an item rendered the badge and the total and never the coupon field. Setting the coupon rendered only the coupon field. The parent rendered once. `TotalLabel` and `CouponField` read a pod directly, so no component writes a selector (a function that picks a field out of a store) for a field it shows, a `memo` or a dependency array; only `CartBadge` passes a small function, because it shows a derived value, the length ([Read state in a component](/learn/react/use-pod-value)). This is one small example.

<RecipeSource path="blog/why-we-built-rocket-state/narrow-subscription.tsx" />

Speed is a separate claim, and it is the project's own measurement. In the repository's benchmark, which builds the same table app in each library and times it in real Chrome, Rocket State has the lowest figure against all <Fact name="why.comparedLibraries" /> comparison libraries on <Fact name="bench.led.speed" /> of <Fact name="bench.tests.speed" /> speed tests and <Fact name="bench.led.memory" /> of <Fact name="bench.tests.memory" /> memory tests. Startup and size follow the bytes: Rocket State adds <AddedSize /> to the benchmark app, and its core is held to a limit of <Fact name="size.rocket-state" />. Those bytes are the engine: the per-field tracking this article shows, computed pods and the React bindings. These results come from the project's own benchmark, on one workload. The row-by-row comparison with the other libraries measured is in [the full benchmark](/blog/react-state-management-benchmark), and the methods are on [Speed, memory and startup](/why/speed).

## Do you have to move your state to get this?

No. Your state can stay in the library you chose, and an adapter reports it to the same server. Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState and XState Store, TanStack Query and React's own hooks each have one, and `reportStore()` takes any store with a `subscribe` and a `getSnapshot` ([Every library your agent can read](/libraries/)). An adapter is one call per store, behind a development check, and it loads none of the engine.

We ran the same two clicks on the same cart kept in a Zustand store with Zustand's reporter. This is the event for the second click:

<<< @/.vitepress/theme/blog/articles/why-we-built-rocket-state/captured/events-zustand.json

That answers "did the click reach the state, and what did it change", with the action name the store's `set` was given. Which button made the call, and the chain of reactions, come from the engine's own reports. The two report these things:

| What the server shows | Rocket State's own pods | An adapter |
| :-- | :-- | :-- |
| Which paths changed, with before and after | Yes | Yes, worked out by the server from what the store holds |
| The action that caused the change | A reducer pod's action, an async pod's status | Where the library names one (Redux, Zustand, MobX, Jotai, XState and others); Valtio, Recoil, Legend-State and `useState` list no action |
| Who made the write | An `origin()` you pass, or the labelled reaction that wrote | Where the library or React can say: a Zustand `persist` hydration or reset, the actor that sent an XState event, Legend-State's `sync` and `persist`, the component whose handler called a `useState` setter (React 19.1 and later, in development), a TanStack Query `setQueryData` |
| What woke a reaction, as paths | Yes, for labelled satellites, computed pods and hooks | Not part of what an adapter reports |

An app can use both in one session. We ran a Zustand cart with the shipping fee as a pod, a new feature added beside it, and one click wrote both. The server listed the two events in order:

<<< @/.vitepress/theme/blog/articles/why-we-built-rocket-state/captured/events-twoKinds.json

<BlogVisual id="why.twoKinds" />

The first came through an adapter and has an action; the second came from a pod and has an origin ([Turn a session on](/agent/session#alongside-pods)). Nothing had to be migrated first. The reasoning is in [Keep Your State Library. Give Your AI Superpowers.](/blog/keep-your-state-library)

Each adapter is run against every release of its library that can be installed, from the oldest it supports, and a daily check tests each new one: <Fact name="why.adapterReleases" /> releases, plus <Fact name="releases.react" /> of React.

## What stays on your machine, and what does the agent change?

Every tool but two reads what the app reported; `start_server` and `stop_server` start and stop the server's own listening. No tool writes to your app: an agent changes state the way a user does, through the app ([The loop and the tools](/agent/loop)). Listing the running server's tools showed the same split: the read tools carry a read-only mark, and the two that start and stop its listening do not.

Reports go to <Fact name="why.host" /> on your own machine unless you give another host, and only after you turn a session on. The value under a key such as `password` or `accessToken` is replaced in the app with `{ "__type": "Redacted" }` before it is sent. That works by the name of a key: a secret kept under another name, or inside a string such as a URL, is sent as it is. The agent tooling is for development: behind a build-time check such as `process.env.NODE_ENV !== 'production'`, a production build carries none of the session or its sender ([Out of your production build](/agent/production)). What a tool returns is read by the agent, so use synthetic data while you try it and check your client's data policy.

## Where does it fit best?

It fits best when the screen looks fine and the question is what the state did.

- **Bugs outside state.** A wrong network response, a layout problem or a slow page needs network traces, a browser tool or a profiler. State events sit beside those and replace none of them.
- **Tools you already use.** If you debug state with Redux DevTools or React Developer Tools, state events give your agent the same record as data it can ask for.
- **Pinning.** The first releases are pre-releases, and a new version may change the API until the first full release, so pin the exact version you try ([Trade-offs](/why/trade-offs#new)).
- **Choosing a library.** Adopting the engine is a separate step from letting an agent read your state; adapters let you take the second without the first.

## What can you take from this if you never use Rocket State?

Ask three questions in order whenever a screen looks wrong, with any tools. Did the click reach the state? What changed it, and from what value to what value? Does the screen read that state? The first needs a record of changes, the second needs values before and after, and only once both are answered is the third worth reading code for. In our cart the first two answers pointed at a rule, not at the screen. A log line, a Redux DevTools timeline or a debugger can answer them too; answer them separately before you change code.

[What Happens When Your AI Coding Agent Can Actually See Your Application State?](/blog/when-your-ai-agent-can-see-application-state) walks the complete loop on a demo app, from the first call to the regression test.

## How do you try it?

Build something small, then connect your agent. The [engine quickstart](/learn/quickstart) builds a todo list in six small files and ends with the line that turns on reporting. Then add the server to your client. In Claude Code:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and other MCP clients use the same command ([Run the server, connect your agent](/agent/connect)). The [agent guide](/agent/) covers the rest. If your state is already in another library, start from your library's page in [Every library your agent can read](/libraries/) and keep your code as it is.
