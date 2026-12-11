---
title: Choose what an XState actor reports
description: The options of xstateInspector(), reportXStateActor() and reportXStateStore() - identify, select and ignoreEvent - each with why you would use it and what the agent reads before and after.
---

# Choose what is reported

<p class="lede">By default the agent reads everything: the whole actor and every event. Two options change that: `select` for what is shown of the state, `ignoreEvent` for which events are named. Each one below, with what the agent reads without it and with it, from real runs.</p>

```ts
import { createActor, createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const boardMachine = createMachine({
  id: 'board',
  context: { unlocked: false, items: [] as string[] },
  initial: 'locked',
  states: { locked: { on: { UNLOCK: 'open' } }, open: {} },
});

export const board = createActor(boardMachine, {
  inspect: xstateInspector({
    identify: 'Board', // the only one you must give
    ignoreEvent: (event) => event.type === 'POINTER_MOVE',
    // Where it is and what it takes, and none of the context
    select: (state) => ({ value: state.value, handles: state.handles }),
  }),
}).start();
```

`xstateInspector()` and `reportXStateActor()` take the same three; `reportXStateStore()` takes them for a store, and `identify` and `select` for an atom. Three rules hold for all of them:

- **Your functions run only while a session is on.** With no session, XState still calls the inspector at every event, and it returns at once.
- **One that throws costs one report, never your app.** A `select` that throws makes no report for that event; an `ignoreEvent` that throws names the event. Nothing is thrown into `send()`.
- **Neither changes the actor.** They choose what is sent; the actor, its events and its snapshots are the same with them or without.

## `identify` {#identify}

The label: the actor's name in the session, in every event's type (`xstate/Board`), in every path (`Board.context.items[0]`), and what the session's `only` and `except` match. It is the one option you must give. One label holds a whole system, the root and its children: [Actors, labels and React](/libraries/xstate/actors#label).

## `select` {#select}

`(state) => unknown`: what is shown in place of the actor's plain data. It is given everything the agent would read without it (`value`, `status`, `context`, `tags`, `handles`, `children` and the rest, as plain data), and returns what is shown instead. For a large context the agent does not need, a part that must not leave the app, or one slice while you work on one:

```ts
import { assign, createActor, setup } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const boardMachine = setup({
  types: {} as {
    context: { pointer: { x: number; y: number }; unlocked: boolean; items: string[] };
    events:
      | { type: 'POINTER_MOVE'; x: number; y: number }
      | { type: 'UNLOCK'; pin: string }
      | { type: 'ADD'; item: string };
  },
}).createMachine({
  id: 'board',
  context: { pointer: { x: 0, y: 0 }, unlocked: false, items: [] },
  initial: 'locked',
  states: {
    locked: { on: { UNLOCK: { target: 'open', actions: assign({ unlocked: true }) } } },
    open: { on: { ADD: { actions: assign({ items: ({ context, event }) => [...context.items, event.item] }) } } },
  },
});

export const board = createActor(boardMachine).start();

reportXStateActor(board, {
  identify: 'Board items',
  // The state it is in, and the items: the rest of the context stays in the app
  select: (state) => ({ value: state.value, items: (state.context as { items: string[] }).items }),
});
```

The same actor, reported once as it is and once through that `select`:

<HubResult tool="get_state" call='paths: ["Board", "Board items"]' open="values" result='{"cursor":"32313177003-32313177002013","values":{"Board":{"value":"open","status":"active","handles":["ADD"],"context":{"pointer":{"x":0,"y":0},"unlocked":true,"items":["fuel-cell"]}},"Board items":{"value":"open","items":["fuel-cell"]}}}'>
<template #Board>Without it: everything the adapter shows of the actor.</template>
<template #Board-items>With it: what <code>select</code> returned, and nothing else.</template>
</HubResult>

- **Every event is still reported**, with what it changed of what `select` returns: a change to a part it leaves out is an event with no changes.
- **The state is given as plain data**, the one the agent would read: `context` is your context, `children` the children already described. It is typed `XStateActorState`, whose `context` is `unknown`: cast it to your context's type, as above.
- **It runs at every reported event**, while a session is on. Keep it cheap: it is a projection, not a computation.

## `ignoreEvent` {#ignoreevent}

`(event) => boolean`: `true` for an event that is not to be named. For the events that fire all the time and say nothing (a pointer move, a tick, a resize), and for an event that carries what must not leave the app under a name redaction does not know (a PIN, a one-time code):

```ts
import { assign, createActor, setup } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const boardMachine = setup({
  types: {} as {
    context: { pointer: { x: number; y: number }; unlocked: boolean; items: string[] };
    events:
      | { type: 'POINTER_MOVE'; x: number; y: number }
      | { type: 'UNLOCK'; pin: string }
      | { type: 'ADD'; item: string };
  },
}).createMachine({
  id: 'board',
  context: { pointer: { x: 0, y: 0 }, unlocked: false, items: [] },
  initial: 'locked',
  states: {
    locked: { on: { UNLOCK: { target: 'open', actions: assign({ unlocked: true }) } } },
    open: { on: { ADD: { actions: assign({ items: ({ context, event }) => [...context.items, event.item] }) } } },
  },
});

export const board = createActor(boardMachine).start();

reportXStateActor(board, {
  identify: 'Board',
  // POINTER_MOVE: noise. UNLOCK: its pin must not leave the app
  ignoreEvent: (event) => event.type === 'POINTER_MOVE' || event.type === 'UNLOCK',
});
```

<HubCompare before="Without it" after="ignoreEvent: POINTER_MOVE and UNLOCK">
<template #before>
<HubRow type="xstate/Board" action='{ type: "POINTER_MOVE", x: 4, y: 9 }' />
<HubRow type="xstate/Board" action='{ type: "UNLOCK", pin: "4821" }' changes="Board.value, Board.handles[0], Board.context.unlocked" />
<HubRow type="xstate/Board" action='{ type: "POINTER_MOVE", x: 5, y: 9 }' />
<HubRow type="xstate/Board" action='{ type: "ADD", item: "fuel-cell" }' changes="Board.context.items[0]" />
</template>
<template #after>
<HubRow type="xstate/Board" changes="Board.value, Board.handles[0], Board.context.unlocked" note="no action" />
<HubRow type="xstate/Board" action='{ type: "ADD", item: "fuel-cell" }' changes="Board.context.items[0]" />
</template>
</HubCompare>

- **An ignored event that changed nothing is not reported at all**: the pointer moves are gone.
- **An ignored event that changed something is reported without it**, so the state is never stale and no change is put down to the wrong event: `UNLOCK`'s change is there, its `pin` is not.
- **The actor that sent it is still named**: an ignored event from a child keeps its `origin`, which is no part of the event.
- **It is asked of every event of the system**, the children's included, and of XState's own: `(event) => event.type.startsWith('xstate.promise')` leaves the promises' own steps unnamed.

## A store's options {#store-select}

`reportXStateStore()` takes `identify`, `select` and `ignoreEvent` for a store. Its `select` is given the store's whole snapshot as plain data: `status` and `context`, and what extensions add beside them (the histories of `undoRedo`), which are not shown by default. A cart that keeps what was viewed, reported with its items alone:

```ts
import { createStore } from '@xstate/store';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

export const cart = createStore({
  context: { items: [] as string[], recentlyViewed: [] as string[] },
  on: {
    add: (context, event: { item: string }) => ({ ...context, items: [...context.items, event.item] }),
    viewed: (context, event: { item: string }) => ({
      ...context,
      recentlyViewed: [event.item, ...context.recentlyViewed],
    }),
  },
});

reportXStateStore(cart, {
  identify: 'Cart',
  select: (snapshot) => (snapshot.context as { items: string[] }).items,
});
```

<HubRows tool="list_events" call='since: "…", label: "Cart", detail: "changes"'>
<HubRow type="xstateStore/Cart" action='{ item: "antenna", type: "viewed" }' />
<HubRow type="xstateStore/Cart" action='{ item: "antenna", type: "add" }' changes='Cart[0] → "antenna"' />
</HubRows>

An atom takes `identify` and `select`, which is given what `get()` returns. It has no events, so no `ignoreEvent`.

<p class="next">Next <a href="/libraries/xstate/privacy-and-cost">What never leaves, and what it costs</a></p>
