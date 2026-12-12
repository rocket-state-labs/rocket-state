---
title: Why Vibe-Coded Apps Become Harder to Maintain as They Grow
description: Duplicate state, hidden effects and missing tests make AI-built apps hard to change. One checkout bug, shown with real output, then the five-step repair.
date: 2026-12-11
author: rocket-state-team
topic: vibe-coding
keywords:
  - vibe coding maintainability
  - technical debt
  - app state
  - derived state
  - testing
  - MCP
  - Zustand
takeaways:
  - An app gets harder to maintain when no one can say which part owns each piece of information, whether a person or an AI typed the code.
  - A value you can work out from other state, such as an order total, is usually better computed when it is read than stored as a second copy that something must keep in step.
  - In our example a missing event told us something because we had mapped which store should have changed, so mapping ownership comes before reading any trace.
  - In our example every checkout test but one passed on the broken code, and the one that failed was the test that combined a quantity change with the total.
faq:
  - question: Is AI-generated code always harder to maintain?
    answer: No. The two sources we read tie the problem to process (review, tests, design decisions left to people), not to who typed the code. A human team in a hurry can build the same duplicates, and AI-written code that is reviewed, tested and given clear owners for its state can be as maintainable as any other.
  - question: Must an app switch state libraries to do this?
    answer: No. The Zustand stores above stay Zustand. The adapter reports them to the server without moving the state. Redux, MobX, Jotai and the others each have an adapter of their own, and the engine is a choice for an app that wants it.
  - question: Can the server change an app's state?
    answer: No. Every tool but two reads what the app reported; the other two, start_server and stop_server, start and stop the server's own listening. No tool writes to your app. A coding agent changes state the way a user does, by acting in the app.
order: 23
---

An app built by prompting an AI agent can work on the day it is made and still become hard to change as the prompts pile up, until one small edit breaks something somewhere else. This article explains why and shows a five-step repair on a small checkout. The example and its bug were written for this article, and every output is real.

The short answer: the app is hard to change when nobody can say which part owns each piece of information. State means the information an app remembers, such as the items in a cart. When the same fact is stored in two places, the two copies drift apart. The repair is to give each fact one owner, compute everything else from it, name each store of state so you can ask about it, and put a test on the behaviour. None of that depends on who wrote the code.

We build Rocket State, an open-source MCP server that lets a coding agent read what an app's state did (MCP is the protocol an agent uses to call outside tools).

## Why do vibe-coded apps get harder to maintain as they grow?

Vibe coding is a way of building software in which you describe what you want in plain language, an AI writes the code, and you steer with follow-up prompts, often without reading every line. Andrej Karpathy coined the term in February 2025, according to [Wikipedia's summary](https://en.wikipedia.org/wiki/Vibe_coding). Each prompt asks for one more feature, and the result is judged by whether the screen works.

That process has no step where anyone looks at the whole: a new feature is written next to the old ones so that it works now. Here are five patterns we look for. When one of them has already caused a bug, [the complete guide to debugging vibe-coded applications](/blog/debugging-vibe-coded-applications) covers how to find it; this article is about taking the pattern apart:

| Pattern | What it means | How it looks in a checkout |
| :-- | :-- | :-- |
| Tangled state | Several stores or components change the same thing | The cart and the checkout panel both hold amounts |
| Duplicate sources of truth | One fact is stored in two places | The total is stored beside the items it comes from |
| Implicit effects | Code that runs as a side effect of a change, with no name | A function copies the cart into the checkout panel |
| Hidden dependencies | One piece quietly relies on another's shape | That function relies on the item count, not the items |
| Missing tests | Nothing fails when a change breaks old behaviour | Quantities were added and no test asked for the total |

Two cautions. First, this is a problem of process, not of authorship. A team in a hurry can produce the same patterns by hand, and AI-generated code that is reviewed, tested and given a structure can be as maintainable as any other. [Addy Osmani's essay](https://addyo.substack.com/p/vibe-coding-is-not-an-excuse-for) argues for exactly that: review the code, test the critical paths, keep design decisions with people. Second, the evidence that this drift is common is thin. [Waseem and colleagues](https://arxiv.org/abs/2512.11922) describe a trade-off between fast generation and accumulated technical debt, but their paper is an experience report drawn from internal projects and industry reports, not a measurement. We do not claim how often this happens; we show one way it does, and how to take it apart.

## What does this look like in a real checkout?

Here is a small checkout that grew one prompt at a time: prompt 1 made the cart, 2 added a checkout panel with a total, 3 added gift wrap, 4 added quantities. That history is a hypothetical we wrote to make the example concrete. Prices are in cents; the products are an Orbit Supply helmet ($32.00) and mission patch ($4.50).

Each piece of state lives in a store, an object that holds it and tells the app when it changes. These are Zustand stores. Prompt 2 also added a listener, a function that runs every time the cart changes and copies numbers into the checkout panel. The lines that matter:

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/shop-before.mjs#copies

The full example is in the repository:

<RecipeSource path="blog/why-vibe-coded-apps-get-harder-to-maintain" />

Each piece is reasonable on its own. We ran a shopper through it and printed what the panel shows beside the total worked out by hand:

<<< @/.vitepress/theme/blog/articles/why-vibe-coded-apps-get-harder-to-maintain/captured/shopper-before.txt

The last row is wrong and nothing threw: the panel is <Fact name="drift.short" /> short. Here the cause is findable by reading because the file is short; in a real app the pieces sit in different files. The five steps below work at any size.

## Step 1: Who owns each piece of state?

Ownership means a single place where a fact is allowed to change. List every fact the checkout shows and ask of each: can it be worked out from something else? If yes, it is a copy, and a copy needs a reason to exist.

| Fact | Owner | Copies | What keeps the copy right |
| :-- | :-- | :-- | :-- |
| Items and quantities | `Cart.items` | none | n/a |
| Gift-wrap choice | `Checkout.giftWrap` | none | n/a |
| Subtotal | nobody: it is arithmetic on the items | `Checkout.subtotal` | the listener, only when the item count changes |
| Shipping | nobody: a constant, and whether there are items | `Checkout.shipping` | the listener |
| Total | nobody: items, shipping and gift wrap | `Checkout.total` | the listener and `setGiftWrap` |

You can make this table by reading the code, then check it against the running app. Asked for the whole state after the shopper's steps, the server returned this for the broken checkout (trimmed: it also lists each store's functions):

<<< @/.vitepress/theme/blog/articles/why-vibe-coded-apps-get-harder-to-maintain/captured/state-before.json

Three of the four fields in `Checkout` are copies. The server's `find_in_state` tool, called with `text: "total"` and `in: "keys"`, listed `Checkout.subtotal` and `Checkout.total` across all stores at once.

<BlogVisual id="drift.ownership" />

The rule to take away, whatever tools you use: store the inputs, compute the outputs.

## Step 2: How do you make each store visible to your agent?

The server reports only what has a label, as its troubleshooting page says, so each store gets a reporter, a small wrapper that sends the store's changes to the server under a name (the `identify: 'Checkout'` above). An adapter is the piece that connects one state library to the server without moving your state. The app turns reporting on once, in development only, and your agent's client starts the server:

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/main.mjs#enable

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

The names `cart/quantitySet` and `checkout/synced`, given to each write as the third argument of `set`, are what the server reports as the action. Name your writes: a name is how you and an agent find a change later.

With the `Checkout` store left unlabelled, `status` listed one label, <Fact name="drift.unlabelledLabels" />, and `get_state` for `Checkout` answered <Fact name="drift.unlabelledAnswer" />: the store where the total lives was invisible.

Values under keys such as `password` or `token` stay in the app, and reports go to <Fact name="drift.host" /> on your machine ([what never leaves the page](/agent/redaction)).

## Step 3: What does the evidence say about the stale total?

The loop is two calls around an action: `status` returns a cursor that marks now, the action happens in the app, and `wait_for_event` with that cursor returns what the action did. Our script, not a model, made these calls after the shopper had added two items and turned on gift wrap; then the shopper changed the helmets to 2.

The first call, `wait_for_event` with `detail: "changes"` and `settleMs: 300`, returned one event (ids and times trimmed):

<<< @/.vitepress/theme/blog/articles/why-vibe-coded-apps-get-harder-to-maintain/captured/wait-any.json

The question that matters: did `Checkout` change after the click? The same call with `label: "Checkout"`:

<<< @/.vitepress/theme/blog/articles/why-vibe-coded-apps-get-harder-to-maintain/captured/wait-checkout.json

<BlogVisual id="drift.silence" />

The app acted, and nothing was written to `Checkout`. We then read it: `get_state` for `Checkout` returned a `subtotal` of <Fact name="drift.checkoutSubtotal" /> and a `total` of <Fact name="drift.checkoutTotal" />, while the items now add up to <Fact name="drift.itemsSum" />. The hypothesis: the copy was not updated after a quantity change. The code confirms it. The listener returns early when `cartNow.items.length === cartBefore.items.length`, and a quantity change leaves the length alone.

An event is evidence: it says what changed and what did not, and the code says why. What carried the weight here was an event that did not happen, and that means something only because Step 1 told us the total should follow the items.

## Step 4: How do you remove the duplicate total and keep it removed?

Write the failing test first, so the repair has something to turn green. These tests use Node's built-in runner and a `totalShown` helper that both versions of the shop export. Each expected total is worked out on paper. The test that matters:

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/shop.test.mjs#quantity

Against the broken code:

<<< @/.vitepress/theme/blog/articles/why-vibe-coded-apps-get-harder-to-maintain/captured/tests-before.txt

<Fact name="drift.testsBeforePassed" /> of the <Fact name="drift.testsBeforeTotal" /> passed on the broken code. The one that fails covers two features together, quantities and the total: one way the missing-tests problem shows up is not no tests, but none on the combination.

The repair moves the arithmetic into one pure function, one that touches no store and gives the same answer for the same inputs, so it can be tested alone:

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/order-summary.mjs#file

The checkout store now keeps only what it owns, the gift-wrap choice, and the listener is deleted. The panel computes the summary whenever it reads:

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/shop-after.mjs#owned

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/shop-after.mjs#derived

With `SHOP=./shop-after.mjs node --test shop.test.mjs order-summary.test.mjs`, all <Fact name="drift.testsAfterPassed" /> tests passed: the <Fact name="drift.testsBeforeTotal" /> above and the ones that test `orderSummary` alone. The shopper's script now ends with the panel at <Fact name="drift.panelAfter" />, the same as the total by hand.

## Step 5: What does the same check show after the repair?

We ran the identical loop against the repaired checkout. It returned the same `cart/quantitySet` event and the same timed-out wait on `Checkout`, with the same `notMatching` line. The silence now means the opposite. `get_state` for `Checkout` shows only `giftWrap` and its function, and `find_in_state` for `total` returns `"matches": []`: there is no stored total left to go stale.

<BlogVisual id="drift.meaning" />

The identical empty answer meant a bug before the repair and correctness after it, and only the ownership table tells you which. Keep the table next to the code and update it when a prompt adds a field.

## Optional: how does the same fix look with Rocket State's own engine?

If you build on Rocket State's own engine, the derived value is a computed pod. A pod is a reactive value, a computed pod is a read-only one worked out from other pods and recalculated when an input changes ([derive state from other state](/learn/state/derive)), and a satellite is a function that re-runs when the pods it read change. We built the same checkout that way:

<<< @/../recipes/blog/why-vibe-coded-apps-get-harder-to-maintain/shop-pods.mjs#pods

The same quantity change returned <Fact name="drift.podEvents" /> events, in order. The write carried `"origin"` <Fact name="drift.podOrigin" /> (origin names the code that made a change) and changed <Fact name="drift.podPath" /> from <Fact name="drift.podBefore" /> to <Fact name="drift.podAfter" />. Then came <Fact name="drift.summaryType" />, `triggeredBy` <Fact name="drift.summaryTriggeredBy" /> (`triggeredBy` lists what woke a reaction), with `Summary.total` going from <Fact name="drift.summaryTotalBefore" /> to <Fact name="drift.summaryTotalAfter" />. Then the panel's satellite ran, triggered by <Fact name="drift.panelTriggeredBy" />.

The engine and an adapter do not report the same things: an adapter reports a store's state, each change, and the action name or origin where the library gives one, and the engine also reports an origin for every write you name and what woke each reaction. Both can report to one session.

## What does the server add to the habits?

Ownership tables, derived values and tests need no library, and they are the main work. What the server adds is what the app did while it ran, in order, which is most useful once an app has more flows than you can click through in a minute.

What this example covers:

- **One bug, written for this article**, shown with real output; how often agents or people write a stale copy is a separate question.
- **Events and tests together.** Events show what a click did and tests hold what the code should do.
- **Reporting runs in development**, stays on your machine and is off in a production build behind a build-time check ([out of your production build](/agent/production)).
- **Reported means labelled.** Adapters cover Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks; each names a little different things, so read the page for your library.

## What is the next step?

Pick the one store in your app that holds amounts, drafts or anything you total, and do Step 1 on paper before touching code. Then label it and run the loop once. To connect the library you already use, start from [every library your agent can read](/libraries/). To try the engine on one feature, use the [five-minute quickstart](/learn/quickstart). For the architecture to aim for, read [the best React architecture for vibe coding](/blog/react-architecture-for-vibe-coding); for building the next app so this does not repeat, read [how to build AI-friendly applications from day one](/blog/build-ai-friendly-applications-from-day-one).
