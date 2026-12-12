---
title: How to Give AI Visibility Into MobX, Jotai and Valtio Apps
description: The same wishlist in MobX, Jotai and Valtio, the same five clicks, and the real events a coding agent reads from each. One adapter call per store.
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - MobX
  - Jotai
  - Valtio
  - MCP
  - coding agents
  - app state
  - adapters
  - observability
takeaways:
  - 'MobX, Jotai and Valtio draw the line around a change differently, so the event differs: MobX names the action, Jotai names the write to an atom, Valtio names neither.'
  - One adapter call per store lets an agent read your existing MobX, Jotai or Valtio state without a migration, and the same two tool calls read all three.
  - Each wishlist has one write that made no event, a Set changed in place, and in each the fix was to make that write one the library watches.
  - MobX and Valtio carried the unannounced write into the next event, while Jotai, where the store is told atom by atom, still showed the old Set after a later change.
faq:
  - question: Do you have to migrate your MobX, Jotai or Valtio state to Rocket State's own engine?
    answer: No. The adapters read the store you already have, and none of them loads the engine. An app that also uses Rocket State's own state reports both into one session, and the engine's events then carry more, such as the origin of a write.
  - question: Can an agent read two of these libraries in one app?
    answer: 'Yes. Each store reports under a label of its own into the one session, and the agent reads them with the same tools. Give each store its own label: of two stores under one label the server shows the one that changed last.'
  - question: Does the agent need to be told to use the server?
    answer: "The server sends its own instructions to every client that connects, and each tool describes itself, so a prompt can be short. The project also ships two skills, installed with npx rocket-state skills (to .claude/skills unless --dir names another folder): rocket-state-mcp teaches the loop, and rocket-state teaches the engine's rules for apps that use pods."
  - question: Does this work with MobX-State-Tree or mobx-keystone?
    answer: Not through the MobX adapter, which reads MobX's own observables. The docs describe reporting such a tree with reportStore(), using the library's snapshot and its action listener.
order: 33
---

An app remembers things: what is in a shopping cart, whether a menu is open. That information is called state, and a state library is the code that holds it. A coding agent that drives your app sees the screen. It does not see what a click did to the state. The Rocket State MCP server closes that gap (MCP is the protocol a coding agent uses to call outside tools). For MobX, Jotai and Valtio you add one call per store, called an adapter, and keep the library you have.

The three libraries disagree about what counts as a change, so an agent reads three slightly different things. This article builds the same wishlist in each, runs the same five user actions, and shows the real events that came back. We build Rocket State, and a script of ours, not a model, made every tool call you see.

## What does "a change" mean in MobX, Jotai and Valtio?

In each library a "change" means something slightly different, so the agent reads slightly different things. MobX tracks properties you mark as observable, and expects every change to be made in an action, a function that changes state. By default it warns about a change to observed state made outside one, and its `enforceActions` setting changes that: [MobX actions](https://mobx.js.org/actions.html). Jotai's unit of state is an atom, and its documentation says an atom is a config that holds no value: the value lives in a store ([Jotai atoms](https://jotai.org/docs/core/atom)). Valtio's unit is a proxy, an object you write to like any other. Its documentation says changes made in one tick of the event loop are batched into one notification, and that objects wrapped in `ref` are not tracked ([Valtio proxy](https://valtio.dev/docs/api/basic/proxy)).

An adapter has to work inside those answers. This is what each hands the agent, from the adapter pages for [MobX](/libraries/mobx/), [Jotai](/libraries/jotai/) and [Valtio](/libraries/valtio/):

| | MobX (observable) | Jotai (atom) | Valtio (proxy) |
| :-- | :-- | :-- | :-- |
| What you hand the adapter | The store instance | The store, and the atoms you name | The proxy |
| One event is | One outermost action | One atom that changed | One turn of mutations |
| The event names the action | Yes, with its arguments | Yes, for atoms you name or label | No |
| Derived values | Those you list in `computeds` | An atom you name, like any other | Getters, as their values |

<BlogVisual id="wishlist.lines" />

None of the three reports an `origin`, the name of the code that made a write, because none of the libraries says where a write came from. Rocket State's own engine does report one, which is one reason an adapter and the engine do not report the same things.

## What is the example, and how do you read it?

The example is a wishlist, built three times, with the same five user actions: add a fuel cell, add an antenna, remove the fuel cell, mark the antenna as seen, add a heat shield. Each store holds a list of `items`, a count derived from it, and a `seen` set. The `seen` set is there on purpose: it is the write that makes no event.

Our script made the calls the server tells an agent to make. It called `status`, whose cursor marks "now"; then, after each action, `wait_for_event` with that cursor and `detail: "changes"`, which returns each change with its value before and after. An event's `type` is the library and the label you gave the store. We ran rocket-state <Fact name="wishlist.release" /> with mobx <Fact name="wishlist.mobx" />, jotai <Fact name="wishlist.jotai" /> and valtio <Fact name="wishlist.valtio" /> on Node <Fact name="wishlist.node" />. The full example is in the repository:

<RecipeSource path="blog/mobx-jotai-valtio-ai-visibility" />

```bash
npm install rocket-state mobx jotai valtio
claude mcp add rocket-state -- npx rocket-state mcp
```

## How does an agent read a MobX store?

MobX is the one of the three that names the cause: the event carries the action and its arguments. `reportMobxObservable()` takes the store instance, and `computeds: ['count']` adds the derived `count` beside the data. The essential lines of `wishlist-mobx.mjs`:

<<< @/../recipes/blog/mobx-jotai-valtio-ai-visibility/wishlist-mobx.mjs#observable

<<< @/../recipes/blog/mobx-jotai-valtio-ai-visibility/wishlist-mobx.mjs#report

The field `seen = new Set()` is left out of that list, on purpose. Removing the fuel cell returned this event (trimmed to the fields that matter):

<<< @/.vitepress/theme/blog/articles/mobx-jotai-valtio-ai-visibility/captured/remove-mobx.json

The action is MobX's own name for it, and an item taken out has a `before` and no `after`. The adapter also reports flows step by step, the reaction a write came through, and the reaction that threw while MobX only printed it: [flows and reactions](/libraries/mobx/flows-and-reactions).

## How does an agent read Jotai atoms?

Jotai is the one where you name what the agent sees. Jotai's store has three methods, `get`, `set` and `sub`, and none lists the atoms it holds ([Jotai store](https://jotai.org/docs/core/store)). The adapter's documentation draws the consequence: it reads only the atoms you hand it, under labels you choose, and an atom listed in `actions` names the writes made through it. The essential lines of `wishlist-jotai.mjs`:

<<< @/../recipes/blog/mobx-jotai-valtio-ai-visibility/wishlist-jotai.mjs#report

Removing the fuel cell changed <Fact name="wishlist.removeJotaiWords" /> atoms, so it came back as <Fact name="wishlist.removeJotaiWords" /> events with the same action:

<<< @/.vitepress/theme/blog/articles/mobx-jotai-valtio-ai-visibility/captured/remove-jotai.json

<BlogVisual id="wishlist.console" />

One write, every atom it changed, each as its own event. Reporting an atom also mounts it, as a component that uses it would, so call the report where the session is turned on, in development: [mounting](/libraries/jotai/mounting). A change made after an `await` inside a write, or by an atom's `onMount`, carries no action: [the write that made a change](/libraries/jotai/actions).

## How does an agent read a Valtio proxy?

Valtio is the one that says nothing about intent. You write to the proxy like an object, and the adapter's documentation says Valtio does not say which code wrote, so the event has no action. The essential lines of `wishlist-valtio.mjs`:

<<< @/../recipes/blog/mobx-jotai-valtio-ai-visibility/wishlist-valtio.mjs#proxy

The same removal:

<<< @/.vitepress/theme/blog/articles/mobx-jotai-valtio-ai-visibility/captured/remove-valtio.json

There is no `action` key. The paths and values say what happened, and the place to look is the code that writes `Wishlist.items`. When you want it to know the intent as well, call [`broadcast()`](/agent/broadcast) beside the write. It changes no state and arrives in the list next to the change it announces. The getter arrived in the same event as the change that moved it, because the adapter reports once per turn of mutations: [mutations, turns and changes](/libraries/valtio/what-the-agent-reads).

## What do the three read, side by side?

For the same click the same two calls return events of the same shape, `<library>/<label>`, with paths and before and after values worked out by the server. What differs is what rides along.

| The click: remove the fuel cell | Events returned | Action named | Derived count |
| :-- | :-- | :-- | :-- |
| MobX | <Fact name="wishlist.removeMobx" /> | `remove`, with `["fuel-cell"]` | Same event, because you listed it |
| Jotai | <Fact name="wishlist.removeJotai" /> | `Remove`, with `["fuel-cell"]`, on both | A second event, because you named the atom |
| Valtio | <Fact name="wishlist.removeValtio" /> | none | Same event, as the getter's value |

Over the whole script the server held <Fact name="wishlist.heldMobx" /> events for MobX, <Fact name="wishlist.heldJotai" /> for Jotai (three first reports, then two per action that wrote) and <Fact name="wishlist.heldValtio" /> for Valtio (a first report, then one per turn). MobX and Valtio draw the line around the store, Jotai around each atom.

<BlogVisual id="wishlist.clicks" />

## What happens when a library does not announce a write?

An agent sees it as a click with no event. We built one into each wishlist: `seen`, a `Set` changed in place. In MobX it is a field never made observable. In Jotai it is a value changed without going through the store. In Valtio it is a `Set` of the language: the adapter's documentation says Valtio keeps it as it keeps a `ref()` and announces no change inside it ([getters, refs, Maps and Sets](/libraries/valtio/values)).

After "the user opens the antenna page" our script waited <Fact name="wishlist.quietWaitMs" /> milliseconds for an event, and in all three runs the answer was the same shape (this one is MobX's):

<<< @/.vitepress/theme/blog/articles/mobx-jotai-valtio-ai-visibility/captured/quiet-mobx.json

<BlogVisual id="wishlist.quiet" />

The timeout is the evidence, and the state shows the gap. In the same run we read what each app really held, from inside it: `seen` held `antenna` in all three. The script's `get_state` still showed an empty `Set`. Then the user added a heat shield, and the three libraries parted:

- **MobX and Valtio carried it in.** The next event of the same label held the hidden change as one more path: `Wishlist.seen` from an empty `Set` to a `Set` of `antenna`, beside the heat shield.
- **Jotai did not.** `Seen` is its own atom, and nothing wrote it. Its event count stayed at <Fact name="wishlist.seenEventsJotai" /> and `get_state` still returned an empty `Set` after the heat shield, while the app held `antenna`.

So in MobX and Valtio the `seen` the agent reads is late. In Jotai it stayed wrong until that atom was written. The fix is to make the write one the library watches, and we ran each: `seen: observable` in MobX, `store.set(seenAtom, new Set([...store.get(seenAtom), id]))` in Jotai, and `proxySet()` from `valtio/utils` in Valtio. After each, the click made its own event with the `Set` before and after. In the MobX run that event has no action name, because `markSeen` is not declared an action there; the adapter's documentation says a write outside any action is reported with none.

When a click returns no event, `status` and the troubleshooting page list the general causes: [when something does not show up](/agent/troubleshooting). The ones specific to these three are the field MobX does not observe, the atom Jotai was never told about or you did not name, and the plain `Set` Valtio does not track.

## What does each adapter read, and what does it leave to you?

- **The action or the paths, not an origin.** None of the three says which code made a write; the action name (MobX, Jotai) or the paths (Valtio) are what the agent searches your code for.
- **Jotai reads the atoms you name, and mounts them.** An atom you name is read, and reporting it runs its `onMount` now.
- **MobX action names need a development build of MobX.** A production build has no spy, so a report left in would carry no action names.
- **It is for development.** Reports go to your own machine, and a build that puts the call behind `process.env.NODE_ENV !== 'production'` carries none of the package. Values under keys such as `password` and `token` are redacted in the app before they are sent, by the name of the key and nothing else: [what never leaves the page](/agent/redaction).
- **Every release is tested on its own.** The repository's record lists <Fact name="releases.mobx" /> releases of MobX, <Fact name="releases.jotai" /> of Jotai and <Fact name="releases.valtio" /> of Valtio, each run against its adapter's tests, from the oldest release the adapter supports: [how a release is tested](/why/adapter-compatibility).
- **The adapters are small.** The Jotai adapter imports nothing of Jotai; the MobX and Valtio adapters import a few functions of the copy your app already has. Their gzip limits are <Fact name="size.rocket-state/adapters/mobx" />, <Fact name="size.rocket-state/adapters/jotai" /> and <Fact name="size.rocket-state/adapters/valtio" />, with the session's switch at <Fact name="size.rocket-state/adapters" />.

## When does this pay off most?

State events pay off when an agent drives the app and the screen cannot say what the store did. When the cause is in one place, a thrown error already comes with a stack the agent reads, a wrong value in a pure function is found by reading it or by a test, and a test would also catch the quiet `seen` write once someone suspects it. The server works beside a browser tool, the network panel and a debugger, and it clicks nothing: the agent changes state the way a user does, through the app.

If your app keeps state in other libraries too, read [keep your state library and give your AI superpowers](/blog/keep-your-state-library). For Zustand, see [how to debug Zustand state with AI and MCP](/blog/debug-zustand-with-ai-and-mcp). For another library with fine-grained observables, see [Rocket State against Legend-State](/blog/rocket-state-vs-legend-state). For how each release is tested, see [how we test every state library release, and what it proves](/blog/how-we-test-every-state-library-release).

## How do you run it yourself?

Put the three store files and `run.mjs` in one folder, connect your agent with the `claude mcp add` line above ([other clients](/agent/connect)), and run `node run.mjs mobx` (or `jotai`, or `valtio`). The script acts like a user, one step every three seconds, so an agent has time to read between steps. Ask it: "What did the wishlist do after each step? Did anything change without an event?" It should find the fourth step silent. We ran `run.mjs` as its own process against the real server for all three, and each ended by itself.

The next action is to pick your library in the [libraries directory](/libraries/) and follow its setup page: [MobX](/libraries/mobx/setup), [Jotai](/libraries/jotai/setup) or [Valtio](/libraries/valtio/setup). Each has a page where the real library and the real adapter run in the browser, so you can press the buttons and read what your agent would.
