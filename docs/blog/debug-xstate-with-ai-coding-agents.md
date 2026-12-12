---
title: How to Debug XState State Machines With AI Coding Agents
description: A checkout machine stays pending after the payment succeeds. One MCP event shows whether a guard refused it or no state handles it, and a test locks the fix.
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - XState
  - state machines
  - MCP
  - coding agents
  - guards
  - XState Store
  - debugging
takeaways:
  - "When a machine stays in a state after the expected event arrived, three facts narrow the cause: was the event processed, did it change anything, and does the state list its type as handled."
  - "An event that changed nothing is still an event: if its type is in the state's handles list, a guard most often refused it, and if it is not, no state handles it."
  - The adapter shows each event's payload and the context beside it, so the guard's inputs can be compared by reading; it does not report which guard ran or what it returned.
  - A pure transition test written from that reading failed on the bug and passed on the fix in our run, so the fix outlives the session.
  - In our XState Store run, a refused event and a misspelled one looked the same, because a store has no handles list; the store's code tells them apart.
faq:
  - question: Does the agent need to be told to use it?
    answer: The tools describe themselves to every client that connects, so an agent can use them without extra instructions. The project also ships two skills that teach the loop (npx rocket-state skills).
  - question: Does reporting change how your machine runs?
    answer: The adapter never subscribes to the actor, never asks a guard and never throws into send(). With no session on, XState calls the inspector for every event and it returns at once.
  - question: Can an actor that createActor() did not make in your code be reported?
    answer: Yes. reportXStateActor() attaches to an actor that already exists, such as one a library made, and sees what happens from the call on. In React, useMachine() and useActorRef() take the inspector as their inspect option.
  - question: Does it work with XState 4?
    answer: No. The adapter needs the inspection API of XState 5. The docs show a recipe that reports an XState 4 service through reportStore().
order: 31
---

A payment provider reports that a payment succeeded, and the checkout is still `pending`. Nothing throws, and the order never confirms. The checkout is a state machine: code that lists the states an app can be in (`cart`, `pending`, `confirmed`) and the events that move it from one to the next (an event is a message such as "payment succeeded"). Reading that code gives several suspects, and the screen does not say which one is right.

This article shows how to find the cause by reading what the machine did. An adapter (a small piece of code that reports a library's state) sends each event the machine processed to an MCP server, and MCP is the protocol a coding agent uses to call outside tools. The event shows what it changed, and which events the current state handles. A guard, a condition on a transition, most often explains an event that changed nothing. We build Rocket State, the open-source project that made that server, so read this as a demonstration from its team. We made every tool call below from a script, not from a model.

## What do you need to know about a machine to debug it?

You need the expected transition and the observed one, side by side. A transition is a move from one state to another. A guard is a condition on it: when it returns false, the transition is not taken. The actor is the running instance of the machine, and its snapshot is what it holds now: the state value, the context (the data it carries) and its status. The code gives the expected transition: in `pending`, a `PAYMENT_SUCCEEDED` event goes to `confirmed` if the guard passes. Only the running app gives the observed one. For the general loop of acting, reading and forming a hypothesis, see [how to go from a user interaction to a root cause](/blog/from-user-interaction-to-root-cause).

## What does the bug look like?

The `paidInFull` guard confirms the order only if the amount paid equals the total. This is a constructed demo, and so is its assumption that the provider reports amounts in cents:

<<< @/../recipes/blog/debug-xstate-with-ai-coding-agents/checkout-machine.ts#machine

The full example is in the repository:

<RecipeSource path="blog/debug-xstate-with-ai-coding-agents" />

Three things fit "pending after success". The provider's event never reached the machine. It reached the machine, but no state handles that event type. Or a state handles it and the guard said no.

## How do you connect the machine to the agent?

Give the actor one option, turn the session on in development, and add the server to your agent's client. We ran xstate <Fact name="xstateDebug.xstate" />, `rocket-state` <Fact name="xstateDebug.release" /> and Node <Fact name="xstateDebug.node" />:

```bash
npm install xstate rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

<<< @/../recipes/blog/debug-xstate-with-ai-coding-agents/app.ts#connect

`inspect` is XState's own option for observing an actor. The adapter imports nothing of XState, and the [setup page](/libraries/xstate/setup) shows how to keep both out of a production build.

## What does the machine report when the payment arrives?

An agent's loop is three steps: call `status` to keep a cursor (a marker for "now"), act in the app, then call `wait_for_event` with that cursor and `detail: "changes"`. Our script made those calls, and its sends stand in for the shopper's clicks and the provider's answer. The server held the events until the wait. The `ADD` and `CHECKOUT` events came first: `CHECKOUT` moved `Checkout.value` from `cart` to `pending`, and `handles` became `PAYMENT_SUCCEEDED` and `PAYMENT_FAILED`. Then the payment event:

<<< @/.vitepress/theme/blog/articles/debug-xstate-with-ai-coding-agents/captured/payment-event.json

It has no `changes`. `get_state` then returns the machine:

<<< @/.vitepress/theme/blog/articles/debug-xstate-with-ai-coding-agents/captured/machine-state.json

<BlogVisual id="xstateDebug.console" />

| | Expected | Observed |
| :-- | :-- | :-- |
| `PAYMENT_SUCCEEDED` | processed | processed (it is an event of the session) |
| `Checkout.value` | `pending` to `confirmed` | `pending`, unchanged |
| `Checkout.status` | `active` to `done` | `active`, unchanged |
| `changes` of the event | value, status, handles | none |

<BlogVisual id="xstateDebug.timeline" />

The first suspect is out: the event reached the actor, and an event that never arrived leaves no event at all. The `handles` list is the next fact. It holds the event types the active state has transitions for, read before any guard is asked. `PAYMENT_SUCCEEDED` is in it, so a transition exists. An event of a listed type that changed nothing most often means a guard refused it. The other case is a transition that changes nothing: no target, and no action that alters the context.

## What did the guard see?

Reading the data shows the guard's inputs, and reading the code shows its rule. The adapter does not report which guard ran or what it returned: it never asks a guard, and the guards and actions an event ran are not events of their own. What it gives is the payload and the context, side by side. `amountPaid` is <code><Fact name="xstateDebug.amountPaid" /></code> and `total` is <code><Fact name="xstateDebug.total" /></code>. In the machine file the guard reads `event.amountPaid === context.total`. If the provider reports cents and the context holds dollars, the two can never be equal for a payment in full.

<BlogVisual id="xstateDebug.guard" />

This is a reading, not a proof. The events show what was sent and what the machine held. They do not say which unit a real provider uses, or whether the machine should store cents instead; that is a decision for the person who owns the code. The fix here converts the total:

<<< @/../recipes/blog/debug-xstate-with-ai-coding-agents/checkout-machine-fixed.ts#fix

## How do you tell a refused event from one no state handles?

Compare the event's type with `handles`. In the same run our script then sent `PAYMENT_SUCCESS`, a misspelling of the real type. It was reported the same way, with no `changes`, but `PAYMENT_SUCCESS` is not in `handles`. No state handles that type, so the fault is in the event's name, not in a guard.

| What you see | What it means | Where to look |
| :-- | :-- | :-- |
| No event after the action | The event never reached the actor, or filters left it out | The sender; `status` says whether the app is connected |
| Event with no `changes`, type in `handles` | Most often a guard refused it, or the transition changes nothing | The guard, and the event and context it saw |
| Event with no `changes`, type not in `handles` | No state handles it | The spelling of the event, or the state the machine is in |
| `notProcessed` in the action | The actor had stopped, finished or failed | Who still sends events to it |

<BlogVisual id="xstateDebug.tree" />

The last row is from the adapter's documentation; we did not capture it.

## How do you verify the fix with a transition test?

Write the expected transition as a test, and run it before and after the fix. XState's changelog says `transition` and `initialTransition` were added in 5.19.0 as pure functions that return the next snapshot without running the actions, so the test needs no actor and no session:

<<< @/../recipes/blog/debug-xstate-with-ai-coding-agents/checkout.spec.ts#test

The second test sends a payment of `2000` and expects `pending`. Run with `node --test checkout.spec.ts`: a current Node runs TypeScript files as they are, and an older one needs `--import tsx` in front of `--test`. On the original machine the first test fails (<code>actual <Fact name="xstateDebug.testActual" /></code>, <code>expected <Fact name="xstateDebug.testExpected" /></code>) and the second passes, because the broken guard also refuses a short payment. On the fixed machine both pass. The second test stops a future "fix" from confirming every payment.

Then we ran the app again with the fixed machine. The same `PAYMENT_SUCCEEDED` event had `changes`: `Checkout.value` from `pending` to `confirmed`, `Checkout.status` from `active` to `done`, and the two `handles` entries removed.

## Is XState Store the same?

No, and it needs its own check. XState Store (`@xstate/store`) is a separate package, and its adapter call is `reportXStateStore()`. We wrote the same checkout as a store, on @xstate/store <Fact name="xstateDebug.store" />, and reported it in the same session as the machine, under the label `Checkout store`. Its "guard" is an `if` inside the function for one event type:

<<< @/../recipes/blog/debug-xstate-with-ai-coding-agents/checkout-store.ts#guard

| | XState 5 machine | XState Store store |
| :-- | :-- | :-- |
| Event type in the session | `xstate/Checkout` | `xstateStore/Checkout store` |
| What `get_state` shows | `value`, `status`, `handles`, `context` | `status` (`active`) and `context`; the order's status is `orderStatus` in the context |
| Refused payment | event, no `changes`, type in `handles` | event, no `changes` |
| Misspelled event | event, no `changes`, type not in `handles` | event, no `changes` |

<BlogVisual id="xstateDebug.matrix" />

In our run the store's refused payment (event <Fact name="xstateDebug.storeRefusedId" />) and its misspelled one (<Fact name="xstateDebug.storeMisspelledId" />, type <code><Fact name="xstateDebug.storeMisspelledType" /></code>) looked alike. With no `handles` list to compare against, you read the store's code to tell them apart. The test has the same shape: send the events, then read `store.getSnapshot().context.orderStatus`; it failed on the buggy store and passed on the fixed one. From the adapter's documentation, not our run: a store from XState Store 2.2.0 reports every event it is sent, and an older one reports each change with no action. See [Stores and atoms of XState Store](/libraries/xstate/store).

## What if no event shows up?

Start with `status`, and the [troubleshooting page](/agent/troubleshooting) for the general causes. Two are specific to XState:

- **The label is missing from `status`.** The adapter's call did not run in this build, or one inspector was handed to a second actor: an inspector follows one actor, so make one for each.
- **Two actors share a label.** The server shows the one that changed last, and development prints a warning. Give each its own.

## When do you not need this?

You do not need this when the cause is in one place. A guard you suspect can be tested with the pure functions above, with no app running. Two Stately tools overlap with parts of this. [Stately Inspector](https://stately.ai/docs/inspector) opens in a browser tab and draws a machine live from XState's inspection events; it suits watching the statechart yourself. [Stately's MCP server](https://stately.ai/docs/mcp) validates, simulates, converts and visualizes machine definitions and source. In the page we read, it lists no tool that reads a running app's events, and it asks for a sign-in; we read it to learn what it works on.

Limits of what we show:

- **The demo is constructed.** The shopper and the provider are lines in a script, and the unit mismatch was written into the machine.
- **An origin is an actor, not a line of code.** An event names the actor that sent it, when an actor did; no file or component is recorded.
- **Some steps are not events.** Emitted events, actions, guards asked and microsteps leave no event of their own; their effects show in the changes of the event that ran them.
- **`handles` comes from an internal field of the snapshot** and is left out where that field is absent.
- **It reads, and does not write.** The tools only read, so a change happens the way a user's does, through the app.
- **It is for development.** Reports go to your own machine, values under keys such as `paymentToken` are redacted in the app, and a production build behind a build-time check carries none of it.
- **XState 4 is not served** by this adapter. The adapter is tested on every release of XState from 5.0.0 that can be installed (<Fact name="releases.xstate" />) and of XState Store from 1.0.0 (<Fact name="releases.xstate-store" />); one XState Store release, <Fact name="xstateDebug.storeExcluded" />, was published broken and is left out.

## What should you do next?

Connect one machine and ask your agent about the last event it processed. The [XState guide](/libraries/xstate/) has the three setup steps, and [Connect your actors](/libraries/xstate/setup) covers `useMachine()` and actors you already have. For the same loop on a server cache, read [how to read TanStack Query's cache and request state](/blog/debug-tanstack-query-with-ai), and for state inside a component, [how to debug useState and useReducer with MCP](/blog/debug-usestate-and-usereducer-with-mcp).
