---
title: What the agent reads of an XState actor
description: An XState actor as plain data under its label - its state value, status, context, tags, the events it handles now, its output or error, and every child - and what is never shown.
---

# The actor, as plain data

<p class="lede">Your agent reads an actor the way you read a statechart: which state it is in, what its context holds, which events it can take now, and which actors run inside it. All of it is plain data built from the snapshots, under the one label you gave the root.</p>

## The actor, under its label {#state}

`get_state` returns the root actor under its label, beside every other actor, store and pod of the app. This is the stage's checkout while its charge runs:

<HubResult tool="get_state" call='path: "Checkout"' open="state" result='{"cursor":"20027424744-20027424743004","path":"Checkout","state":{"value":"payment","status":"active","tags":["busy"],"handles":["CANCEL","xstate.done.actor.charge","xstate.error.actor.charge"],"context":{"items":["fuel-cell"],"total":40,"card":"4242","paymentToken":{"__type":"Redacted"},"receipt":null},"children":{"charge":{"status":"active","input":{"card":"4242","paymentToken":{"__type":"Redacted"},"amount":40},"src":"charge"}}}}'>
<template #value>The state value, as <code>snapshot.value</code> holds it: a string, or an object for nested and parallel states.</template>
<template #status><code>active</code>, <code>done</code>, <code>error</code> or <code>stopped</code>.</template>
<template #tags>The tags of the active states, while there are any.</template>
<template #handles>The event types the active states have transitions for, before any guard is asked: below.</template>
<template #context>The context, as it is. A token is redacted before it leaves the app.</template>
<template #children>Every child by its id, invoked or spawned, shown the same way.</template>
</HubResult>

| Field | What it holds | When it is there |
| :-- | :-- | :-- |
| `value` | The state value: `"cart"`, `{ payment: "charging" }` | A machine |
| `status` | `active`, `done`, `error` or `stopped` | Always |
| `context` | The context | When the snapshot has one |
| `tags` | The tags of the active states, as a list | While there is at least one |
| `handles` | The event types the active states have transitions for | A machine of XState 5 |
| `output` | What a final state or a promise produced | Once there is one |
| `error` | What put the actor in `error` | Once there is one |
| `input` | The input of an actor that is not a machine | A promise, a callback, an observable |
| `src` | The child's source, when a string names it (`src: 'charge'`) | A child |
| `children` | Each child by its id, shown the same way | While it has children |
| `childrenNotShown` | How many children are counted and not shown | [Past the bounds](#bounds) |

- **A path reads as code writes it**: `Checkout.context.items[0]`, `Checkout.children.charge.status`. `get_state` takes one back, and `paths` for several at once.
- **A field the snapshot does not have is left out**, not shown empty: an actor with no tags has no `tags`.
- **The actor is shown as soon as it is connected**, and a session that starts later is told at once what it holds then, children included.

## What the state handles now {#handles}

`handles` lists the event types the active states have transitions for, guards not asked. It answers the question an event that changed nothing raises: was it refused, or does no state take it?

<XStateHandles />

- **Read without running your code.** The list comes from the snapshot's active state nodes, never from `snapshot.can()`, which would run your guards.
- **Internal events are listed too**: `xstate.after.3000.checkout.declined` while a delay waits, `xstate.done.actor.charge` and `xstate.error.actor.charge` while an invoked actor runs.
- **A parallel machine lists every active region's events together**, the machine's own first: `["RESET", "TOGGLE_BOLD", "BULLETS"]` for an editor with a bold region and a list region.
- **A final state handles nothing**: `handles` is `[]` once the actor is `done`.

## Status, output and error {#status}

A machine that reaches a final state at its root is `done`, with its `output` when it has one. An action or a guard of the root that throws puts the actor in `error`, and the error is in the state:

<HubResult tool="get_event" call='id: 24550520115007, include: "value"' open="value" result='{"id":24550520115007,"msSinceSessionStart":3136,"type":"xstate/Editor","action":{"type":"EXPORT"},"changes":[{"path":"Editor.status","before":"active","after":"error"},{"path":"Editor.error","after":{"__type":"Error","value":"Error: Cannot export an empty list"}}],"value":{"value":{},"status":"error","handles":["SAVE","EXPORT"],"context":{"saved":1},"error":{"__type":"Error","value":"Error: Cannot export an empty list"}}}'>
<template #status>The action that <code>EXPORT</code> ran threw: the actor stops processing events.</template>
<template #error>The error, tagged: its name and message. Never its stack.</template>
</HubResult>

The event that ran the action names it, and every event sent after it is reported as not processed: [Every event, and who sent it](/libraries/xstate/events#errors).

## Actors that are not machines {#not-a-machine}

A promise, a callback or an observable has no state value and no transitions. It shows what its snapshot has: `status`, `input`, `output`, `error`, and `context` for those that keep one. The stage's charge, while it runs:

```json
{
  "status": "active",
  "input": { "card": "4242", "paymentToken": { "__type": "Redacted" }, "amount": 40 },
  "src": "charge"
}
```

A promise actor reported as a root reads the same way, `{ "status": "active", "input": { "id": 7 } }`, then `{ "status": "done", "output": "loaded" }` as it resolves.

## Actors kept in context {#actors-in-context}

An actor spawned into the context is a live reference, which is not data. It is written as XState writes an actor reference itself, `{ "xstate$$type": 1, "id": "..." }`, and the actor itself is shown in `children`, under the same id:

```ts
import { assign, createActor, createMachine, sendParent } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const paymentForm = createMachine({
  types: {} as {
    context: { card: string };
    events: { type: 'TYPE'; card: string } | { type: 'VALIDATE' };
  },
  id: 'paymentForm',
  initial: 'editing',
  context: { card: '' },
  states: {
    editing: {
      on: {
        TYPE: { actions: assign({ card: ({ event }) => event.card }) },
        VALIDATE: { target: 'valid', actions: sendParent({ type: 'FORM_OK' }) },
      },
    },
    valid: {},
  },
});

const checkoutMachine = createMachine({
  id: 'checkout',
  initial: 'cart',
  context: ({ spawn }) => ({ items: 1, form: spawn(paymentForm, { id: 'paymentForm' }) }),
  states: {
    cart: {
      tags: ['shopping'],
      on: {
        ADD: { actions: assign({ items: ({ context }) => context.items + 1 }) },
        SUBMIT: { guard: ({ context }) => context.items > 1, target: 'review' },
        FORM_OK: { target: 'review' },
      },
    },
    review: {},
  },
});

export const checkout = createActor(checkoutMachine).start();
reportXStateActor(checkout, { identify: 'Checkout' });
```

```json
{
  "cursor": "39657257249-39657257248001",
  "path": "Checkout",
  "state": {
    "value": "cart",
    "status": "active",
    "tags": ["shopping"],
    "handles": ["ADD", "SUBMIT", "FORM_OK"],
    "context": { "items": 1, "form": { "xstate$$type": 1, "id": "paymentForm" } },
    "children": {
      "paymentForm": {
        "value": "editing",
        "status": "active",
        "handles": ["TYPE", "VALIDATE"],
        "context": { "card": "" }
      }
    }
  }
}
```

## What is never shown {#never-shown}

The adapter builds plain data from the snapshots and sends nothing else:

- **Never the machine**: its configuration, its state nodes, its implementations.
- **Never a live actor**: a reference in context is its id, a child is its own snapshot as plain data.
- **Never the history or the timers**: the history value of history states, the delayed events waiting.
- **Never anything the snapshot computes**: `matches()`, `hasTag()`, `can()` are not called.

What the agent reads of a value JSON cannot hold (a `Map`, a `Set`, a `Date`, a function, a promise) arrives tagged: [Values JSON cannot hold](/agent/events#tags).

## Large trees {#bounds}

A system of many actors stays readable. Children are shown **five levels below the root, and fifty per actor**; the rest are counted, in `childrenNotShown` on the actor whose children they are:

```json
{ "status": "active", "src": "logic", "childrenNotShown": 2 }
```

And every result has a budget, whatever the library: long lists and strings are cut and say by how much, a state too deep is shown less deep, and `find_in_state` finds a key or a value anywhere in it. [Results that fit](/agent/loop#sizes). To leave out what the agent does not need, [`select`](/libraries/xstate/options#select).

<p class="next">Next <a href="/libraries/xstate/events">Every event, and who sent it</a></p>
