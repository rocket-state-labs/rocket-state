---
title: Every XState event, and the actor that sent it
description: Each event an XState actor or its children processed, as the agent reads it - the event as XState gave it, the actor that sent it, what it changed, an event that changed nothing, one that was not processed, and an action that threw.
---

# Every event, and who sent it

<p class="lede">An actor's history is its events. Your agent reads every event an actor of the system processed, in the order XState processed them: the event as XState gave it, the actor that sent it, and what it changed. An event that changed nothing is there too, and so is one the actor never processed.</p>

## One event, one report {#reports}

Each event an actor of the system processed, the root's or a child's, is one event of the session, `xstate/<label>`. Its `action` is the event exactly as XState gave it, payload and all, and its changes are worked out by the server from the actor before and after. The stage's checkout, from two items to a declined card and back:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="xstate/Checkout" action='{ type: "ADD", item: "heat-shield", price: 120 }' changes="Checkout.context.items[1], Checkout.context.total" />
<HubRow type="xstate/Checkout" action='{ type: "xstate.init", input: { card: "0002", paymentToken: { __type: "Redacted" }, amount: 160 } }' origin="checkout" />
<HubRow type="xstate/Checkout" action='{ type: "CHECKOUT", card: "0002", paymentToken: { __type: "Redacted" } }' changes="Checkout.value, Checkout.handles[0], Checkout.handles[1], Checkout.handles[2], Checkout.context.card, Checkout.tags, Checkout.children" />
<HubRow type="xstate/Checkout" action='{ type: "xstate.error.actor.charge", error: { __type: "Error", value: "Error: card declined" }, actorId: "charge" }' changes="Checkout.value, Checkout.tags, Checkout.handles[0], Checkout.handles[1], Checkout.handles[2], Checkout.children" origin="charge" />
<HubRow type="xstate/Checkout" action='{ type: "xstate.promise.reject", data: { __type: "Error", value: "Error: card declined" } }' origin="charge" />
<HubRow type="xstate/Checkout" action='{ type: "xstate.after.3000.checkout.declined" }' changes="Checkout.value, Checkout.handles[0], Checkout.handles[1], Checkout.handles[2]" origin="checkout" />
</HubRows>

- **In the order XState processed them.** The charge starts (`xstate.init`) inside the step that enters `payment`, so it comes first; the promise's own last step (`xstate.promise.reject`) comes after the step its parent took on it.
- **A chain is one event.** `always` transitions and raised events run inside the event that started them, so the agent reads that one event with everything the chain changed. A wizard whose `START` raises `NEXT`, which reaches a state that moves on by itself:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Wizard" action="START" changes='Wizard.value "idle" → "ready", Wizard.handles[0] "START" → removed, Wizard.context.steps 0 → 1' />
</HubRows>

- **How deep an event is shown.** A list shows three levels of each action; `get_event` shows four, and takes `depth` up to 12. The adapter changes no event, but for two things: the live snapshot `xstate.snapshot.<id>` carries is left out, and an event that was not processed has `notProcessed` added.

## `origin`: the actor that sent it {#origin}

When an actor sent the event, its id is the event's `origin`. An event your app sent from outside has none.

| The event | Its `origin` |
| :-- | :-- |
| `actor.send()` from your app, a component's handler | None |
| `sendParent()` of a child, its `xstate.done.actor.<id>` and `xstate.error.actor.<id>` | The child's id: `paymentForm`, `charge` |
| `sendTo()` of a parent to its child, and the `xstate.init` that starts a child | The parent's id |
| A delayed event: `after`, or a `raise()` with a `delay` | The actor's own id |

An actor's id is the `id` of `invoke` or `spawn` for a child, and the `id` option of `createActor()` for the root: without that option, XState calls the root `x:0`. A child that tells its parent its form is valid:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Checkout" action='{ type: "TYPE", card: "4242" }' changes='Checkout.children.paymentForm.context.card "" → "4242"' />
<HubRow type="xstate/Checkout" action='{ type: "FORM_OK" }' changes='Checkout.value "cart" → "review", …' origin="paymentForm" />
<HubRow type="xstate/Checkout" action='{ type: "VALIDATE" }' changes='Checkout.children.paymentForm.value "editing" → "valid", …' />
</HubRows>

`FORM_OK` is listed before `VALIDATE`, which sent it: XState processes the parent's reaction inside the child's step, and the child moves to `valid` after its parent has. Each change is put under the event that made it, not under the event that was being processed around it. More on children: [Invoked and spawned actors](/libraries/xstate/children#between-actors).

## XState's own events {#internal}

XState sends events of its own, with types of its own, and they are reported under those types:

| Type | When | What it carries |
| :-- | :-- | :-- |
| `xstate.init` | A child starts, or a root starts again (its first start is the label's first event) | The child's `input`; `origin` is the parent |
| `xstate.done.actor.<id>` | An invoked or spawned actor finished | `output` and `actorId`; `origin` is the child |
| `xstate.error.actor.<id>` | An invoked or spawned actor failed | `error` and `actorId`; `origin` is the child |
| `xstate.after.<delay>.<state>` | A delay of `after` ran out | Nothing; `origin` is the actor itself |
| `xstate.stop` | An actor stopped: its children first, then itself | Nothing. The change is its `status` |
| `xstate.snapshot.<id>` | A child sent its snapshot to a parent that has `onSnapshot` | `origin` is the child. The snapshot is left out: it is a live object |
| `xstate.promise.resolve`, `xstate.promise.reject` | A promise actor's own last step | `data`; `origin` is the promise |

## An event that changed nothing {#nothing-changed}

It is still an event: it was sent, and processed, and that it changed nothing is usually the answer. The stage's checkout, sent `CHECKOUT` with an empty cart, then `CANCEL`:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="xstate/Checkout" action='{ type: "CHECKOUT", card: "4242", paymentToken: { __type: "Redacted" } }' />
<HubRow type="xstate/Checkout" action='{ type: "CANCEL" }' />
</HubRows>

No `changes`, so nothing moved. `Checkout.handles` is `["ADD", "CLEAR", "CHECKOUT"]`: `CHECKOUT` is listed, so the transition was there and its guard refused it; `CANCEL` is not, so no state there handles it. [What the state handles now](/libraries/xstate/snapshots#handles). An event that never reached the actor leaves no event at all, and `status` says whether the app is connected, so the agent tells the three apart.

## An event the actor did not process {#not-processed}

An actor that is `stopped`, `done` or in `error` processes nothing more. An event sent to it is still reported, as it arrives, with `notProcessed` added to its action:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Checkout" action="xstate.stop" changes='Checkout.status "active" → "stopped"' />
<HubRow type="xstate/Checkout" action='{ type: "ADD", item: "fuel-cell", price: 40, notProcessed: "checkout is stopped" }' />
</HubRows>

- **It names the actor and why**: `"<id> is stopped"`, `"<id> is done"`, `"<id> is error"`.
- **The common causes**: an actor kept after the component that made it unmounted (`@xstate/react` stops it), a machine that reached its final state and is sent more, and an actor an error stopped.
- **The report goes on after the actor stops.** Its last snapshot is worth showing, and `@xstate/react` may start the same actor again. [Actors, labels and React](/libraries/xstate/actors#lifetime).

## An action that threw {#errors}

An action or a guard of the root that throws puts the actor in `error`, and XState tells no inspector of it. The adapter looks at the root's status once more after each event it is sent, once the events sent with it are processed, and reports the error with the event that caused it:

<HubRows tool="list_events" call='since: "…", detail: "changes"'>
<HubRow type="xstate/Editor" action="SAVE" changes="Editor.context.saved 0 → 1" />
<HubRow type="xstate/Editor" action="EXPORT" changes='Editor.status "active" → "error", Editor.error → { __type: "Error", value: "Error: Cannot export an empty list" }' />
<HubRow type="xstate/Editor" action='{ type: "SAVE", notProcessed: "editor is error" }' />
</HubRows>

- **The error is state, not an `error` event.** The actor holds it, under `error`, with its name and message and never its stack, so `get_state` shows it for as long as the actor is in error. [Status, output and error](/libraries/xstate/snapshots#status).
- **A child's error reaches its parent** as `xstate.error.actor.<id>`. With an `onError`, the parent takes that transition; without one, the parent is in `error` too, and every event after it is not processed. [A declined card, found step by step](/libraries/xstate/worked-session).
- **Your app gets what XState gives it**: the adapter never throws into `send()`, and never subscribes, so an actor's error is reported to your app's observers as before.

## What is not an event {#not-shown}

The adapter reports what an actor processed and what it holds. These leave no event of their own:

- **The events an actor emits** (`emit`): they are for listeners, and change nothing.
- **The actions it runs and the guards it asks**: what they did shows in the changes of the event that ran them.
- **The steps inside one event** (microsteps): an event is reported once, with its final snapshot.

To tell the agent of something that is not state, an emitted event, a toast shown, a request sent, [`broadcast()`](/agent/broadcast) makes it an event.

## How the agent asks for them {#filters}

`wait_for_event` and `list_events` take filters, and XState's types make them precise:

| To wait for | Filter |
| :-- | :-- |
| The charge to fail | `action: "xstate.error.actor.charge"` |
| Any child to finish | `action: "xstate.done"` |
| The machine to leave a state | `path: "Checkout.value"` |
| One actor of several | `label: "Checkout"` |
| Everything but the promises' own steps | `except: { action: "xstate.promise" }` |

With `settleMs`, one call collects an event and what follows it, a charge and its answer included. Every filter: [The loop and the tools](/agent/loop#filters).

<p class="next">Next <a href="/libraries/xstate/children">Invoked and spawned actors</a></p>
