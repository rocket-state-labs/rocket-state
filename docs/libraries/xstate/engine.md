---
title: What Rocket State's engine adds beside XState
description: Rocket State's own state engine, for someone who uses XState - pods that components read one field at a time, beside your machines, in one app and one MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the XState you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. It is not a state machine library: your machines keep the flow. Beside them, it holds the data your screens read, and both report to one agent.</p>

<HubDoor library="xstate" title="Machines for the flow, pods for the data" link="/learn/quickstart" link-text="Build something in 5 minutes" second-link="/agent/session#alongside-pods" second-link-text="Pods and actors in one session">

A **pod** is a reactive value: a cart, a user, a list of results. A component reads the field it shows, `cart$.items.length`, and hears of that field, and of nothing else. Keep the machine for what can happen next, and put the data many screens read in pods, side by side in one app.

</HubDoor>

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

export const cart$ = pod({ items: [] as string[], coupon: null as string | null }, { identify: 'Cart' });

export function CartBadge() {
  // Renders again when the number of items changes, and at no other change of the cart
  const count = usePodValue(() => cart$.items.length.get());
  return <span className="badge">{count}</span>;
}

export function addToCart(item: string) {
  cart$.items.push(item);
}
```

## What you get {#what-you-get}

- **A component hears of the field it reads.** No selector to write and no comparison to run after every change: reading `cart$.items` subscribes to that list, and a write to `cart$.coupon` wakes nobody who reads only the items. [Read state in a component](/learn/react/use-pod-value), and [the measurements](/why/speed).
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says what woke it: what `origin` and `triggeredBy` add to what you read on these pages. [What the agent reads back](/agent/events#origin).
- **Requests with a rule built in.** `asyncPod()` remembers a request's arguments, and only the newest request can write: an answer that arrives late never overwrites a newer one. [Fetch data](/learn/async/fetch-data).
- **Events and a reducer, when a value needs rules and no states.** `reducerPod()` takes a pure reducer, `(state, event) => state`, and still updates its readers one field at a time. [Redux-style reducers](/learn/actions/reducers).

## One app, both {#both}

Actors and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the inspector on the actor:

```ts
import { createActor, createMachine } from 'xstate';
import { pod } from 'rocket-state';
import { xstateInspector } from 'rocket-state/adapters/xstate';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

const checkoutMachine = createMachine({
  id: 'checkout',
  initial: 'cart',
  states: { cart: { on: { CHECKOUT: 'payment' } }, payment: {} },
});

export const cart$ = pod({ items: [] as string[] }, { identify: 'Cart' });

export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

The agent reads `xstate/Checkout` and `pod/Cart` in one list, in the order they changed. Start with the engine in five minutes: [Quickstart](/learn/quickstart). How a session holds several libraries at once: [Turn a session on](/agent/session#several-libraries). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/xstate/">Your XState machines, read by your coding agent</a></p>
