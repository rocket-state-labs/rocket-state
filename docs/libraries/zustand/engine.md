---
title: What Rocket State's engine adds for a Zustand app
description: Rocket State's own state engine, for someone who uses Zustand - a store's fields as pods a component reads one at a time, persistence and derived values built in, and the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the Zustand you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. Use it for one new screen, or move a store over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="zustand" guide="/from/zustand" guide-name="Zustand" title="Your store, read one field at a time">

A store's state becomes a pod: a value whose every key is a pod of its own. A component reads the field it shows and hears of that field alone, with no selector to write. Its actions stay plain functions beside it.

</HubDoor>

```ts
import { pod } from 'rocket-state';

export const cart$ = pod({ items: [] as string[], coupon: null as string | null }, { identify: 'Cart' });

// An action is a function beside the pod; a write names only what it changes
export function add(item: string) {
  cart$.items.push(item);
}
```

## What you get {#what-you-get}

- **No selector per field.** A component that reads `cart$.coupon` is told when the coupon changes, and at no other time; nothing runs for it when an item is added. [The measurements](/why/speed).
- **Derived values worked out when their inputs change**, and only while something reads them: a computed pod, `pod(() => ...)`, in place of a selector that runs after every write. [Derive state](/learn/state/derive#computed).
- **Persistence built in**, behind an import of its own: `pod(cart, { persist: persist('cart') })`. [Persist state](/learn/state/persist#persist).
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says what woke it: what `triggeredBy` and `origin` add to what you read on these pages. [What the agent reads back](/agent/events#origin).

## One app, both {#both}

A Zustand store and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the reporter on the store:

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const useCart = create<{ items: string[] }>()(
  devtools(zustandReporter({ identify: 'Cart' })(() => ({ items: [] as string[] }))),
);

export const theme$ = pod('dark', { identify: 'Theme' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

The guide for moving over, one store at a time, with each of Zustand's pieces and what it becomes, `persist`, `immer` and a store per component included: [Coming from Zustand](/from/zustand). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/zustand/">Your Zustand store, read by your coding agent</a></p>
