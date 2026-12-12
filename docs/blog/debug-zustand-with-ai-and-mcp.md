---
title: How to Debug Zustand State With AI and MCP
description: "Let a coding agent read your Zustand store: add one middleware, label the store, and see every write by name. A tested walkthrough with real output."
date: 2026-12-12
author: rocket-state-team
topic: integrations
keywords:
  - Zustand
  - MCP
  - AI debugging
  - coding agents
  - React
  - state management
takeaways:
  - "A coding agent can read a Zustand store without a screenshot: one middleware around the store's state function, one line that turns reporting on in development, and one MCP server command."
  - Each write arrives as an event under the store's label, carrying the name you gave set and every path it changed, before and after.
  - When two copies of a store share one label, the events show the write in one copy while the screen reads the other, and a warning in the page's console says two stores are reported under that label.
  - A Zustand action name is whatever you pass as the third argument of set; in this run a write given none had no action, and nothing was guessed.
  - Hook stores and vanilla stores are reported the same way, and a test written from the symptom is what proves the fix.
faq:
  - question: Does this change how my Zustand store works?
    answer: The reporter hands every write to the next set as it was given, the name included, and returns what it returned. It adds one listener of the store and, in every write, one more call and one small object. With no session on it reads nothing of the state and sends nothing.
  - question: Does it work with Zustand's persist middleware?
    answer: "Yes. Put the reporter inside persist. A hydration is then an event with origin: \"persist\", so a restored cart can be told from a write of your own."
  - question: Can the agent change my state through the MCP server?
    answer: No tool writes to your app. An agent changes state the way a user does, through the app.
order: 8
---

A shop's cart icon says 1 and its cart drawer says "Cart (0)", right after a customer added a fuel cell. Two parts of one page disagree about what is in the cart. The cart's contents are state: the information an app remembers, here kept in a Zustand store (a small library that holds state for React apps). A coding agent that only sees a screenshot has to guess which part is wrong.

You can let it read the state instead. You wrap the store's setup code in a middleware (a function that sits around it and sees each write), here called a reporter. The reporter sends every write to an MCP server, a small local program that exposes tools an agent can call, and no tool writes to your app. The calls return each write by name and what it changed. In this tutorial they show that the item landed in one store while the drawer read a second copy of it. We then fix it and prove the fix with a test.

## What do you need before you start?

You need a Zustand app, Node 18 or later, and a coding agent whose client can start an MCP server (Claude Code, Cursor, Codex and others).

Everything here ran on `rocket-state` <Fact name="zustandDebug.release" />, Zustand <Fact name="zustandDebug.zustand" />, React <Fact name="zustandDebug.react" /> and Node <Fact name="zustandDebug.node" />. Rocket State is a <Fact name="zustandDebug.releaseLabel" />: pin the version you install, and the [Zustand library guide](/libraries/zustand/) always shows the current API. The adapter is tested against <Fact name="releases.zustand" /> releases of Zustand, from the oldest release it supports. We build Rocket State.

## How do you let an agent read a Zustand store?

Put `zustandReporter()` around the function that makes your state, inside your other middlewares, and give it a label: the store's name in the tools. This is the hook store of the tutorial:

<<< @/../recipes/blog/debug-zustand-with-ai-and-mcp/stores.ts#hook

The full example is in the repository:

<RecipeSource path="blog/debug-zustand-with-ai-and-mcp" />

Turn reporting on once, in your app's entry, in development only. Until you do, the reporter sends nothing and reads nothing of your store:

<<< @/../recipes/blog/debug-zustand-with-ai-and-mcp/page-two-stores.ts#enable

Then give the agent the server. In Claude Code:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

The `--` separates Claude Code's options from the server command ([Claude Code's MCP documentation](https://code.claude.com/docs/en/mcp)). Cursor and Codex take the same command: [Run the server, connect your agent](/agent/connect#clients). The server listens on port <Fact name="mcp.port" /> of your own machine. It lists <Fact name="mcp.tools" /> tools: `start_server` and `stop_server` start and stop its listening, and every other one reads; none writes to your app.

<BlogVisual id="zustandDebug.flow" />

## Hook store or vanilla store: which one do you report?

Both, the same way. `create()` returns a hook with `getState`, `setState`, `getInitialState` and `subscribe` attached ([Zustand: create](https://zustand.docs.pmnd.rs/reference/apis/create)), and `createStore()` returns a vanilla store with the same methods ([Zustand: createStore](https://zustand.docs.pmnd.rs/reference/apis/create-store)). `zustandReporter()` goes around the state function of either, and in our run the server listed both with the source `zustand`.

The difference that matters in the bug below is how components read them. A component that calls the hook with a selector (a function that picks the value it needs) subscribes to the store; so does `useStore(store, selector)` for a vanilla store ([Zustand: useStore](https://zustand.docs.pmnd.rs/reference/hooks/use-store)). A new store is made every time `create()` or `createStore()` runs, which matters in the next section. A badge that calls `getState()` and never subscribes is a different fault, covered in [What Happens When Your AI Coding Agent Can Actually See Your Application State?](/blog/when-your-ai-agent-can-see-application-state)

## What is the bug?

The cart exists twice. The page's Add button and the header's count read the hook store `useCart`, made once when the module loads. The drawer reads a store from a provider (a React component that shares a value with everything under it), and the provider makes a new store of its own from the same factory:

<<< @/../recipes/blog/debug-zustand-with-ai-and-mcp/stores.ts#factory

<<< @/../recipes/blog/debug-zustand-with-ai-and-mcp/provider-two-stores.tsx#provider

We mounted the app in jsdom (a browser simulation for Node) under React <Fact name="zustandDebug.react" />, opened the drawer and clicked "Add a fuel cell" once. The page read: header count <code><Fact name="zustandDebug.badgeTwo" /></code>, drawer <code><Fact name="zustandDebug.drawerTwo" /></code>. A screenshot shows that. It does not say whether one store is wrong or two stores exist.

<BlogVisual id="zustandDebug.twoCarts" />

## What does a tool call return?

An agent works in two calls around every action: `status`, whose `cursor` marks now; then the action; then `wait_for_event` with that cursor. A browser tool or a person does the clicking. In this article a script made the clicks and the tool calls, with no model involved: the results are what the real server returned. With `detail: "changes"` each event lists the paths it changed with the value before and after, and `settleMs` makes the call return once the app has been quiet that long.

The first `status`, before any click, already had a line worth reading on the `Cart` label:

<<< @/.vitepress/theme/blog/articles/debug-zustand-with-ai-and-mcp/captured/status-cart-label.json

Something reported `Cart` a second time with the same content. After the click, `wait_for_event` returned:

<<< @/.vitepress/theme/blog/articles/debug-zustand-with-ai-and-mcp/captured/wait-click.json

`zustand/Cart` is the store under its label, `cart/add` is the name given to `set`, and `get_state` with `path: "Cart"` returned `items: ["fuel-cell"]`. The store the label shows holds the item. The drawer says 0. The state is right and the screen is not, so the next place to look is how the screen reads it.

<BlogVisual id="zustandDebug.console" />

## How do the event, the source and a test fit together?

Each answers one question, and the bug is settled when they agree.

| Evidence | What it says here | What the next piece settles |
| :-- | :-- | :-- |
| The event | A `cart/add` write reached a `Cart` store | Which store the drawer reads |
| The status line | `Cart` was reported twice with the same content | Where the second report came from |
| The page's console | <code><Fact name="zustandDebug.warning" /></code> | Which of the two the drawer reads |
| The source | `useCart` is made at load and `createCartStore()` is called again in the provider | Whether the drawer reads the provider's copy at runtime |
| The test | The store and the count say 1 and the drawer says 0 | Why (the source gives that) |

The server keeps one value per label and shows the store that changed last ([Stores, labels and reloads](/libraries/zustand/stores#made-again)), so the events came from the store the Add button writes to. The test, written from the symptom:

<<< @/../recipes/blog/debug-zustand-with-ai-and-mcp/drawer.spec.ts#test

It fails on the last assertion and passes the first two, the same finding as the event:

<<< @/.vitepress/theme/blog/articles/debug-zustand-with-ai-and-mcp/captured/test-two-stores.txt

## How do you fix it and check the fix?

Keep one store. The provider no longer makes one, and the drawer reads the store the Add button writes to:

<<< @/../recipes/blog/debug-zustand-with-ai-and-mcp/provider-one-store.tsx#fix

The same test passes, and the page reads count <code><Fact name="zustandDebug.badgeOne" /></code>, drawer <code><Fact name="zustandDebug.drawerOne" /></code>. We ran the whole scenario against both versions. The events were the same apart from ids, timings and cursors: the write was never wrong. What differed: the `unchangedRepeats` line is gone, `unchangedReportsNotStored` is <Fact name="zustandDebug.notStoredOne" /> where it was <Fact name="zustandDebug.notStoredTwo" />, and the console warning does not appear. The test and the screen prove the fix; the events show where the fault was not.

<BlogVisual id="zustandDebug.evidence" />

## Does a Zustand action name work like a Redux action?

A Zustand action name is only the third argument of `set`, as `devtools` reads it: the tools show it as `{ type: "cart/add" }`. A Redux action is a typed object that went through the reducers, and the Redux adapter reports it as the middleware saw it. A write given no name has no action. Zustand's docs say `devtools` labels such a write `anonymous` in the Redux DevTools extension ([Zustand: devtools](https://zustand.docs.pmnd.rs/reference/middlewares/devtools)); Rocket State's docs say the tools are never handed a guess.

We ran it. The store has `clear: () => set({ items: [] })`, with no name. Our script called it, and the server returned an event with no `action`:

<<< @/.vitepress/theme/blog/articles/debug-zustand-with-ai-and-mcp/captured/event-clear.json

So name the writes you will want to find: `wait_for_event` can filter by action. The reporter reads the name before `devtools` takes it, which is why it goes inside `devtools` ([Among your middlewares](/libraries/zustand/middlewares)). For Redux, see [How to Connect Redux to Claude Code, Cursor and Other AI Coding Agents](/blog/connect-redux-to-ai-coding-agents).

## What if no event arrives for a Zustand store?

For a missing connection, a filter that misses or a stopped server, start with `status` and [When something does not show up](/agent/troubleshooting). Two cases are specific to Zustand, and we ran both.

**The state was changed in place.** A `set` that pushes into the array and returns the same state object makes Zustand tell no listener (a function the store calls after a change), so there is no event and no render. In our run `wait_for_event` timed out with no events and `get_state` still showed the earlier items. The item appeared with the next write that made a new object, under that write's name. If a click leaves no event and the screen did not change, look for a mutation.

**You handed the store over with `reportZustandStore()`.** It takes a hook store or a vanilla store you cannot edit, and in our run both reported changes with no action, even when we passed a name to `setState`: a store tells its listeners that it changed, not who changed it. Use the middleware wherever your code makes the store.

## What does it report, and where does it fit best?

The reporter reports state and writes. It names no component, file or stack, and no event of the Zustand adapter carries an error: one thrown during a write reaches your app as it did before. A hydration of `persist` that failed sends nothing. Redaction goes by the name of a key: a value under a key such as `password` or one ending in `token` is replaced by `{ "__type": "Redacted" }` in the app before it is sent, so name secrets as secrets. The server keeps the latest <Fact name="mcp.eventLimit" /> events. Put the reporter behind the same `NODE_ENV` check as the session and a production build carries none of it ([Out of your production build](/libraries/zustand/setup#production)); a reporter left in ships, at most <Fact name="size.rocket-state/adapters/zustand" /> gzipped, and never starts a session.

An event says what happened; the line of code that caused it is still yours to read. Here the event showed the write landed and the status and console showed a second store; the source and the test found the line. The adapter fits best when an agent is doing the driving and needs to read what each click did instead of judging a screenshot. It works beside browser control and tests. For your own debugging, Zustand's `devtools` middleware with the Redux DevTools extension and a failing test stay as they are.

## What should you do next?

Add the middleware to one store you are debugging, turn reporting on in development, and ask your agent: "Add a fuel cell to the cart and tell me what that changed." Start from the [Zustand library guide](/libraries/zustand/). For the same workflow in an editor, see [How to Give Cursor Real-Time Visibility Into Your Application State](/blog/cursor-application-state-visibility); for keeping your library, [Keep Your State Library. Give Your AI Superpowers.](/blog/keep-your-state-library); for how Zustand compares with Rocket State's own engine, [Rocket State vs. Zustand: Performance, Developer Experience and AI Debugging](/blog/rocket-state-vs-zustand). The adapter costs at most <Fact name="size.rocket-state/adapters/zustand" /> gzipped in development.
