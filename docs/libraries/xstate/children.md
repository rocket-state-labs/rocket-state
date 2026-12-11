---
title: Invoked and spawned XState actors, read by your agent
description: How the children of an XState actor are shown inside it - invoked promises and machines, spawned actors, the events between parent and child with the actor that sent each, and a child that stops.
---

# Invoked and spawned actors

<p class="lede">A machine rarely works alone: it invokes a promise to charge a card, spawns a form, waits for a child to finish. Your agent reads the whole system under one label: each child inside its parent, the events they send each other, and who sent each.</p>

## One label, the whole system {#one-label}

Report the root, and every actor of its system is reported with it: the actors it invokes, the ones it spawns, and theirs, each under `children` by its id, shown as the root is. A checkout that spawned a payment form, after the form was filled in and validated:

<HubResult tool="get_state" call='path: "Checkout"' open="state" result='{"cursor":"39657257249-39657257248004","path":"Checkout","state":{"value":"review","status":"active","handles":[],"context":{"items":1,"form":{"xstate$$type":1,"id":"paymentForm"}},"children":{"paymentForm":{"value":"valid","status":"active","handles":[],"context":{"card":"4242"}}}}}'>
<template #context>The form is kept in the context as well: there it is written by its id, as XState writes an actor reference.</template>
<template #children>The form itself, by its id, as plain data: its state, its handles and its context.</template>
</HubResult>

- **A path reaches into any child**: `Checkout.children.paymentForm.context.card`. `wait_for_event` with that `path` waits for the child to change.
- **One label per system** is what the agent filters by (`label: "Checkout"`), and what the session's `only` and `except` keep in or out.
- **A child is shown from its snapshots**, as the root is: what the inspector saw it hold after each event, or, for an actor that was already there when the report connected, what it held then.

## Invoked actors {#invoked}

An actor a state invokes is a child while the state is active. The stage's charge, a promise: it starts inside the step that enters `payment`, and is there from that event on:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Checkout" action='{ type: "xstate.init", input: { card: "4242", paymentToken: { __type: "Redacted" }, amount: 40 } }' origin="checkout" />
<HubRow type="xstate/Checkout" action='{ type: "CHECKOUT", card: "4242", paymentToken: { __type: "Redacted" } }' changes='Checkout.value "cart" → "payment", …, Checkout.children → { charge: { status: "active", input: { … }, src: "charge" } }' />
<HubRow type="xstate/Checkout" action='{ type: "xstate.done.actor.charge", output: { receipt: "rc_40" }, actorId: "charge" }' changes='Checkout.value "payment" → "paid", Checkout.status "active" → "done", …, Checkout.children → removed' origin="charge" />
</HubRows>

- **Its `src` is shown when a string names it**: `src: "charge"` for an actor given in `setup({ actors })`. One written inline gets XState's own name, `xstate.invoke.<n>...`; the machine of a root is never shown.
- **Its start, `xstate.init`, carries its input**, sent by the parent. A key named like a secret is redacted in it, as everywhere: [What never leaves](/libraries/xstate/privacy-and-cost#redaction).
- **Its end is the event its parent takes**: `xstate.done.actor.<id>` with the output, or `xstate.error.actor.<id>` with the error, both from the child. A promise's own last step, `xstate.promise.resolve` or `xstate.promise.reject`, follows it.

## Spawned actors {#spawned}

An actor spawned with `spawn()` in an `assign`, or with the `spawnChild()` action, is a child from its first step until it stops or is stopped with `stopChild()`. It is shown in `children` like an invoked one, and where the context holds it, the context holds its reference, `{ "xstate$$type": 1, "id": "paymentForm" }`: [Actors kept in context](/libraries/xstate/snapshots#actors-in-context). Give it an `id` when you spawn it, so that its events' `origin` and its place under `children` read as a name.

## Events between actors {#between-actors}

Every event between parent and child is reported, with the actor that sent it as its `origin`, and each change under the event that made it:

| What the machine does | What is reported |
| :-- | :-- |
| A child calls `sendParent({ type: 'FORM_OK' })` | `FORM_OK`, origin the child, with what it changed of the parent |
| A parent calls `sendTo('paymentForm', { type: 'TYPE' })` | `TYPE`, origin the parent, with what it changed of the child |
| A child finishes or fails | `xstate.done.actor.<id>` or `xstate.error.actor.<id>`, origin the child |
| A parent invokes with `onSnapshot` | `xstate.snapshot.<id>` after each step of the child, origin the child, without the snapshot it carries |

A parent that pre-fills its form when it is sent `PREFILL`, with `onSnapshot` on the invoked form:

```ts
import { assign, createActor, createMachine, sendParent, sendTo } from 'xstate';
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

export const prefill = createActor(
  createMachine({
    id: 'checkout',
    invoke: { id: 'paymentForm', src: paymentForm, onSnapshot: { actions: [] } },
    on: { PREFILL: { actions: sendTo('paymentForm', { type: 'TYPE', card: '4000' }) } },
  }),
  { id: 'checkout' },
).start();

reportXStateActor(prefill, { identify: 'Prefill' });
```

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Prefill" action='{ type: "TYPE", card: "4000" }' changes='Prefill.children.paymentForm.context.card "" → "4000"' origin="checkout" />
<HubRow type="xstate/Prefill" action='{ type: "PREFILL" }' />
<HubRow type="xstate/Prefill" action='{ type: "xstate.snapshot.paymentForm" }' origin="paymentForm" />
</HubRows>

- **`TYPE` comes first**, though `PREFILL` sent it: XState processes what an action sends before the step that sent it is reported, and the child's change is the child's event's. `PREFILL` itself changed nothing of the parent, and says so.
- **`xstate.snapshot.paymentForm` has no snapshot.** It carries the child's live snapshot, which is not data, and the child's state is in `children` anyway.

## When a child stops {#stopping}

A child stops when the state that invoked it is left, when `stopChild()` stops it, or with its parent. Its stop is reported (`xstate.stop`, no origin), then the event that left the state, which takes it out of `children`. The stage's charge, cancelled while it runs:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Checkout" action="xstate.stop" changes='Checkout.children.charge.status "active" → "stopped", Checkout.children.charge.input → removed' />
<HubRow type="xstate/Checkout" action="CANCEL" changes='Checkout.value "payment" → "cart", …, Checkout.children → removed' />
</HubRows>

A promise that is stopped never settles for the machine: no `xstate.done.actor.charge` follows. When the root stops, its children stop first, each reported, then the root: [An event the actor did not process](/libraries/xstate/events#not-processed).

## Many children {#many}

The tree is shown five levels below the root and fifty children per actor; the rest are counted in `childrenNotShown`. A system that spawns an actor per row of a list stays one readable label: [Large trees](/libraries/xstate/snapshots#bounds). For a list whose rows the agent should read one by one, [`select`](/libraries/xstate/options#select) can show the rows' context and leave the actors out.

<p class="next">Next <a href="/libraries/xstate/store">Stores and atoms of XState Store</a></p>
