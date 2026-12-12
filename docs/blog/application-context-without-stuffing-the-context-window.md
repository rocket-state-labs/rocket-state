---
title: Give AI Coding Agents App Context Without the Bloat
description: Ask for one path or one event. Real MCP replies from a demo app show an unfiltered call many times the size of a filtered one. Characters, not tokens.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - AI coding agents
  - context window
  - MCP
  - app state
  - event filters
  - Zustand
  - cost
takeaways:
  - Everything a tool returns is added to an agent's context, so the cheapest state query is the one that names the path, the event or the value it wants.
  - In one demo app the unfiltered event call returned more than ten times the characters of the filtered one, and a whole label's state more than ten times one exact path (characters, not tokens).
  - The server bounds every reply and says what it cut; the cut keeps the first items of each list, so ask for the path you need.
  - In our run, a noisy store filled the server's event buffer until the click's event was gone, so leave noise out in the app with except, not only in the query.
  - Sizes are counted in characters of the reply text, which is what the client receives.
faq:
  - question: Can a client keep replies small for every call?
    answer: "The four tools that return state or events (get_state, list_events, get_event and wait_for_event) take maxChars, from 2,000 to 60,000 characters. The limit is set per call, and the server's default of 24,000 characters applies to each of those calls that does not ask for another."
  - question: Do the filters work with Redux or MobX, not only Zustand?
    answer: The source, label and except filters work on every event, and the path filter works on every event that changed something, whichever library reported it. The action filter needs an action name, which Redux, MobX, Jotai, XState, XState Store, TanStack Query and React's reducer hooks provide, and Zustand when set is given a name; Valtio, Recoil, Legend-State and useState do not.
  - question: Does reporting filter out secrets too?
    answer: 'Values under keys such as password and token are replaced in the app by { "__type": "Redacted" } before they are sent. In the demo, user.accessToken arrived that way. The guard goes by the name of a key, so name secrets as secrets.'
order: 18
---

An AI coding agent's context window is the text it can hold in view at once, and everything a tool returns is added to it. If the agent reads your app's state (the information the app remembers: a cart, a signed-in user, a list of products) by asking for all of it, most of what comes back is about something else. The fix is to ask narrow questions: read one path, wait for one event, search for one value.

In a small demo shop, the same question took <Fact name="context.waitAll" /> characters of reply from an unfiltered event call and <Fact name="context.waitLabel" /> from a filtered one. Reading the shop's state took <Fact name="context.stateShop" /> characters for one label and <Fact name="context.stateCart" /> for the exact path. These are characters of JSON, counted as the client receives them.

We build Rocket State, the open-source MCP server (MCP is the protocol a coding agent uses to call outside tools) that produced these replies. The replies below come from our own demo app.

## Why does the size of a tool reply matter to an agent?

A tool reply is text the agent has to read, and a long one costs money, attention and sometimes the reply itself. [Claude Code's documentation](https://code.claude.com/docs/en/mcp) says it shows a warning when an MCP tool output exceeds 10,000 tokens, and that the default maximum is 25,000 tokens, adjustable with the `MAX_MCP_OUTPUT_TOKENS` environment variable. A result over the limit is saved to a file, and the conversation gets a message naming the file instead. The same page says a text result over 50,000 characters is saved to a file whatever its token count, unless the tool declares its own limit. Other clients set their own limits. A reply moved to a file is not gone, but the agent must open the file to learn what your state holds.

Rocket State's server sets a cap of its own. Every result that returns state or events must fit `maxChars`, which defaults to <Fact name="context.defaultMaxChars" /> characters, and the server cuts long lists, wide objects and long strings at every level. The cap bounds the worst case; asking for the right path keeps the reply on the part that matters.

## What did we measure, and how?

We counted the characters of each reply, which is the text an MCP client receives. The question was the one a coding agent asks after a click: "The user added `sku-0007` to the cart. What changed, and is the total right?" Every call in this article was made by a script of ours over the server's real protocol, the way a client makes them.

The demo is a Zustand store (Zustand is a React state library; this one runs without React), labelled `Shop`, with 400 products, 60 past orders, a user with a token and a cart. A second store, `Clock`, writes every 50 milliseconds. All data is synthetic. The label is the name under which the server reports a store, and the reporter is the small piece of code that connects a store to the server. The lines that matter:

<<< @/../recipes/blog/application-context-without-stuffing-the-context-window/shop.ts#shop

The full example is in the repository. To try it, connect your client with `claude mcp add rocket-state -- npx rocket-state mcp` (other clients: the [connect guide](/agent/connect)), start the demo and ask your agent the question above.

<RecipeSource path="blog/application-context-without-stuffing-the-context-window" />

Each size is the length of the reply text, which the server writes as JSON with one space of indent. The sizes come from one run; a reply that carries the clock's ticks changes by a few characters from run to run, as the ticks' values do. For scale only: the demo's whole state, written as the same JSON, is <Fact name="context.wholeState" /> characters. The server never returns it whole, and no table or chart below counts it as a reply.

## How do you read state without reading all of it?

Name the path, and use `depth` for a map when you do not know the path yet. These are the `get_state` and `find_in_state` calls we made, and the size of each reply:

| What is asked                                                | Reply, in characters                     |
| :----------------------------------------------------------- | ---------------------------------------: |
| `get_state`, `path: "Shop"`                                  | <Fact name="context.stateShop" />        |
| `get_state`, no arguments                                    | <Fact name="context.stateAll" />         |
| `get_state`, `path: "Shop", maxChars: 2000`                  | <Fact name="context.stateShopSmall" />   |
| `find_in_state`, `text: "sku-0007"`                          | <Fact name="context.findEverywhere" />   |
| `get_state`, `path: "Shop", depth: 1`                        | <Fact name="context.stateShopDepth1" />  |
| `get_state`, `path: "Shop.cart"`                             | <Fact name="context.stateCart" />        |
| `get_state`, `paths: ["Shop.cart.items", "Shop.cart.total"]` | <Fact name="context.statePaths" />       |
| `find_in_state`, `text: "sku-0007", path: "Shop.cart"`       | <Fact name="context.findInCart" />       |

<BlogVisual id="context.sizes" />

Two rows deserve a second look. With no arguments, the server bounds the answer to <Fact name="context.stateAll" /> characters: the first items of each list (a list is cut at <Fact name="context.listItems" /> items). That bounds the reply; the cart is a small part of it, so a path or `paths` names it directly. And `path: "Shop"` is larger, because a path is read <Fact name="context.defaultDepth" /> levels deep by default: naming a big label is not narrow.

A `depth: 1` call is the cheap way to learn the shape of a label. Its reply, in <Fact name="context.stateShopDepth1" /> characters, is a map:

<<< @/.vitepress/theme/blog/articles/application-context-without-stuffing-the-context-window/captured/state-depth1.json

If only a value is known, `find_in_state` finds where it lives: `sku-0007` is in three places, the catalog, an old order and the cart, and with `path: "Shop.cart"` it is one. The exact read then costs <Fact name="context.statePaths" /> characters:

<<< @/.vitepress/theme/blog/articles/application-context-without-stuffing-the-context-window/captured/state-paths.json

One call may read up to <Fact name="context.mostPaths" /> paths.

## How do you read changes without reading every event?

Wait for the event you expect, and say which store or path it belongs to. An event is one report from the server that a store changed. The loop the server describes to every client is two calls: `status`, which returns a cursor (a bookmark that marks now), then `wait_for_event` with that cursor after the click.

Without filters, `wait_for_event` returned the first page of events after the cursor: <Fact name="context.pageSize" /> events and <Fact name="context.waitAll" /> characters. <Fact name="context.clockTicks" /> of them were `Clock` ticks, because the clock changes every 50 milliseconds, and the page ended with `hasMore: true`. The click was number <Fact name="context.clickPosition" />. With a filter, the reply is the one event, in <Fact name="context.waitLabel" /> characters:

<<< @/.vitepress/theme/blog/articles/application-context-without-stuffing-the-context-window/captured/event-filtered.json

<BlogVisual id="context.console" />

That reply answers the question: the click reached the store, the item is in, and the total went from 0 to 55, the price of `sku-0007`. With `detail: "changes"`, we got these same <Fact name="context.waitLabel" /> characters three ways: `except: { label: "Clock" }`, `label: "Shop"` and `path: "Shop.cart"` (a path filter takes any event that changed something at, below or above that path). Use `except` when one store is the noise, `label` when you know the store, and `path` when you know the part.

The sizes of the event calls:

| What is asked                                                            | Reply, in characters                   |
| :----------------------------------------------------------------------- | -------------------------------------: |
| `get_event` of the click, `include: "value"`                             | <Fact name="context.eventWithValue" /> |
| `wait_for_event`, no filter, `detail: "changes"`                         | <Fact name="context.waitAll" />        |
| the same, with `label: "Shop"`                                           | <Fact name="context.waitLabel" />      |
| the same, `path: "Shop.cart"`, `detail` left at its default (paths only) | <Fact name="context.waitPathOnly" />   |

<BlogVisual id="context.twenty" />

`detail: "changes"` costs <Fact name="context.detailCost" /> characters more than the default here, because it adds each value before and after, and it saves a second call to `get_event`. `get_event` with `include: "value"` returns the whole value the label held after the event, nearly all of the shop again: ask for it only when the whole value is the question.

The `action` filter can narrow further (`action: "cart/"` takes the cart's writes), but it reads an action's name. Zustand has one only when you pass a name to `set`, as the demo does; Redux, MobX, Jotai, XState, XState Store, TanStack Query and React's reducer hooks name theirs; Valtio, Recoil, Legend-State and `useState` do not. `label` and `path` work for all of them.

## Can you keep noise out before it reaches the server?

Yes, and sometimes you must. The server keeps the latest <Fact name="mcp.eventLimit" /> events, so a store that writes constantly pushes older events out, including the one you wanted.

We ran the shop for <Fact name="context.ranSeconds" /> seconds after a single click, in two sessions. In the first, the clock reported normally. The server held <Fact name="context.noisyHeld" /> events and let <Fact name="context.noisyDropped" /> go over its limit, and a `list_events` for the `Shop` label after the click returned no events and this note:

<<< @/.vitepress/theme/blog/articles/application-context-without-stuffing-the-context-window/captured/noisy-shop-events.json

In the second, the app turned the session on with `except: ['Clock']`. The server held <Fact name="context.exceptHeld" /> events, and the same query returned the click. The setting goes in the app:

```js
rocketStateMcp.enable({ name: 'Orbit Supply', except: ['Clock'] });
```

<BlogVisual id="context.buffer" />

What `except` leaves out does not leave the page: the values of a left-out label are never sent. The names you list are part of the session, and `status` shows them (`notReporting`). What it spends and what it buys: whatever you filtered out cannot be read through the server, and the noise never reaches it. Rocket State's Zustand pages also suggest splitting what the agent does not need into a store of its own and leaving it out.

## What does the server cut for you, and how does it say so?

The server cuts a reply to size and says what it cut, so a cut reply is a map, and the next call reads the part you need. Lists show their first items, objects their first <Fact name="context.objectKeys" /> keys and strings their first <Fact name="context.textCharacters" /> characters, each with a count of what is left. If a reply does not fit `maxChars`, the server makes it again, one level shallower, and says so.

A call can lower the limit for itself. `get_state` of `Shop` with `maxChars: 2000` returned <Fact name="context.stateShopSmall" /> characters, <Fact name="context.shallowDepth" /> levels deep, with this note:

<<< @/.vitepress/theme/blog/articles/application-context-without-stuffing-the-context-window/captured/shallower.json

The note says how to read on: ask for the part you need, such as `Shop.products[7]`. Following it, the next call reads that part. When even two levels do not fit, the reply is an outline of every label (each label's source, kind, size and first keys). `maxChars` takes values from <Fact name="context.smallestMaxChars" /> to <Fact name="context.largestMaxChars" />. For Claude Code, whose page names a 50,000-character threshold for text results unless the tool declares its own limit: the four tools that take `maxChars` declare <Fact name="context.largestMaxChars" /> characters in the list of tools, so the largest value a call can ask for is within what they declare.

## How do you measure tokens for your own case?

These sizes are characters of the reply text. A character count is not a token count: [Anthropic's token-counting page](https://platform.claude.com/docs/en/build-with-claude/token-counting) says its counts are estimates, and that newer Claude models use a tokenizer that produces about 30 percent more tokens for the same text than earlier ones, so a ratio of characters is not a ratio of cost.

For this app and this question, the reply that answered it was <Fact name="context.waitLabel" /> characters, against <Fact name="context.waitAll" /> for the unfiltered call. To measure your own case, count the reply text with your model's token counter (Anthropic's endpoint is free and rate limited) or read your client's usage report. A narrow query names the part you need, so know the path or the label first.

## When is a full snapshot the right call?

Read wide when you do not yet know where to look, and narrow once you do. A `get_state` with `depth: 1` is the right first look, and a whole read of a small store is fine. Read the whole value after an event when the whole value is the question, such as what a store held after a hydration.

<BlogVisual id="context.whichCall" />

This fits best when the question is about what the app's state did. If the answer is on the screen, in a thrown error or in one failing test, that source answers first, and a state of a few hundred characters has nothing to narrow. An adapter (the piece that reports another library's store) reports the state a store holds and the action where the library names one; rendering is read in the page.

## How do you put it to work?

Give every store a label, turn the session on in development only, and use `status`, then `wait_for_event` with a `label` or `path`, then `get_state` with `paths`. The server describes this loop to every client that connects. `npx rocket-state skills` installs two skills: `rocket-state-mcp` teaches this loop, and `rocket-state` teaches the engine for apps that use pods. For every tool, argument and filter, read the [agent tool reference](/reference/mcp#tools), and for the loop, [the loop and the tools](/agent/loop).

For what runtime context is and is not, read [what runtime context in AI coding is](/blog/runtime-context-in-ai-coding). For the full path from a click to a root cause, read [debugging application state with AI, from interaction to root cause](/blog/from-user-interaction-to-root-cause). For the same loop on a first fault, read [what happens when your AI coding agent can see your application state](/blog/when-your-ai-agent-can-see-application-state).
