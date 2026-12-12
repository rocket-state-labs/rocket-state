---
title: What Rocket State's engine adds for a Jotai app
description: Rocket State's own state engine, for someone who uses Jotai - one pod for an object whose every key is subscribable, writes from anywhere, async state you can drive, and the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the Jotai you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. Use it for one new screen, or move a group of atoms over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="jotai" guide="/from/jotai" guide-name="Jotai" title="Small reactive units, without an atom per field">

Jotai and Rocket State share the main idea: small reactive units, and derived values that track what they read. A pod holds a whole object, and every key of it is a pod of its own, so a component still hears of the one field it reads, with no atom to make per field.

</HubDoor>

```ts
import { pod } from 'rocket-state';

// One pod for the cart: `cart$.items` and `cart$.coupon` are pods of their own
export const cart$ = pod({ items: [] as string[], coupon: null as string | null }, { identify: 'Cart' });

// A write is a call, from anywhere: no hook, no store, no write-only atom
export function addToCart(id: string) {
  cart$.items.set([...cart$.items.peek(), id]);
}
```

## What you get {#what-you-get}

- **Objects without splitting.** Related state stays in one object, and a component that reads `cart$.coupon` is told when the coupon changes, and at no other time. [The measurements](/why/speed).
- **Writes from anywhere.** Event handlers, modules and tests call `.set()`; there is no store to hand around.
- **Async state you can drive.** An async pod repeats its last request with `.refetch()`, stops waiting with `.cancel()`, and keeps loading and errors as pods a component can read. [The guide](/from/jotai#what-you-gain).
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says what woke it: what `origin` and `triggeredBy` add to what you read on these pages. [What the agent reads back](/agent/events#origin).

## One app, both {#both}

Atoms and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep reporting the atoms:

```ts
import { atom, getDefaultStore } from 'jotai';
import { pod } from 'rocket-state';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const cartAtom = atom<string[]>([]);
export const theme$ = pod('dark', { identify: 'Theme' });

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  rocketStateReduxDevTools.enable({ mcp: {} });
  reportJotaiAtoms(getDefaultStore(), { Cart: cartAtom });
}
```

The guide for moving over, a few atoms at a time, with what each of Jotai's pieces becomes and how the two talk while both are there: [Coming from Jotai](/from/jotai). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/jotai/">Your Jotai atoms, read by your coding agent</a></p>
