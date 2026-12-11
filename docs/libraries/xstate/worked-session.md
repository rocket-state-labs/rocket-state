---
title: A declined card in XState, found by an agent step by step
description: A worked session in which a coding agent finds an XState checkout that stops working after a declined card - an invoked promise with no onError - with status, wait_for_event and get_state, fixes the machine and checks the fix.
---

# A declined card, found step by step

<p class="lede">A bug that no screenshot explains: after one declined card, the Pay button does nothing until the page is reloaded. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real machine.</p>

The checkout invokes a promise that charges the card, and is reported as `Checkout`:

```ts
import { assign, createActor, fromPromise, setup } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

declare function chargeCard(input: { card: string; amount: number }): Promise<{ receipt: string }>;

const checkoutMachine = setup({
  types: {} as {
    context: { items: string[]; total: number; card: string; paymentError: string | null };
    events: { type: 'ADD'; item: string; price: number } | { type: 'PAY'; card: string };
  },
  actors: {
    charge: fromPromise(({ input }: { input: { card: string; amount: number } }) => chargeCard(input)),
  },
}).createMachine({
  id: 'checkout',
  context: { items: [], total: 0, card: '', paymentError: null },
  initial: 'cart',
  states: {
    cart: {
      on: {
        ADD: {
          actions: assign({
            items: ({ context, event }) => [...context.items, event.item],
            total: ({ context, event }) => context.total + event.price,
          }),
        },
        PAY: {
          target: 'payment',
          actions: assign({ card: ({ event }) => event.card, paymentError: null }),
        },
      },
    },
    payment: {
      invoke: {
        id: 'charge',
        src: 'charge',
        input: ({ context }) => ({ card: context.card, amount: context.total }),
        onDone: 'paid',
      },
    },
    paid: { type: 'final' },
  },
});

export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
```

The session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"After a declined card, the Pay button does nothing until I reload the page. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:50145",
  "appsReportTo": "http://127.0.0.1:50145/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:27:17.298Z",
  "lastReportReceived": "2026-12-11T18:27:17.307Z",
  "cursor": "7750261811-7750261810002",
  "eventsHeld": 2,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Checkout",
      "source": "xstate",
      "events": 2,
      "msSinceLastChange": 46
    }
  ],
  "labelledPods": [
    "Checkout"
  ]
}
```

</HubStep>
<HubStep who="browser" call="type" detail='"4000 0000 0000 0002" in Card, then click "Pay"'>

It pays with the card number that is always declined, with a fuel cell in the cart.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "7750261811-7750261810002", settleMs: 1000'>

Everything since the cursor, collected until a second passed with nothing new: the payment and the charge's answer come back in one call.

```json
{
  "events": [
    {
      "id": 7750261810003,
      "msSinceSessionStart": 57,
      "type": "xstate/Checkout",
      "origin": "checkout",
      "action": {
        "type": "xstate.init",
        "input": {
          "card": "4000 0000 0000 0002",
          "amount": 40
        }
      }
    },
    {
      "id": 7750261810004,
      "msSinceSessionStart": 57,
      "type": "xstate/Checkout",
      "action": {
        "type": "PAY",
        "card": "4000 0000 0000 0002"
      },
      "changed": [
        "Checkout.value",
        "Checkout.handles[0]",
        "Checkout.handles[1]",
        "Checkout.context.card",
        "Checkout.children"
      ]
    },
    {
      "id": 7750261810005,
      "msSinceSessionStart": 179,
      "type": "xstate/Checkout",
      "origin": "charge",
      "action": {
        "type": "xstate.error.actor.charge",
        "error": {
          "__type": "Error",
          "value": "Error: Your card was declined."
        },
        "actorId": "charge"
      },
      "changed": [
        "Checkout.status",
        "Checkout.children",
        "Checkout.error"
      ]
    },
    {
      "id": 7750261810006,
      "msSinceSessionStart": 180,
      "type": "xstate/Checkout",
      "origin": "charge",
      "action": {
        "type": "xstate.promise.reject",
        "data": {
          "__type": "Error",
          "value": "Error: Your card was declined."
        }
      }
    }
  ],
  "cursor": "7750261811-7750261810006",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

`PAY` took the checkout to `payment` and started the charge, whose input was the card and the amount. 122 ms later the charge failed: `xstate.error.actor.charge`, sent by `charge`, with the error. That event changed `Checkout.status` and `Checkout.error`, and not `Checkout.value`: no transition took it. The checkout itself went into error.

</HubStep>
<HubStep who="browser" call="click" detail='"Pay", with "4242 4242 4242 4242"'>

The user's next move: another card, and Pay again.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "7750261811-7750261810006", detail: "changes"'>

The click reached the actor. The actor did nothing with it:

```json
{
  "events": [
    {
      "id": 7750261810007,
      "msSinceSessionStart": 1186,
      "type": "xstate/Checkout",
      "action": {
        "type": "PAY",
        "card": "4242 4242 4242 4242",
        "notProcessed": "checkout is error"
      }
    }
  ],
  "cursor": "7750261811-7750261810007",
  "timedOut": false
}
```

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='path: "Checkout"'>

The actor as it is now:

```json
{
  "cursor": "7750261811-7750261810007",
  "path": "Checkout",
  "state": {
    "value": "payment",
    "status": "error",
    "handles": [
      "xstate.done.actor.charge"
    ],
    "context": {
      "items": [
        "fuel-cell"
      ],
      "total": 40,
      "card": "4000 0000 0000 0002",
      "paymentError": null
    },
    "error": {
      "__type": "Error",
      "value": "Error: Your card was declined."
    }
  }
}
```

</HubStep>
<HubStep who="agent" call="What the state says">

The checkout is stuck in `payment` with `status: "error"`, and `handles` lists one event: `xstate.done.actor.charge`. The invoke has an `onDone` and no `onError`. In XState 5, a child's error that its parent does not handle puts the parent in error, and an actor in error processes nothing more: every Pay after the first decline was reported `notProcessed`. `paymentError` was never set, so the screen had nothing to show either.

</HubStep>
<HubStep who="editor" call="edit" detail="src/checkoutMachine.ts">

A declined card takes the checkout back to the cart, with the reason:

```ts
import { assign, fromPromise, setup } from 'xstate';

declare function chargeCard(input: { card: string; amount: number }): Promise<{ receipt: string }>;

export const checkoutMachine = setup({
  types: {} as {
    context: { items: string[]; total: number; card: string; paymentError: string | null };
    events: { type: 'ADD'; item: string; price: number } | { type: 'PAY'; card: string };
  },
  actors: {
    charge: fromPromise(({ input }: { input: { card: string; amount: number } }) => chargeCard(input)),
  },
}).createMachine({
  id: 'checkout',
  context: { items: [], total: 0, card: '', paymentError: null },
  initial: 'cart',
  states: {
    cart: {
      on: {
        ADD: {
          actions: assign({
            items: ({ context, event }) => [...context.items, event.item],
            total: ({ context, event }) => context.total + event.price,
          }),
        },
        PAY: {
          target: 'payment',
          actions: assign({ card: ({ event }) => event.card, paymentError: null }),
        },
      },
    },
    payment: {
      invoke: {
        id: 'charge',
        src: 'charge',
        input: ({ context }) => ({ card: context.card, amount: context.total }),
        onDone: 'paid',
        // A declined card is an answer, not a crash: back to the cart, with the reason
        onError: {
          target: 'cart',
          actions: assign({ paymentError: ({ event }) => (event.error as Error).message }),
        },
      },
    },
    paid: { type: 'final' },
  },
});
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "7750261812-7750261810009", settleMs: 1000, except: { action: "xstate.promise" }'>

After the reload (a new session, whose events the server numbers on from the last), the same two payments: the declined card, then the good one. The promises' own last steps are left out with `except`:

```json
{
  "events": [
    {
      "id": 7750261810010,
      "msSinceSessionStart": 58,
      "type": "xstate/Checkout",
      "origin": "checkout",
      "action": {
        "type": "xstate.init",
        "input": {
          "card": "4000 0000 0000 0002",
          "amount": 40
        }
      }
    },
    {
      "id": 7750261810011,
      "msSinceSessionStart": 58,
      "type": "xstate/Checkout",
      "action": {
        "type": "PAY",
        "card": "4000 0000 0000 0002"
      },
      "changed": [
        "Checkout.value",
        "Checkout.handles[0]",
        "Checkout.handles[1]",
        "Checkout.context.card",
        "Checkout.children"
      ]
    },
    {
      "id": 7750261810012,
      "msSinceSessionStart": 180,
      "type": "xstate/Checkout",
      "origin": "charge",
      "action": {
        "type": "xstate.error.actor.charge",
        "error": {
          "__type": "Error",
          "value": "Error: Your card was declined."
        },
        "actorId": "charge"
      },
      "changed": [
        "Checkout.value",
        "Checkout.handles[0]",
        "Checkout.handles[1]",
        "Checkout.context.paymentError",
        "Checkout.children"
      ]
    },
    {
      "id": 7750261810014,
      "msSinceSessionStart": 461,
      "type": "xstate/Checkout",
      "origin": "checkout",
      "action": {
        "type": "xstate.init",
        "input": {
          "card": "4242 4242 4242 4242",
          "amount": 40
        }
      }
    },
    {
      "id": 7750261810015,
      "msSinceSessionStart": 461,
      "type": "xstate/Checkout",
      "action": {
        "type": "PAY",
        "card": "4242 4242 4242 4242"
      },
      "changed": [
        "Checkout.value",
        "Checkout.handles[0]",
        "Checkout.handles[1]",
        "Checkout.context.card",
        "Checkout.context.paymentError",
        "Checkout.children"
      ]
    },
    {
      "id": 7750261810016,
      "msSinceSessionStart": 583,
      "type": "xstate/Checkout",
      "origin": "charge",
      "action": {
        "type": "xstate.done.actor.charge",
        "output": {
          "receipt": "rc_40"
        },
        "actorId": "charge"
      },
      "changed": [
        "Checkout.value",
        "Checkout.status",
        "Checkout.handles[0]",
        "Checkout.handles[1]",
        "Checkout.children"
      ]
    }
  ],
  "cursor": "7750261812-7750261810017",
  "timedOut": false
}
```

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='paths: ["Checkout.value", "Checkout.status", "Checkout.context"]'>

```json
{
  "cursor": "7750261812-7750261810017",
  "values": {
    "Checkout.value": "paid",
    "Checkout.status": "done",
    "Checkout.context": {
      "items": [
        "fuel-cell"
      ],
      "total": 40,
      "card": "4242 4242 4242 4242",
      "paymentError": null
    }
  }
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The invoked charge had no `onError`, so a declined card put the whole checkout in error, and an actor in error ignores every event after: Pay did nothing until a reload made a new actor. The invoke now has an `onError` that goes back to the cart with `paymentError`. Checked: the declined card now changes `Checkout.value` and `Checkout.context.paymentError`, the next Pay is processed, and the checkout ends `paid`, `done`.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **An event the actor did not process is still an event.** `notProcessed: "checkout is error"` said, in one line, that the click arrived and why nothing happened.
- **The changes of `xstate.error.actor.charge`**: `Checkout.status` and `Checkout.error`, and no `Checkout.value`. The parent did not take a transition; it failed.
- **`handles`**: one event type in `payment`, `xstate.done.actor.charge`. The missing `onError` was there to read, without opening the machine.
- **`origin`**: the error came from `charge`, the promise, not from the app.

The same loop finds the bugs of the other pages: a [guard that refuses](/libraries/xstate/events#nothing-changed), an [action that threw](/libraries/xstate/events#errors), a [child that answered its parent](/libraries/xstate/children#between-actors). Every tool, in full: [the MCP server's reference](/reference/mcp#tools).

<p class="next">Next <a href="/libraries/xstate/reference">rocket-state/adapters/xstate</a></p>
