---
title: Events of your own
description: broadcast() reports a moment that changes no state - a checkout handed to a payment page, a search sent to the server - so the agent can wait for it and read what it carried.
---

# Events of your own

<p class="lede">"No event followed the click, so the click never reached the state." That reading breaks when the click was never meant to change state. One call says what happened, and the agent waits for it like any other event.</p>

<AgentFlow flow="broadcast" />

## `broadcast()` {#broadcast}

```ts
import { broadcast } from 'rocket-state/adapters';

export function startCheckout(total: number) {
  broadcast('checkout started', { total }, 'CheckoutButton');
}
```

```ts
function broadcast(name: string, payload?: unknown, originName?: string): void;
```

The agent finds an event of its own kind among the others, with the payload as `action` and the origin you named:

```json
{
  "id": 55101763446067,
  "msSinceSessionStart": 318,
  "type": "broadcast/checkout started",
  "origin": "CheckoutButton",
  "action": { "total": 40 }
}
```

Use it where an action ends somewhere the state does not: a hand-over to a payment page, a search sent to the server, a payment that was refused, an analytics call, a navigation.

## In an app with pods {#with-pods}

An app with pods imports `broadcast()` from `rocket-state/devtools`. It takes an `origin()`, as a write does, and also reaches the Redux DevTools extension:

```ts
import { origin } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';

interface Cart {
  id: string;
  items: Array<{ id: number; qty: number }>;
  total: number;
}

export function startCheckout({ id, items, total }: Cart) {
  broadcast('checkout started', { cartId: id, items, total }, origin('CheckoutButton'));
}
```

| | `rocket-state/adapters` | `rocket-state/devtools` |
| :-- | :-- | :-- |
| For an app | With no pods | With pods |
| The origin | A name: `'CheckoutButton'` | An `origin()`, or the one of the code it runs in |
| Reaches | The session that is on | The session that is on, and Redux DevTools |

Either reaches the session that is on, whichever switch started it. Inside a labelled satellite, the one of `rocket-state/devtools` is named `satellite/<label>` with no `origin()`, and inside `launchPods(work, origin('Checkout'))` it is `Checkout`: [the bridge's rules](/learn/practice/devtools#broadcast).

## Good to know {#good-to-know}

- **It changes nothing `get_state` returns.** A broadcast has an `origin` and an `action`, never `changes` or `triggeredBy`, and `status` never lists it among the labels.
- **The agent can wait for it.** `wait_for_event` with `source: "broadcast"` returns at the next one; `match` finds one by its name or its origin. The session's `only` and `except` take its name whole.
- **A list shows the payload three levels deep.** `get_event` with the event's `id` returns it whole.
- **It does nothing until a session is on**, keeps nothing for later, and never throws into the code that calls it. Call it anywhere: an event handler, an effect, a Redux middleware, a MobX action.
- **In production it stays and does nothing.** An app that calls it everywhere and turns the session on behind a build-time check ships the one function and none of the sender: [Out of your production build](/agent/production).
- **What a broadcast carries is redacted** like everything else: a key that names a secret is kept in the app.

<p class="next">Next <a href="/agent/any-store">Any other store</a></p>
