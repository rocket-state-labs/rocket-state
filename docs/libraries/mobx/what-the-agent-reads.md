---
title: What the agent reads of a MobX store
description: The store's data under its label, one event per action with its MobX name and arguments, writes with no action, and the reaction that threw, as the MCP server returns them.
---

# Actions, changes and errors

<p class="lede">Your agent reads a MobX store as MobX's own reactions see it: what the store holds, which action changed it, with what arguments, what it changed, and which reaction threw. Every example on this page is what the server returned for a real store.</p>

## The state, under its label {#state}

The label you give the store, `identify`, is its name in the session. `get_state` returns the store's data under it, beside every other store and pod of the app, and `status` lists the label with its source, `mobx`:

<HubResult tool="get_state" open="state" result='{"cursor":"64551141962-64551141961002","state":{"Cart":{"items":["fuel-cell"],"coupon":null,"percentOff":0,"itemCount":1}}}'>
<template #Cart>The store's data, copied as MobX's <code>toJS</code> copies it, and <code>itemCount</code>, a computed value the store was told to report.</template>
</HubResult>

- **The data, as `toJS` sees it**: every observable field, the observables nested inside included. Getters (computed values) only when [`computeds`](/libraries/mobx/options#computeds) asks for them; methods and `#private` fields never.
- **A field that is not observable** (one `makeObservable` was not told of, or `makeAutoObservable` was told to leave out) is copied as it is, but a change of it alone is not reported: it shows with the next change of an observable.
- **Functions in the state.** From MobX 6.2, `toJS` copies the methods of an `observable({ ... })` and the arrow-function fields `makeAutoObservable` makes actions; the server shows each as a function. [`omit`](/libraries/mobx/options#omit) leaves them out.
- **The store is shown as soon as it is connected**, while a session is on. Its first event is what it holds then, and changes the whole label. A session that starts later is told at once what every connected store holds.
- **A large state still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more): long lists and strings are cut and say by how much, and a state too large comes back as an outline of its labels. `find_in_state` finds a key or a value anywhere in it.

### Maps, sets, dates {#values}

What JSON cannot hold arrives tagged, and a path into a `Map` reads as code reads it, `.get("antenna")`:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":66693703313003,"msSinceSessionStart":54,"type":"mobx/Shop","action":{"type":"addAntenna"},"changes":[{"path":"Shop.prices.get(\"antenna\")","after":15},{"path":"Shop.tags","before":{"__type":"Set","value":["new"]},"after":{"__type":"Set","value":["new","sale"]}},{"path":"Shop.lines[0].qty","before":1,"after":2}]}],"cursor":"66693703314-66693703313003","timedOut":false}'>
<template #changes>A new entry of an <code>observable.map</code>, a <code>Set</code> before and after, and a field deep inside a list, from one action.</template>
</HubResult>

`get_state` writes them the same way: `{ "__type": "Map", "value": [["fuel-cell", 40], ["antenna", 15]] }`, `{ "__type": "Set", "value": ["new", "sale"] }`, `{ "__type": "Date", "value": "1970-01-01T00:00:00.000Z" }`. A store that holds itself shows the inner one as `{ "__type": "Circular" }`. [Every tag](/agent/events#tags).

## One event per action {#actions}

MobX applies an action's writes together, and your reactions hear of them once, as the outermost action ends. So does the adapter: an action is one event, `mobx/<label>`, however many fields it wrote, with the action's name and its arguments:

<HubResult tool="wait_for_event" call='since: "…", detail: "changes"' open="events.0" result='{"events":[{"id":64551141961002,"msSinceSessionStart":52,"type":"mobx/Cart","action":{"type":"addItem","args":["fuel-cell"]},"changes":[{"path":"Cart.items[0]","after":"fuel-cell"},{"path":"Cart.itemCount","before":0,"after":1}]}],"cursor":"64551141962-64551141961002","timedOut":false}'>
<template #id>The server's number for the event. A gap in the numbers is an event that never arrived.</template>
<template #type>The source and the label.</template>
<template #action>The outermost action, by the name MobX gives it, with the arguments it was called with.</template>
<template #changes>Each path that holds another value, worked out by the server from the store before and after. <code>after</code> alone: the path is new.</template>
</HubResult>

- **The name is MobX's name.** A method of a class made with `makeAutoObservable` or `makeObservable` is named by its property (`addItem`); `action('increment', ...)` by the name you gave it; a `runInAction` by the function it was handed. A method of `observable({ ... })` or `useLocalObservable()` is named by the object's MobX name and the method, `ObservableObject@2.setCode`, or `CouponForm.setCode` for an object made with `observable({ ... }, undefined, { name: 'CouponForm' })`. That is MobX 6.2.0 and later; on 6.0 and 6.1 it is the method alone, `setCode`.
- **The outermost action names the event.** `checkout()` that calls `addItem()` twice is one event, `checkout`, with the arguments of `checkout`.
- **Arguments are kept where they are plain data**: numbers, strings, plain objects and arrays. An observable argument is copied with `toJS`. When one argument is anything else (an instance of your own class, a React or DOM event, a node of the page), the event has no `args` at all: walking such a thing could cost more than the change it made.
- **An action that changed nothing is no event.** The adapter hears of changes, as your reactions do. A click with no event after it, and the app connected, is a click that changed no observable.
- **The agent filters by what it expects.** `wait_for_event` and `list_events` take `action: "addItem"`, `label: "Cart"`, `path: "Cart.items"`, `error: true`, and `except` for each: [Filters](/agent/loop#filters).

## `runInAction` and writes after `await` {#run-in-action}

An `async` function writes after an `await` inside `runInAction`, and MobX names an arrow function `<unnamed action>`. Hand it a named function, and that name is the action's:

```ts
import { makeAutoObservable, runInAction } from 'mobx';

declare function fetchItems(): Promise<string[]>;

class CartStore {
  items: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  async restore() {
    const items = await fetchItems();
    // A function with a name, so the agent reads `restoreCart`, not `<unnamed action>`
    const restoreCart = () => {
      this.items = items;
    };
    runInAction(restoreCart);
  }
}

export const cartStore = new CartStore();
```

<HubRows tool="wait_for_event" call='since: "…"'>
<HubRow type="mobx/Cart" action="&lt;unnamed action&gt;" changes="Cart.items[1], Cart.itemCount" />
<HubRow type="mobx/Cart" action="restoreCart" changes="Cart.items[2], Cart.itemCount" />
</HubRows>

`action('restoreCart', () => ...)` names it too. A `flow` needs neither: each of its steps is named by the flow. [Flows](/libraries/mobx/flows-and-reactions#flows).

## Writes with no action {#no-action}

Some writes belong to no action, and their event has none:

| What wrote | What is reported |
| :-- | :-- |
| `transaction(() => ...)` | Its writes, as one event, with no action |
| A write outside any action, where `enforceActions` allows one | One event, with no action |
| An action already running when the store started to be watched | What it changes, with no action. The next action is named |
| Anything, in a production build of MobX | Every change, with no action: MobX has no spy there |

## An action that throws {#action-throws}

What the action wrote before it threw is reported, with the action, and your code gets the very error, as before: the adapter does not catch it. An action that set a total and then refused the card:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="mobx/Cart" action="checkout" changes="Cart.total 0 → 55" />
</HubRows>

The event has no `error`: MobX lets the error go on to whoever called the action. If nothing catches it, [`reportErrors()`](/agent/errors#reporterrors) reports it as uncaught; to tell the agent of one your code handles, [`broadcast()`](/agent/broadcast#broadcast) it.

## What a reaction threw {#reaction-errors}

<MobxAgentReplay />

The total says $0, and the screen cannot say why. The session can: the click reached the store, `addItem` put the product in the cart, and the reaction that keeps the total threw. MobX caught it and printed it to a console the agent never sees, so the app went on as if nothing happened. Here it is one event, with the reaction's name.

MobX catches what a `reaction`, an `autorun` or a `when` throws, prints it, and goes on, so the app looks fine while something it should have done never happened. The adapter reports each as an event of its own, `error/mobx reaction`, with the reaction's name:

<HubResult tool="list_events" call='since: "…", error: true' open="events.0" result='{"events":[{"id":45985408297004,"msSinceSessionStart":57,"type":"error/mobx reaction","action":{"reaction":"saveCart"},"error":"Error: Quota exceeded"}],"cursor":"45985408298-45985408297005"}'>
<template #type>An error that belongs to no label: the source <code>error</code>, and what threw.</template>
<template #action>The reaction, by its <code>name</code> option, else the function given to <code>autorun</code>, else MobX's own name: <code>Reaction@12</code>, <code>Autorun@12</code>, <code>When@12</code>.</template>
<template #error>The error's name and message. Never its stack, and never the error object itself.</template>
</HubResult>

- **Whichever store the reaction reads.** One listener hears the errors of every reaction of the app, for as long as a store is watched for a session.
- **`status` counts it**, `errorEvents`, and names the latest, `latestError`, so an agent learns that something threw even when it cannot read the console.
- **The predicate of a `when`** is reported as the reaction it belongs to.
- **A reaction with an `onError` option of its own** is not reported: it handles its errors, and MobX tells no one else.
- **What an `observer` component throws as it renders** is thrown on to React by `mobx-react-lite`, not printed: [`reportRootErrors()`](/agent/errors#reportrooterrors) reports what React catches.

## No origin, no stack {#no-origin}

MobX names what happened, the action, and never the line that called it: the events carry no `origin`. The agent finds the code by the action's name, as you would. The reaction a write came through is the one thing more MobX can say, and the adapter says it: [`via`](/libraries/mobx/flows-and-reactions#via).

<p class="next">Next <a href="/libraries/mobx/flows-and-reactions">Flows and reactions</a></p>
