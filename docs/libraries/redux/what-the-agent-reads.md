---
title: What the agent reads of a Redux store
description: The state under its label, every action in the order the reducers ran it, what each one changed, a dispatch that threw and a reducer that changed state in place, as the MCP server returns them.
---

# Actions, changes and errors

<p class="lede">Your agent reads a Redux store the way you read Redux DevTools, without a screen: what the store holds, which action came next, what it changed, and what went wrong. Every example on this page is what the server returned for a real store.</p>

## The state, under its label {#state}

The label you give the reporter, `identify`, is the store's name in the session. `get_state` returns the store's whole state under it, beside every other store and pod of the app, and `status` lists the label with its source, `redux`:

<HubResult tool="get_state" open="state" result='{"cursor":"44562019204-44562019203006","state":{"Shop":{"cart":{"items":["fuel-cell"],"total":40}},"Shop selectors":{"itemCount":1}}}'>
<template #Shop>The store's state, as <code>getState()</code> returns it, under its label.</template>
<template #Shop-selectors>The results of your <code>selectors</code>, a label of their own: <a href="/libraries/redux/options#selectors">Choose what is reported</a>.</template>
</HubResult>

- **A path reads as code writes it**: `Shop.cart.items[0]`. `get_state` takes one back, `{ path: "Shop.cart" }`, and `paths` for several at once.
- **The store is shown as soon as it is connected.** Its first event is what it holds then, and changes the whole label. A session that starts later is told at once what every connected store holds.
- **A large state still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more): long lists and strings are cut and say by how much, a state too deep is shown less deep, and one too large comes back as an outline of its labels. `find_in_state` finds a key or a value anywhere in it.
- **Values JSON cannot hold arrive tagged**: a `Map`, a `Set`, a `Date`, a function, a promise, an `Error`. [The tags](/reference/mcp#mcp).

## Every action, with what it changed {#actions}

Each action that reaches the reducers is an event, `redux/<label>`, with the action as it was dispatched and what it changed:

<HubResult tool="wait_for_event" call='since: "…", detail: "changes"' open="events.0" result='{"events":[{"id":44562019203003,"msSinceSessionStart":35,"type":"redux/Shop","action":{"type":"cart/added","payload":{"id":"fuel-cell","price":{"amount":40}}},"changes":[{"path":"Shop.cart.items[0]","after":"fuel-cell"},{"path":"Shop.cart.total","before":0,"after":40}]}],"cursor":"44562019204-44562019203003","timedOut":false}'>
<template #id>The server's number for the event. A gap in the numbers is an event that never arrived.</template>
<template #type>The source and the label.</template>
<template #action>The very action, payload and meta: a thunk's argument, a request's id.</template>
<template #changes>Each path that holds another value, worked out by the server from the state before and after. <code>after</code> alone: the path is new.</template>
</HubResult>

- **How deep an action is shown.** A list of events shows three levels of each action, so `meta.arg` of a thunk or a query keeps its fields; `get_event` shows four, and takes `depth` up to 12. An action is never changed by the reporter.
- **Without `detail: "changes"`**, a list names the paths that changed (`changed`) and leaves the values out, which is shorter. Beyond twenty paths, `moreChanges` counts the rest.
- **A list whose items can be told apart** (by an `id` or a `key`, or primitives by value) is compared item by item once one has moved: a todo added at the front is one change, `"inserted": true`, not a change at every position.
- **The agent filters by what it expects.** `wait_for_event` and `list_events` take `action: "fulfilled"`, `label: "Shop"`, `path: "Shop.cart"`, `error: true`, and `except` for each.

## In the order the reducers ran them {#order}

Redux calls the store's listeners inside `dispatch`, so an action a listener dispatches runs through the reducers before the dispatch that woke it has returned. The reporter puts every action where its reducers ran, each with the state it left. A store listener that saves after every new todo:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 50'>
<HubRow type="redux/Todos" action="todos/added  { id: 3, title: &quot;Plan&quot; }" changes='Todos.todos.list[0] → { id: 3, title: "Plan" }  inserted' />
<HubRow type="redux/Todos" action="todos/saved" changes="Todos.todos.saved 0 → 1" />
</HubRows>

The same holds for an action a middleware placed after the reporter dispatches, before or after it passes its own on, and for listeners several deep.

## An action that changed nothing {#nothing-changed}

It is still an event: it was dispatched, and that it changed nothing often answers the question. A click that should have opened the cart, and did not:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="redux/Shop" action="cart/opened" />
</HubRows>

No `changes`: the action reached the store, and no reducer handled it. The fault is in the reducer, or the action's type. An action that never reached the store leaves no event at all, and `status` says whether the app is connected, so the agent tells the two apart.

## A dispatch that threw {#errors}

When the reducers throw for an action (or Redux refuses something dispatched, or a store listener or a middleware after the reporter throws), the agent gets an event with `error` and the action that failed:

<HubResult tool="wait_for_event" call='error: true' open="events.0" result='{"events":[{"id":44562019203005,"msSinceSessionStart":36,"type":"redux/Shop","action":{"type":"cart/added","payload":{"id":"heat-shield"}},"error":"TypeError: Cannot read properties of undefined (reading &apos;amount&apos;)"}],"cursor":"44562019204-44562019203006"}'>
<template #action>What was dispatched, as <code>actionSanitizer</code> returns it, even for an action your options leave out: an error is never quieted.</template>
<template #error>The error's name and message. Never its stack, and never the error object itself.</template>
</HubResult>

- **It changes nothing of the state**: the action that failed left the store as it was, and `get_state` still shows it so.
- **`status` counts it**, `errorEvents`, and names the latest, `latestError`: an agent learns that something threw even when it cannot read the console.
- **Your app gets the very same error**, thrown on as before. The reporter only reports it.
- **An error that goes on out of several dispatches** (a listener's dispatch, then the one that woke the listener) is reported once, for the innermost.
- **What is thrown before the reporter is not its to see**: a middleware placed before it, such as Toolkit's immutability check in development. [`reportErrors()`](/reference/adapters#reporterrors) reports what nothing catches.

A thunk's failure is not a thrown dispatch: `createAsyncThunk` turns it into a `rejected` action, reported as any action is. [Thunks](/libraries/redux/async#thunks).

## A state changed in place {#changed-in-place}

<ReduxAgentReplay />

Redux tells a store's subscribers that something changed, and they compare objects: `useSelector` re-renders a component when the value it selected is another object than before. A reducer that changes the state in place and returns it leaves the same object, so no component hears of it, while the store holds the new content. The screen is stale, and nothing on it says why.

The reporter notes, after every action, whether the state is the very object it was (or holds the very same top-level values). Only the server knows what the state held before, so the server decides: content that changed all the same is marked `changedInPlace`.

<HubResult tool="get_event" call='id: 33059640647002' result='{"id":33059640647002,"msSinceSessionStart":36,"type":"redux/Shop","action":{"type":"cart/added","payload":"fuel-cell"},"changedInPlace":true,"changes":[{"path":"Shop.cart.items[0]","after":"fuel-cell"},{"path":"Shop.cart.count","before":0,"after":1}],"hint":"The store&apos;s state is the same object as before the action, and its content changed: it was mutated in place, so subscribers that compare the object were not told.","valueNotShown":"The whole value after this event: include: \"value\" adds it"}'>
<template #changedInPlace>The state is the object it was, and its content changed.</template>
<template #hint>What <code>get_event</code> adds, so that the agent knows what it means.</template>
</HubResult>

- **`createSlice` never leaves it**: Immer makes a new state for every change. It comes from a reducer written by hand, a spread that copies one level too few, or code outside any reducer.
- **A change made outside a reducer** (`getState().cart.items.push(...)` in a component, an `items.sort()` on the selected list) shows on the next action, marked `changedInPlace`, under that action's name. The action is not the culprit: look for code that changed the state between the two.

<HubRows tool="wait_for_event" call='detail: "changes"' caption="A component pushed onto the cart's list between two actions; the second action carries the change.">
<HubRow type="redux/Shop" action="cart/added" changes='Shop.cart.items[0] → "fuel-cell"' />
<HubRow type="redux/Shop" action="ui/opened" flag="changedInPlace" changes='Shop.cart.items[1] → "antenna"' />
</HubRows>

- **In development, Toolkit's own check may throw as well**: `configureStore` adds a middleware that throws when it finds the state mutated. It runs before the reporter, which has already reported the event by then.
- **An action that changed nothing is not marked.** Its state is the same object, with the same content.

## No origin, no stack {#no-origin}

Redux names what happened, the action, and never where it was dispatched from: the events carry no `origin`. The agent finds the code by the action's type, as you would.

<p class="next">Next <a href="/libraries/redux/async">Thunks, listeners and RTK Query</a></p>
