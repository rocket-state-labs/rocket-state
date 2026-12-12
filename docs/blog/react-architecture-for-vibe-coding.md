---
title: The Best React Architecture for Vibe Coding
description: 'A recommended React architecture for apps built with an AI agent: feature folders, one owner per piece of state, server data kept apart. With tested code.'
date: 2026-12-11
author: rocket-state-team
topic: vibe-coding
keywords:
  - vibe coding
  - React architecture
  - state management
  - feature folders
  - server state
  - MCP
  - testing
  - AI coding agents
takeaways:
  - "Our recommended structure for an app built with an agent keeps each feature in its own folder, with one module that is allowed to write that feature's state."
  - Data a server owns and data only your app knows are different kinds of state, so keep them in different places and store only ids where one refers to the other.
  - A value that can be calculated, such as a cart total, should be calculated from its sources every time, never stored a second time.
  - Naming every piece of state and every write lets an agent read what a click did, in development only, with values under key names such as token kept in the app.
  - We have not measured whether this structure makes any agent more reliable; it is a recommendation with a worked, tested example, not a universal best.
faq:
  - question: Do I have to use Rocket State's pods to follow this architecture?
    answer: No. The folder layout, single owner, server state kept apart, derived values and parsed boundaries are independent of the library. The Zustand and TanStack Query version above follows the same rules, and its stores report to the same server through adapters.
  - question: Where does state that belongs to one component go?
    answer: Keep it in the component. The engine's usePod() makes a pod owned by one component, and React's own useState is fine too. Move state into a feature module only when other components need it.
  - question: Can the cart survive a page reload?
    answer: "A pod can be kept in storage with persist() from rocket-state, as in pod(value, { persist: persist('cart') }). We did not run it in this slice, so check the persistence page before adding it."
order: 24
---

This is our recommendation for how to structure a React app built with an AI coding agent, not a universal best. Vibe coding means describing an app to an AI model in plain language and accepting the code it writes, often without reading every line, so the shape of the project decides what the next prompt can safely change. The shape we recommend: one folder per feature; each piece of state (the information an app remembers, such as a cart or a signed-in user) changed only by code in its own folder; data from a server kept apart from data only the app has; values you can calculate never stored a second time; data checked once where it enters; and every piece of state named, so you can read what happened. A small app is fine on React's own `useState`. [Why vibe-coded apps become harder to maintain as they grow](/blog/why-vibe-coded-apps-get-harder-to-maintain) shows what goes wrong without this.

We build Rocket State, an open-source MCP server that lets a coding agent read an app's state (MCP is the protocol an agent uses to call outside tools) and a state engine for React. The worked slice below uses that engine, so read it as a demonstration from the team that made it. A second version with Zustand and TanStack Query follows, so you can take the shape without the engine. If you are new to code, the headings, the rules table and "When is this the wrong choice?" carry the argument; the code blocks are for engineers and can be skipped.

Four words appear in the code, so here they are in plain terms. A **pod** is a reactive value: a box holding a piece of state that tells whatever read it when it changes. A **satellite** (the React component `Satellite`) shows a pod's value and re-renders only itself when the pod changes. An **origin** is a label you pass with a write that says which function made it. In an event, **`triggeredBy`** lists the pods whose change woke a reaction.

## What counts as architecture here, and why would it matter to an agent?

Architecture, in this article, is three decisions: where each piece of state lives, who may write it, and how data enters and leaves the app. The term "vibe coding" is Andrej Karpathy's, from February 2025, [according to Wikipedia](https://en.wikipedia.org/wiki/Vibe_coding).

Why would that matter to an agent? Addy Osmani wrote that [AI handles simple tasks well and then falls off a cliff](https://addyosmani.com/blog/how-good-is-ai-at-coding-react-really/) as complexity rises, and his summary names state management and design taste among the places it breaks. We have not measured any agent on this structure. Our reasoning is plainer: an agent edits what it can see, so a layout where a change to the cart stays inside the cart's folder makes each change smaller and easier to review.

## Which rules make up the architecture?

Seven rules, each tied to a file in the slice that follows.

| Rule | What it prevents | Where it is in the slice |
| :-- | :-- | :-- |
| One folder per feature | A change in one feature reaching into another | `catalog/`, `cart/`, `checkout/`, `session/` |
| One owner per piece of state | Writes from anywhere in the app | `cart/state.ts` exports a read-only view and three actions |
| Server data apart from app data | Stale copies and two sources of truth | `catalog/state.ts`; cart lines hold ids only |
| Derive, do not store | Totals and counts that drift | `itemCount$`, `cartTotalInCents$` |
| Check data where it enters | A response trusted without a look | `parseProducts` |
| Actions you can test without a browser | Logic only reachable by clicking | `shop.spec.ts` |
| Name state, in development only | Invisible state, secrets in logs | `identify`, `origin`, `devtools.ts` |

<BlogVisual id="arch.owners" />

The fourth rule is React's own advice. The React docs say that [state should not contain redundant or duplicated information](https://react.dev/learn/choosing-the-state-structure), and that anything you can calculate while rendering should not be put in state.

## Why keep server state apart from app state?

Server state is data the server owns and your app holds a copy of. TanStack Query's overview describes it as [persisted remotely, with shared ownership, and able to go stale in your app](https://tanstack.com/query/latest/docs/framework/react/overview). App state, such as the cart, is the opposite: only the app knows it.

A common mistake is to copy a fetched list into a store and edit it there, so two places claim to be the list. In the slice the cart holds a product id and a quantity and nothing else. Names and prices stay in the catalog, and the total looks them up. In a test, when a price changed on the server, the total followed with nothing else to update.

<BlogVisual id="arch.kinds" />

The catalog is an async pod: a pod that follows one async function, such as a request. It gives `data`, `error`, `isLoading` and `isReady` as read-only pods, and only the newest request may write. It is one request slot, not a cache with keys. For deduplication, refetching and a cache shared by key, [the docs say to run a data-fetching library beside it](/why/trade-offs#requests). The alternative section below does that.

## What does the slice look like with pods?

It has a catalog of products from a server, a cart, a total that depends on both, and a session. A computed pod is a pod worked out from other pods. The code ran on rocket-state <Fact name="arch.release" /> and React <Fact name="arch.react" />. These are the essential lines; the full example is in the repository.

<RecipeSource path="blog/react-architecture-for-vibe-coding" />

```bash
npm install rocket-state react react-dom
```

```text
src/
  catalog/    state.ts  ProductList.tsx      server state; shows products, knows nothing of the cart
  cart/       state.ts  CartBadge.tsx  CartPanel.tsx   app state; its only writers are its actions
  checkout/   state.ts  CartTotal.tsx       derived from cart and catalog
  session/    state.ts                      who is signed in
  screens/    Shop.tsx                      wires the features together, holds no state
  devtools.ts  main.tsx
```

The catalog turns the server's answer into typed values in one place. TypeScript types are erased when the app runs, and fetch's `response.json()` is typed as anything at all, so only a function that checks the shape protects the rest of the app:

<<< @/../recipes/blog/react-architecture-for-vibe-coding/src/catalog/state.ts#boundary

The cart owns its pod privately and exports a read-only view. `addToCart` is one of three actions (the others change a quantity and empty the cart) and the only way in:

<<< @/../recipes/blog/react-architecture-for-vibe-coding/src/cart/state.ts#owner

A value derived from two features lives in a third module, so catalog and cart never import each other:

<<< @/../recipes/blog/react-architecture-for-vibe-coding/src/checkout/state.ts#derived

Components read through `Satellite`. The badge below re-renders only its number. A `Shop` screen is the one place that knows every feature: it renders the product list, badge, cart panel and total, and passes `addToCart` to the product list as a prop.

<<< @/../recipes/blog/react-architecture-for-vibe-coding/src/cart/CartBadge.tsx#badge

The entry switches reporting on first, behind a development check; in a Vite app the check is `import.meta.env.DEV`, [as the docs show](/agent/production#production). Our runs also passed a port so they would not meet a server you already have; `mcp: {}` is enough on its own.

<<< @/../recipes/blog/react-architecture-for-vibe-coding/src/devtools.ts#enable

Every file of the slice, the `.tsx` files and the tests included, is type-checked with `strict`, as every recipe in the repository is.

## How do you test an action?

Test the state without a browser. Pods are plain JavaScript values, and `restorePods()` puts every pod that was written back to its starting value, so each test starts clean. This file uses Node's built-in runner, so it needs no extra install; these are some of its tests:

<<< @/../recipes/blog/react-architecture-for-vibe-coding/tests/shop.spec.ts#actions

<<< @/../recipes/blog/react-architecture-for-vibe-coding/tests/shop.spec.ts#price

<<< @/../recipes/blog/react-architecture-for-vibe-coding/tests/shop.spec.ts#readonly

Run with Node's own runner and a loader for TypeScript (we ran `node --import ./register.mjs --test tests/shop.spec.ts`), <Fact name="arch.passed" /> of the <Fact name="arch.tests" /> tests passed. The [testing page](/learn/practice/testing) shows the same pattern in Vitest and Jest.

## What does an agent read from this slice?

An agent reads a click's effect as events, not as a screenshot. Connect your agent once with `claude mcp add rocket-state -- npx rocket-state mcp` ([other clients](/agent/connect#clients)) and run the app. The loop the server describes is three steps: call `status`, which returns a cursor that marks now; act in the app; call `wait_for_event` with that cursor.

Nobody ran a model for this article. A script made the tool calls, against the real server and the real slice rendered in jsdom (a simulated browser in Node), with a real click on the Add button. The products request is answered by a stub after 400 milliseconds. Fields `id` and `msSinceSessionStart` are left out below. First, the catalog request: two events, `loading` and `success`, under the label `asyncPod/Catalog`.

<<< @/.vitepress/theme/blog/articles/react-architecture-for-vibe-coding/captured/catalog-events.json

Then the second click on "Add" for the fuel cell. One write, then everything it woke, in order:

<<< @/.vitepress/theme/blog/articles/react-architecture-for-vibe-coding/captured/second-add.json

<BlogVisual id="arch.console" />

Read it top to bottom. `pod/Cart` says which function wrote (`cart/addToCart`) and what changed (`quantity` from 1 to 2). The two computed pods say they were recalculated because `Cart.lines` changed, with the values before and after. The two `Satellite/` events are the badge and the total on screen, each woken by one computed pod. (A lower-case `satellite/<name>` is a different thing: the `satellite()` function, which re-runs outside React.) If the state is right and the screen is wrong, [the docs say the fault is in rendering](/agent/troubleshooting#rendering). The first report of a label changes the whole label, so a clean before and after needs a second action; that is why this is the second click.

<BlogVisual id="arch.click" />

Server state and app state fail separately, and the labels show it. In a run where our stub answered 503, `Catalog.error` held <Fact name="arch.failError" /> and `isReady` stayed <Fact name="arch.failReady" />. The `status` call's `errorEvents` stayed at <Fact name="arch.failErrorEvents" />, because a failed request is state in the async pod, not something that threw. The `Cart` label was absent from `get_state` in that run, because a pod is reported at its first write.

## How are secrets and production kept out?

Reporting is on in development only and keeps values under keys such as `password` and `token` in the app. We signed a user in with the made-up token `demo-token-123`. `get_state` returned `"accessToken"` as <Fact name="arch.accessToken" />, and `find_in_state` for the token's text returned no matches. The match is by key name (`/token$/` is on [the default list](/agent/redaction#defaultredactedkeys)); a secret kept under another name, or inside a string, is sent unless you name its key in `redact`.

For production, put `enable()` behind a check your bundler settles at build time. We bundled the slice's entry with esbuild three ways. The minified production bundle contained no bridge, no sender and no `127.0.0.1`. The unminified production bundle left the call inside an `if (false)` block, so minify before you judge a bundle. The pod labels stay in production: a few bytes each, which nothing reads.

Ownership is enforced, not only suggested. A file that tries to write the cart or the total from outside fails to compile:

<<< @/.vitepress/theme/blog/articles/react-architecture-for-vibe-coding/captured/negative-tsc.txt

At run time the view has no `set` method at all, and assigning to it throws; the last tests above check both.

## Which components render when the cart changes?

In this run, only the pieces that read what changed rendered. We rendered the real components in jsdom under React's `act`, with React's `Profiler` around each, and counted commits (counts only, no timings):

<BlogVisual id="arch.renders" />

In this run the product list did not render in any of the steps. Signing in, which is another feature's state, rendered none of the four.

## What if you already use Zustand and TanStack Query?

Keep them and keep the shape. [Zustand describes itself](https://zustand.docs.pmnd.rs/learn/getting-started/introduction) as a small, fast and scalable state manager with a hook-based API and no provider. TanStack Query, per its overview, [makes fetching, caching, synchronizing and updating server state easier](https://tanstack.com/query/latest/docs/framework/react/overview), and it caches, deduplicates requests and refreshes stale data, which an async pod does not.

The cart goes in a Zustand store, with a reporter inside its `devtools` middleware. Middleware is a function wrapped around a store's setup to add behaviour, and the reporter tells the session about each write. The derived values are plain functions of the two sources. The full example is in the repository, in the recipe's `alt/` folder.

<<< @/../recipes/blog/react-architecture-for-vibe-coding/alt/cart.ts#store

<<< @/../recipes/blog/react-architecture-for-vibe-coding/alt/catalog.ts#query

Here there are no pods, so the session starts with `rocketStateMcp.enable()`, and an adapter (a small piece of code that reports one library's store to the server) is one call per store. We ran it against the same server. The event shape is the same, but not the things it reports:

| What the agent reads | The pod version | The Zustand and TanStack Query version |
| :-- | :-- | :-- |
| Which function wrote the cart | `origin: "cart/addToCart"` | `action: { "type": "cart/addToCart" }`, the name given to `set` ([documented here](/libraries/zustand/what-the-agent-reads)) |
| What a write woke up | Computed pods and satellites, each with `triggeredBy` | No reaction events in this run: a store's write is one event |
| A derived total or count | Its own events, with before and after | None: it is a plain function, so it has no events |
| A server request | `asyncPod/Catalog` with `status` and `args` | `tanstackQuery/Queries ["products"]` with `added`, `fetch` and `success`, and the query's `state` |

Neither column is better for everyone. The pods give the agent more to read about causes. Adapters leave your state where it is: [the libraries directory](/libraries/) lists each one, and [Zustand](/libraries/zustand/setup) and [TanStack Query](/libraries/tanstack-query/setup) have pages of their own.

## How do you make your agent keep to it?

Write the rules down where the agent reads them. [AGENTS.md is a plain Markdown file](https://agents.md) that many coding tools read for a project's conventions. A section like this one is enough for the slice (replace the names with your own):

```md
## State rules
- Each feature lives in src/<feature>/. Its state is in state.ts, which imports no component.
- Only a feature's own state.ts writes its state. It exports a read-only view and its actions.
- Data from a server stays in an async pod or a query. Other state refers to it by id.
- A value that can be calculated is a computed pod or a function. Never store a copy.
- Data from outside the app is parsed in one function where it enters.
- Every pod has identify. Every write passes origin('<feature>/<action>').
- Tests call restorePods() in afterEach.
- enable() runs behind a development check. Secrets sit under keys the redact list names.
```

`npx rocket-state skills` also writes two skills for agents into your project and offers to add a section to AGENTS.md, [as documented](/agent/connect#skills). For the same ideas as a checklist, see [how to build AI-friendly applications from day one](/blog/build-ai-friendly-applications-from-day-one).

## When is this the wrong choice?

- **Your app is small.** React's own tools, lifting state up, context and reducers, [cover many small apps](https://react.dev/learn/managing-state). Move out of them when sharing becomes painful; [React Context vs. external state management](/blog/react-context-vs-external-state-management) covers when.
- **Your app renders on a server.** A pod created at module level exists once per server process, so request-specific data must not be written to it. [The server rendering page](/learn/react/server-rendering#shared) shows the per-request pattern. The slice here assumes a client-rendered app.
- **You need a mature cache.** Use TanStack Query or a similar library for server state, as above.
- **You need a stable API today.** The engine is in alpha (`0.1.0-alpha`), and [until the first full release a new version may change the API](/why/trade-offs#new). Pin the exact version you try.
- **You expect observability to prevent bugs.** It shows what happened. Tests, review and a browser tool still do their own jobs.

## What should you do next?

Build the engine's own five-minute example, a todo list with a derived count and a side effect, in [the quickstart](/learn/quickstart). Then move one feature of your own into a folder shaped like `cart/`, and give your agent the rules above.
