---
title: What an XState actor never sends, and what reporting costs
description: How secrets in an XState actor's events, context and children are redacted before they leave the app, what else keeps a value in, and what the inspector costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent: in every event, in the context, in a child's input and output. With no session on, the inspector reads nothing and runs none of your code; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the actor is written down, in the app. The server never holds it, so no tool can return it. The stage's `CHECKOUT` carries a payment token, which the machine keeps in its context and hands to the charge as input:

<HubResult tool="list_events" call='since: "…", detail: "changes"' open="events.1" result='{"events":[{"id":20027424743003,"msSinceSessionStart":54,"type":"xstate/Checkout","origin":"checkout","action":{"type":"xstate.init","input":{"card":"4242","paymentToken":{"__type":"Redacted"},"amount":40}}},{"id":20027424743004,"msSinceSessionStart":54,"type":"xstate/Checkout","action":{"type":"CHECKOUT","card":"4242","paymentToken":{"__type":"Redacted"}},"changes":[{"path":"Checkout.value","before":"cart","after":"payment"},{"path":"Checkout.handles[0]","before":"ADD","after":"CANCEL"},{"path":"Checkout.handles[1]","before":"CLEAR","after":"xstate.done.actor.charge"},{"path":"Checkout.handles[2]","before":"CHECKOUT","after":"xstate.error.actor.charge"},{"path":"Checkout.context.card","before":null,"after":"4242"},{"path":"Checkout.tags","after":["busy"]},{"path":"Checkout.children","after":{"charge":{"status":"active","input":{"card":"4242","paymentToken":{"__type":"Redacted"},"amount":40},"src":"charge"}}}]}],"cursor":"20027424744-20027424743004"}'>
<template #action>The event's <code>paymentToken</code> never left the app. The card's last four digits did: <code>card</code> names no secret.</template>
<template #changes>The token is redacted in the context too, before and after: two redacted values are the same, so the agent is not even told it changed. In the charge's input, the same.</template>
</HubResult>

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the adapter sends**: every event and its payload (`xstate.init`'s input, `xstate.done.actor.<id>`'s output), the context of the root and of every child, a child's input and output, and the whole actor sent again after a lost request.
- **Your own list** replaces the default, or adds to it:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply', redact: [...defaultRedactedKeys, 'pin', /^card/] });
}
```

**It is a guard by the name of a key.** A secret under another name, or inside a string, is sent as it is. A value passed on its own has no key at all: [a secret with no key of its own](/agent/redaction#no-key). For those:

| To keep out | Use |
| :-- | :-- |
| A part of the context | [`select`](/libraries/xstate/options#select): show the fields the agent needs |
| An event that carries one | [`ignoreEvent`](/libraries/xstate/options#ignoreevent): its change is reported, the event is not named |
| A whole actor | The session's `except: ['Checkout']`, by its label |
| An error's details | Nothing to do: an error is sent as its name and message, never its stack or the error object |

Nothing goes to any other inspector. One you already hand to `createActor()` as `inspect` (Stately's, or a logger) stays where it is: report that actor with [`reportXStateActor()`](/libraries/xstate/setup#reportxstateactor), which adds its own observer to the actor's system beside it.

## What it costs {#cost}

| When | What the adapter does |
| :-- | :-- |
| **A production build**, with the inspector behind a `NODE_ENV` check ([Out of your production build](/libraries/xstate/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the inspector left in | It ships, at most <HubSize entry="rocket-state/adapters/xstate" /> gzipped, and runs as with no session: it never starts one |
| **Development, no session on** | XState calls the inspector for every event, and it returns. A store's observer returns the same way; an atom, or a store of XState Store before 2.2.0, is not subscribed to until a session first reads it |
| **Development, a session on** | Each event of the system builds the plain tree once (bounded: five levels, fifty children each) and writes it down as JSON once, with the event; the reports of one turn leave as one request to the server, in the background. After each event sent to the root, its status is read once more, a promise later |

In development, the entry is at most <HubSize entry="rocket-state/adapters/xstate" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine, and the entry imports nothing of XState.

**A large context costs at every event**, while a session is on: writing a context of ten thousand rows down at every pointer move is felt. Leave what the agent does not need out with [`select`](/libraries/xstate/options#select), and the noisiest events with [`ignoreEvent`](/libraries/xstate/options#ignoreevent).

**Nothing the actor does changes.** The adapter never subscribes to an actor, never asks a guard (`can()`), never persists a snapshot, and never throws into `send()`, which XState 5 calls an inspector inside. A `select` that throws costs one report; a value that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries the whole state.

## Plain facts {#limits}

What the adapter does not do, so that nothing surprises you:

- **An origin is an actor, not a line of code.** It names the actor that sent an event; an event your app sent has none, and no file, component or stack is recorded.
- **Emitted events, actions, guards and microsteps are not reported**: what they did shows in the changes of the event that ran them. [What is not an event](/libraries/xstate/events#not-shown).
- **`handles` is read from an internal field** of the snapshot (`_nodes`; `nodes` in XState 6's pre-releases), and is left out where that field is not there.
- **An error an action or a guard of the root threw** is reported a promise after the event that caused it, once the events sent with it are processed: XState tells no inspector of it.
- **Children are shown five levels down, fifty per actor**; the rest are counted. [Large trees](/libraries/xstate/snapshots#bounds).
- **XState 4 is not served by this adapter.** Its actors have no inspection API of this kind: [`reportStore()`](/agent/any-store) reports one with `subscribe` and `state.event`, as [the recipe](/reference/adapters#recipe-xstate-4) shows.
- **On XState 5.0.0 to 5.13.x**, an observer `reportXStateActor()` attached cannot be removed: after the report ends it stays, doing nothing.
- **A store of XState Store before 2.2.0** reports its changes without the event, and a send that a transition or a schema refused by throwing is not reported. [Stores and atoms](/libraries/xstate/store#events).
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/xstate/worked-session">A declined card, found step by step</a></p>
